import {
  collection,
  addDoc,
  onSnapshot,
  query,
  where,
  limit,
  type Firestore,
  type Unsubscribe
} from 'firebase/firestore';
import type { ComplianceProfileId, NormalizedInferenceSource } from './schemas';

export interface ZeroKnowledgeAuditLog {
  id?: string;
  timestamp: string;
  userId: string;
  platform: string;
  stage1InferenceSource: NormalizedInferenceSource;
  stage2InferenceSource: NormalizedInferenceSource;
  stage2Model: string;
  complianceProfile: ComplianceProfileId;
  entitiesRedactedCount: number;
  entityBreakdown: Record<string, number>;
  stage1LatencyMs: number;
  estimatedCloudTokensSaved: number;
  rawPiiStored: false;
}

export interface SanitizedMobileHandoff {
  id?: string;
  handoffId: string;
  userId: string;
  createdAt: string;
  sourcePlatform: string;
  stage1InferenceSource: NormalizedInferenceSource;
  documentTitle: string;
  sanitizedText: string;
  entityCategories: string[];
}

const localAuditMemory: ZeroKnowledgeAuditLog[] = [];
const localAuditListeners = new Set<(logs: ZeroKnowledgeAuditLog[]) => void>();

const localHandoffMemory: SanitizedMobileHandoff[] = [
  {
    id: 'seed_scan_402',
    handoffId: 'scan_9821',
    userId: 'anon_judge_demo_2026',
    createdAt: new Date(Date.now() - 180_000).toISOString(),
    sourcePlatform: 'ANDROID_GEMINI_NANO_4 (Pixel 10 AICore)',
    stage1InferenceSource: 'ON_DEVICE',
    documentTitle: 'Emergency Triage & Insurance Claim #402',
    sanitizedText:
      'Patient [PERSON_01] (National ID: [GOVERNMENT_ID_01]) admitted to [ORG_01] with [MEDICAL_CONDITION_01]. Attending: [PERSON_02]. Estimated claim authorization: [FINANCIAL_AMOUNT_01].',
    entityCategories: ['PERSON', 'GOVERNMENT_ID', 'ORGANIZATION', 'MEDICAL_CONDITION', 'FINANCIAL_AMOUNT']
  }
];
const localHandoffListeners = new Set<(items: SanitizedMobileHandoff[]) => void>();

function mergeAuditLogs(
  userId: string,
  remoteLogs: ZeroKnowledgeAuditLog[]
): ZeroKnowledgeAuditLog[] {
  const merged = new Map<string, ZeroKnowledgeAuditLog>();
  for (const item of localAuditMemory) {
    if (item.userId === userId) {
      merged.set(item.id || `${item.timestamp}_${item.stage2Model}`, item);
    }
  }
  for (const item of remoteLogs) {
    if (item.userId === userId) {
      merged.set(item.id || `${item.timestamp}_${item.stage2Model}`, item);
    }
  }
  return Array.from(merged.values())
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, 25);
}

function mergeMobileHandoffs(
  userId: string,
  isLiveProjectConfigured: boolean,
  remoteItems: SanitizedMobileHandoff[]
): SanitizedMobileHandoff[] {
  const merged = new Map<string, SanitizedMobileHandoff>();
  for (const item of localHandoffMemory) {
    if (item.userId === userId || (!isLiveProjectConfigured && item.id === 'seed_scan_402')) {
      merged.set(item.handoffId || item.id || item.createdAt, item);
    }
  }
  for (const item of remoteItems) {
    if (item.userId === userId) {
      merged.set(item.handoffId || item.id || item.createdAt, item);
    }
  }
  return Array.from(merged.values())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 15);
}

export async function recordZeroKnowledgeAuditLog(
  firestore: Firestore,
  isLiveProjectConfigured: boolean,
  entry: Omit<ZeroKnowledgeAuditLog, 'id' | 'rawPiiStored'>
): Promise<ZeroKnowledgeAuditLog> {
  const fullEntry: ZeroKnowledgeAuditLog = {
    ...entry,
    rawPiiStored: false
  };

  const withLocalId: ZeroKnowledgeAuditLog = {
    ...fullEntry,
    id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
  };
  localAuditMemory.unshift(withLocalId);
  localAuditListeners.forEach((cb) => cb([...localAuditMemory]));

  if (isLiveProjectConfigured) {
    try {
      const docRef = await addDoc(collection(firestore, 'audit_logs'), fullEntry);
      withLocalId.id = docRef.id;
      localAuditListeners.forEach((cb) => cb([...localAuditMemory]));
    } catch (err) {
      console.warn('[Raksayantra Telemetry] Failed to write audit log to Firestore:', err);
    }
  }

  return withLocalId;
}

export function subscribeAuditLogs(
  firestore: Firestore,
  isLiveProjectConfigured: boolean,
  userId: string,
  onUpdate: (logs: ZeroKnowledgeAuditLog[]) => void
): Unsubscribe {
  let latestRemote: ZeroKnowledgeAuditLog[] = [];
  const emitMerged = () => onUpdate(mergeAuditLogs(userId, latestRemote));

  localAuditListeners.add(emitMerged);
  emitMerged();

  let firestoreUnsub: Unsubscribe | null = null;
  if (isLiveProjectConfigured) {
    try {
      const q = query(
        collection(firestore, 'audit_logs'),
        where('userId', '==', userId),
        limit(50)
      );
      firestoreUnsub = onSnapshot(
        q,
        (snapshot) => {
          latestRemote = snapshot.docs.map(
            (doc) => ({ id: doc.id, ...(doc.data() as ZeroKnowledgeAuditLog) })
          );
          emitMerged();
        },
        (err) => {
          console.warn('[Raksayantra Telemetry] Audit log subscription error:', err);
          emitMerged();
        }
      );
    } catch (err) {
      console.warn('[Raksayantra Telemetry] Audit log query setup failed:', err);
    }
  }

  return () => {
    localAuditListeners.delete(emitMerged);
    if (firestoreUnsub) firestoreUnsub();
  };
}

export async function publishSanitizedMobileHandoff(
  firestore: Firestore,
  isLiveProjectConfigured: boolean,
  handoff: Omit<SanitizedMobileHandoff, 'id'>
): Promise<SanitizedMobileHandoff> {
  const localRecord: SanitizedMobileHandoff = {
    ...handoff,
    id: `handoff_${Date.now()}`
  };
  localHandoffMemory.unshift(localRecord);
  localHandoffListeners.forEach((cb) => cb([...localHandoffMemory]));

  if (isLiveProjectConfigured) {
    try {
      const docRef = await addDoc(collection(firestore, 'sanitized_handoffs'), handoff);
      localRecord.id = docRef.id;
      localHandoffListeners.forEach((cb) => cb([...localHandoffMemory]));
    } catch (err) {
      console.warn('[Raksayantra Telemetry] Failed to publish mobile handoff to Firestore:', err);
    }
  }

  return localRecord;
}

export function subscribeMobileHandoffs(
  firestore: Firestore,
  isLiveProjectConfigured: boolean,
  userId: string,
  onUpdate: (items: SanitizedMobileHandoff[]) => void
): Unsubscribe {
  let latestRemote: SanitizedMobileHandoff[] = [];
  const emitMerged = () =>
    onUpdate(mergeMobileHandoffs(userId, isLiveProjectConfigured, latestRemote));

  localHandoffListeners.add(emitMerged);
  emitMerged();

  let firestoreUnsub: Unsubscribe | null = null;
  if (isLiveProjectConfigured) {
    try {
      const q = query(
        collection(firestore, 'sanitized_handoffs'),
        where('userId', '==', userId),
        limit(30)
      );
      firestoreUnsub = onSnapshot(
        q,
        (snapshot) => {
          latestRemote = snapshot.docs.map(
            (doc) => ({ id: doc.id, ...(doc.data() as SanitizedMobileHandoff) })
          );
          emitMerged();
        },
        (err) => {
          console.warn('[Raksayantra Telemetry] Mobile handoff subscription error:', err);
          emitMerged();
        }
      );
    } catch (err) {
      console.warn('[Raksayantra Telemetry] Mobile handoff query setup failed:', err);
    }
  }

  return () => {
    localHandoffListeners.delete(emitMerged);
    if (firestoreUnsub) firestoreUnsub();
  };
}
