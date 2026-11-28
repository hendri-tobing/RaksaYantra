import type { DetectedEntity, EntityCategory, RedactionPayload, RiskSeverity } from './schemas';

interface MaskRule {
  category: EntityCategory;
  prefix: string;
  riskSeverity: RiskSeverity;
  regex: RegExp;
  extractTarget?: (match: RegExpExecArray) => string;
}

const MASK_RULES: MaskRule[] = [
  // API keys, bearer tokens, AWS keys, private keys, Stripe/GitHub keys
  {
    category: 'API_KEY_SECRET',
    prefix: 'API_KEY_SECRET',
    riskSeverity: 'CRITICAL',
    regex: /\b(?:AKIA[0-9A-Z]{16}|sk_(?:live|test)_[0-9a-zA-Z_]{16,}|ghp_[0-9a-zA-Z]{20,}|AIza[0-9A-Za-z\-_]{30,}|eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,})\b/g
  },
  // IBAN / Bank Wire Account Numbers
  {
    category: 'GOVERNMENT_ID',
    prefix: 'BANK_IBAN',
    riskSeverity: 'CRITICAL',
    regex: /\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/g
  },
  // Indonesian NIK (16 digits), NPWP, US SSN & Passport numbers
  {
    category: 'GOVERNMENT_ID',
    prefix: 'GOVERNMENT_ID',
    riskSeverity: 'CRITICAL',
    regex: /\b(?:\d{16}|\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3}|\d{3}-\d{2}-\d{4}|[A-Z]{1,2}\d{7,8})\b/g
  },
  // Email addresses
  {
    category: 'CONTACT_INFO',
    prefix: 'CONTACT_INFO',
    riskSeverity: 'HIGH',
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g
  },
  // International & local phone numbers (horizontal whitespace only so lines never merge)
  {
    category: 'CONTACT_INFO',
    prefix: 'CONTACT_INFO',
    riskSeverity: 'HIGH',
    regex: /(?:\+\d{1,3}[ \t-]?)?(?:\(\d{2,4}\)[ \t-]?|\d{2,4}[ \t-])\d{3,4}[ \t-]\d{3,5}\b/g
  },
  // Currency & financial amounts ($, Rp, EUR, SGD, USD, Million/Billion) with trailing word boundary
  {
    category: 'FINANCIAL_AMOUNT',
    prefix: 'FINANCIAL_AMOUNT',
    riskSeverity: 'HIGH',
    regex: /(?:(?:\$|USD[ \t]?|EUR[ \t]?|SGD[ \t]?|Rp\.?[ \t]?)(?:\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,]\d{1,2})?(?:[ \t]?(?:Million|Billion|M|B|jt|miliar)\b)?|\b\d+(?:\.\d+)?[ \t]?(?:Million|Billion)(?:[ \t]?(?:USD|EUR|SGD))?\b)/gi
  },
  // Contextual Medical Diagnoses after clinical labels
  {
    category: 'MEDICAL_CONDITION',
    prefix: 'MEDICAL_CONDITION',
    riskSeverity: 'CRITICAL',
    regex: /(?:Primary Diagnosis|Diagnosis|Clinical Impression|Admitted with|Condition):[ \t]*([^\r\n.;]+)/gi,
    extractTarget: (m) => m[1]!.trim()
  },
  // Contextual Organization names (horizontal whitespace & capitalized token boundaries only)
  {
    category: 'ORGANIZATION',
    prefix: 'ORG',
    riskSeverity: 'MEDIUM',
    regex: /\b(?:PT[ \t]+[A-Z][A-Za-z0-9&.\-]*(?:[ \t]+[A-Z][A-Za-z0-9&.\-]*){0,4}|RS[ \t]+[A-Z][A-Za-z0-9&.\-]*(?:[ \t]+[A-Z][A-Za-z0-9&.\-]*){0,4}|[A-Z][A-Za-z0-9&.\-]*(?:[ \t]+(?:&|[A-Z][A-Za-z0-9&.\-]*)){0,4}[ \t]+(?:Corp|Corporation|Inc|LLC|Ltd|Ventures|Labs|Therapeutics|Hospital|Health|Bank|Holdings|Capital)\b\.?)/g
  },
  // Contextual Person names (horizontal whitespace only, supports optional titles after labels and prose "Patient First Last")
  {
    category: 'PERSON',
    prefix: 'PERSON',
    riskSeverity: 'HIGH',
    regex: /(?:(?:Patient Name|CEO|Founder|Beneficiary|Sender|Signatory|Representative|Attending Physician|Client Name):[ \t]*((?:(?:Dr\.|Mr\.|Mrs\.|Ms\.|Prof\.)[ \t]+)?[A-Z][a-z]+(?:[ \t]+[A-Z][a-z]+){1,3}))|(?:\bPatient:?[ \t]+((?:(?:Dr\.|Mr\.|Mrs\.|Ms\.|Prof\.)[ \t]+)?[A-Z][a-z]+(?:[ \t]+[A-Z][a-z]+){1,2}))|((?:Dr\.|Mr\.|Mrs\.|Ms\.|Prof\.)[ \t]+[A-Z][a-z]+(?:[ \t]+[A-Z][a-z]+){1,2})/g,
    extractTarget: (m) => (m[1] || m[2] || m[3] || m[0]).trim()
  }
];

function inferDocumentType(text: string): string {
  const lower = text.toLowerCase();
  if (lower.includes('patient') || lower.includes('diagnosis') || lower.includes('discharge') || lower.includes('rx')) {
    return 'Clinical / Healthcare Record (HIPAA)';
  }
  if (lower.includes('nda') || lower.includes('indemnification') || lower.includes('term sheet') || lower.includes('acquiring')) {
    return 'Legal Contract / M&A Term Sheet';
  }
  if (lower.includes('iban') || lower.includes('wire transfer') || lower.includes('aml') || lower.includes('beneficiary')) {
    return 'Financial Wire & AML Compliance Log';
  }
  if (lower.includes('akia') || lower.includes('api_key') || lower.includes('secret')) {
    return 'DevSecOps Configuration & Secret Log';
  }
  return 'Enterprise Confidential Document';
}

/**
 * Deterministic local PII scrubber.
 * Runs in <2ms inside local JS memory BEFORE any hybrid cloud fallback (`IN_CLOUD`)
 * so that raw SSNs, NIKs, IBANs, phone numbers, secrets, and labeled names NEVER
 * touch the wire even on browsers without Chrome's Gemini Nano model installed.
 */
export function deterministicPreMask(rawText: string): RedactionPayload {
  let workingText = rawText;
  const detectedEntities: DetectedEntity[] = [];
  const valueToPlaceholder = new Map<string, DetectedEntity>();
  const categoryCounters: Record<string, number> = {};

  const registerValue = (
    targetValue: string,
    category: EntityCategory,
    prefix: string,
    riskSeverity: RiskSeverity
  ): string => {
    const trimmed = targetValue.trim();
    if (!trimmed || /^\[[A-Z0-9_]+_\d{2,3}\]$/.test(trimmed)) {
      return targetValue;
    }

    const existing = valueToPlaceholder.get(trimmed);
    if (existing) {
      return existing.placeholder;
    }

    const nextIndex = (categoryCounters[prefix] || 0) + 1;
    categoryCounters[prefix] = nextIndex;
    const padded = String(nextIndex).padStart(2, '0');
    const placeholder = `[${prefix}_${padded}]`;

    const entity: DetectedEntity = {
      placeholder,
      originalValue: trimmed,
      category,
      riskSeverity
    };

    valueToPlaceholder.set(trimmed, entity);
    detectedEntities.push(entity);
    return placeholder;
  };

  for (const rule of MASK_RULES) {
    const matches: string[] = [];
    const regex = new RegExp(rule.regex.source, rule.regex.flags);
    let m: RegExpExecArray | null;
    while ((m = regex.exec(workingText)) !== null) {
      const target = rule.extractTarget ? rule.extractTarget(m) : m[0];
      if (target && target.trim().length >= 3) {
        matches.push(target.trim());
      }
    }

    // Replace longest matches first to prevent partial substring collisions
    const uniqueSorted = Array.from(new Set(matches)).sort((a, b) => b.length - a.length);
    for (const target of uniqueSorted) {
      const placeholder = registerValue(target, rule.category, rule.prefix, rule.riskSeverity);
      workingText = workingText.split(target).join(placeholder);
    }
  }

  return {
    sanitizedText: workingText,
    detectedEntities,
    documentSummaryType: inferDocumentType(rawText)
  };
}
