import type { DetectedEntity, EntityCategory, RiskSeverity } from './schemas';

export type TextSegment =
  | { type: 'text'; value: string }
  | {
      type: 'entity';
      placeholder: string;
      originalValue: string;
      category: EntityCategory;
      riskSeverity: RiskSeverity;
    };

export interface StreamRehydrator {
  pushChunk(chunk: string): string;
  flush(): string;
}

const TOKEN_PATTERN = /\[[A-Z0-9_]+?_\d{2,3}\]/g;

function splitTrailingIncompleteToken(text: string): { ready: string; pendingTail: string } {
  const lastOpenBracket = text.lastIndexOf('[');
  if (lastOpenBracket !== -1) {
    const tail = text.slice(lastOpenBracket);
    if (!tail.includes(']') && /^\[[A-Z0-9_]*$/.test(tail) && tail.length < 36) {
      return {
        ready: text.slice(0, lastOpenBracket),
        pendingTail: tail
      };
    }
  }
  return { ready: text, pendingTail: '' };
}

/**
 * LocalVault stores sensitive entity token mappings strictly in volatile client RAM
 * (in-memory Map only — zero disk persistence and never synced to cloud).
 */
export class LocalVault {
  private readonly sessionId: string;
  private readonly entityMap = new Map<string, DetectedEntity>();
  private readonly reverseValueMap = new Map<string, DetectedEntity>();

  constructor(sessionId = 'default-airlock-session') {
    this.sessionId = sessionId;
  }

  getSessionId(): string {
    return this.sessionId;
  }

  clear(): void {
    this.entityMap.clear();
    this.reverseValueMap.clear();
  }

  registerEntities(entities: DetectedEntity[]): { hadCollision: boolean } {
    let hadCollision = false;

    for (const entity of entities) {
      const normalizedPlaceholder = entity.placeholder.trim();
      const trimmedOriginal = entity.originalValue.trim();

      // Ignore empty values or echoed bracket placeholders (e.g. "[PERSON_01]" -> "[PERSON_01]")
      if (
        !normalizedPlaceholder ||
        !trimmedOriginal ||
        trimmedOriginal === normalizedPlaceholder ||
        /\[[A-Z0-9_]+_\d{2,3}\]/.test(trimmedOriginal)
      ) {
        continue;
      }

      // Skip if this exact originalValue is already bound to an existing placeholder
      if (this.reverseValueMap.has(trimmedOriginal)) {
        continue;
      }

      let targetPlaceholder = normalizedPlaceholder;
      const existing = this.entityMap.get(normalizedPlaceholder);
      if (existing && existing.originalValue !== trimmedOriginal) {
        hadCollision = true;
        const prefixMatch = /^\[([A-Z0-9_]+?)_\d{2,3}\]$/.exec(normalizedPlaceholder);
        const prefix = prefixMatch?.[1] || entity.category || 'ENTITY';
        let idx = 1;
        while (this.entityMap.has(`[${prefix}_${String(idx).padStart(2, '0')}]`)) {
          idx += 1;
        }
        targetPlaceholder = `[${prefix}_${String(idx).padStart(2, '0')}]`;
      }

      const record: DetectedEntity = {
        ...entity,
        placeholder: targetPlaceholder,
        originalValue: trimmedOriginal
      };
      this.entityMap.set(targetPlaceholder, record);
      this.reverseValueMap.set(trimmedOriginal, record);
    }

    return { hadCollision };
  }

  getEntities(): DetectedEntity[] {
    return Array.from(this.entityMap.values());
  }

  getEntityByPlaceholder(placeholder: string): DetectedEntity | undefined {
    return this.entityMap.get(placeholder);
  }

  getEntityCount(): number {
    return this.entityMap.size;
  }

  getCategoryBreakdown(): Record<string, number> {
    const breakdown: Record<string, number> = {};
    for (const entity of this.entityMap.values()) {
      breakdown[entity.category] = (breakdown[entity.category] || 0) + 1;
    }
    return breakdown;
  }

  /**
   * Ensures 0% raw PII leakage even if an LLM hallucinated or missed one occurrence
   * of an already-identified entity in sanitizedText.
   */
  enforceStrictSanitization(candidateSanitizedText: string): string {
    let scrubbed = candidateSanitizedText;
    const sortedEntities = Array.from(this.entityMap.values()).sort(
      (a, b) => b.originalValue.length - a.originalValue.length
    );
    for (const entity of sortedEntities) {
      if (entity.originalValue.length >= 3 && scrubbed.includes(entity.originalValue)) {
        scrubbed = scrubbed.split(entity.originalValue).join(entity.placeholder);
      }
    }
    return scrubbed;
  }

  /**
   * Swaps bracketed tokens (e.g., [PERSON_01]) back to their real original values in local RAM.
   */
  rehydrateText(tokenizedText: string): string {
    if (!tokenizedText || this.entityMap.size === 0) return tokenizedText;
    return tokenizedText.replace(TOKEN_PATTERN, (match) => {
      const found = this.entityMap.get(match);
      return found ? found.originalValue : match;
    });
  }

  /**
   * Stateful streaming re-hydrator that buffers incomplete `[TOKEN_...` suffixes
   * across chunk boundaries so partial tokens never flicker in the UI.
   */
  createStreamRehydrator(): StreamRehydrator {
    let buffer = '';

    return {
      pushChunk: (chunk: string): string => {
        buffer += chunk;
        const { ready, pendingTail } = splitTrailingIncompleteToken(buffer);
        buffer = pendingTail;
        return this.rehydrateText(ready);
      },
      flush: (): string => {
        const remaining = this.rehydrateText(buffer);
        buffer = '';
        return remaining;
      }
    };
  }

  /**
   * Splits either sanitized wire text or cloud output containing `[PLACEHOLDER_XX]`
   * into structured segments so the UI can render interactive hover pills.
   * When `options.holdIncompleteTail` is true, holds back trailing unclosed `[TOKEN_...`
   * fragments so partial tokens never flicker during live streaming.
   */
  parseSegments(
    tokenizedText: string,
    options?: { holdIncompleteTail?: boolean }
  ): TextSegment[] {
    if (!tokenizedText) return [];
    const targetText = options?.holdIncompleteTail
      ? splitTrailingIncompleteToken(tokenizedText).ready
      : tokenizedText;
    if (!targetText) return [];

    const segments: TextSegment[] = [];
    let lastIndex = 0;
    const regex = new RegExp(TOKEN_PATTERN.source, 'g');
    let match: RegExpExecArray | null;

    while ((match = regex.exec(targetText)) !== null) {
      if (match.index > lastIndex) {
        segments.push({
          type: 'text',
          value: targetText.slice(lastIndex, match.index)
        });
      }
      const token = match[0];
      const entity = this.entityMap.get(token);
      if (entity) {
        segments.push({
          type: 'entity',
          placeholder: entity.placeholder,
          originalValue: entity.originalValue,
          category: entity.category,
          riskSeverity: entity.riskSeverity
        });
      } else {
        segments.push({ type: 'text', value: token });
      }
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < targetText.length) {
      segments.push({
        type: 'text',
        value: targetText.slice(lastIndex)
      });
    }

    return segments;
  }

  /**
   * Splits raw input text by highlighting detected original values for Pane 1 X-Ray sync.
   */
  parseRawSegments(rawText: string): TextSegment[] {
    if (!rawText || this.entityMap.size === 0) {
      return rawText ? [{ type: 'text', value: rawText }] : [];
    }

    const entities = Array.from(this.entityMap.values())
      .filter((e) => e.originalValue.trim().length > 0)
      .sort((a, b) => b.originalValue.length - a.originalValue.length);

    if (entities.length === 0) return [{ type: 'text', value: rawText }];

    const escapedPatterns = entities.map((e) =>
      e.originalValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    );
    const combinedRegex = new RegExp(`(${escapedPatterns.join('|')})`, 'g');

    const segments: TextSegment[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = combinedRegex.exec(rawText)) !== null) {
      if (match.index > lastIndex) {
        segments.push({
          type: 'text',
          value: rawText.slice(lastIndex, match.index)
        });
      }
      const val = match[0];
      const entity = this.reverseValueMap.get(val);
      if (entity) {
        segments.push({
          type: 'entity',
          placeholder: entity.placeholder,
          originalValue: entity.originalValue,
          category: entity.category,
          riskSeverity: entity.riskSeverity
        });
      } else {
        segments.push({ type: 'text', value: val });
      }
      lastIndex = combinedRegex.lastIndex;
    }

    if (lastIndex < rawText.length) {
      segments.push({
        type: 'text',
        value: rawText.slice(lastIndex)
      });
    }

    return segments;
  }
}
