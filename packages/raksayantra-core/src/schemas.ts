import { Schema, type SchemaRequest } from 'firebase/ai';

export type EntityCategory =
  | 'PERSON'
  | 'ORGANIZATION'
  | 'GOVERNMENT_ID'
  | 'FINANCIAL_AMOUNT'
  | 'MEDICAL_CONDITION'
  | 'CONTACT_INFO'
  | 'API_KEY_SECRET';

export type RiskSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM';

export interface DetectedEntity {
  placeholder: string;
  originalValue: string;
  category: EntityCategory;
  riskSeverity: RiskSeverity;
}

export interface RedactionPayload {
  sanitizedText: string;
  detectedEntities: DetectedEntity[];
  documentSummaryType: string;
}

export type NormalizedInferenceSource =
  | 'ON_DEVICE'
  | 'IN_CLOUD'
  | 'LOCAL_DETERMINISTIC_AIRGAP';

export type AirlockPolicyMode =
  | 'PREFER_ON_DEVICE'
  | 'ONLY_ON_DEVICE'
  | 'PREFER_IN_CLOUD';

export type ComplianceProfileId =
  | 'GLOBAL_ENTERPRISE'
  | 'HIPAA_MEDICAL'
  | 'GDPR_UU_PDP_LEGAL'
  | 'PCI_FINTECH'
  | 'DEVSECOPS_SECRETS';

export interface CompliancePolicyConfig {
  airlockMode: AirlockPolicyMode;
  cloudReasoningModel: string;
  activeCompliancePreset: ComplianceProfileId;
  requireManualAirlockApproval: boolean;
}

export const DEFAULT_COMPLIANCE_POLICY: CompliancePolicyConfig = {
  airlockMode: 'PREFER_ON_DEVICE',
  cloudReasoningModel: 'gemini-3.8-flash',
  activeCompliancePreset: 'GLOBAL_ENTERPRISE',
  requireManualAirlockApproval: false
};

export function normalizeInferenceSource(
  rawSource?: string | null
): NormalizedInferenceSource {
  if (!rawSource) return 'LOCAL_DETERMINISTIC_AIRGAP';
  const upper = rawSource.toUpperCase();
  if (upper === 'ON_DEVICE') return 'ON_DEVICE';
  if (upper === 'IN_CLOUD') return 'IN_CLOUD';
  return 'LOCAL_DETERMINISTIC_AIRGAP';
}

export const redactionResponseSchema = Schema.object({
  properties: {
    sanitizedText: Schema.string({
      description:
        'The input text with all sensitive PII/PHI/secrets replaced by deterministic bracket placeholders like [PERSON_01], [ORG_01], [GOVERNMENT_ID_01], [FINANCIAL_AMOUNT_01], [MEDICAL_CONDITION_01], [CONTACT_INFO_01], [API_KEY_SECRET_01].'
    }),
    detectedEntities: Schema.array({
      items: Schema.object({
        properties: {
          placeholder: Schema.string({
            description: 'Exact bracket placeholder token, e.g. [PERSON_01]'
          }),
          originalValue: Schema.string({
            description: 'Exact sensitive string found in input'
          }),
          category: Schema.enumString({
            enum: [
              'PERSON',
              'ORGANIZATION',
              'GOVERNMENT_ID',
              'FINANCIAL_AMOUNT',
              'MEDICAL_CONDITION',
              'CONTACT_INFO',
              'API_KEY_SECRET'
            ]
          }),
          riskSeverity: Schema.enumString({
            enum: ['CRITICAL', 'HIGH', 'MEDIUM']
          })
        }
      })
    }),
    documentSummaryType: Schema.string({
      description:
        'Short non-sensitive classification, e.g. Clinical Discharge Note, M&A NDA Contract, Wire AML Log'
    })
  }
});

export function getRedactionSchemaJson(): SchemaRequest {
  return JSON.parse(JSON.stringify(redactionResponseSchema)) as SchemaRequest;
}
