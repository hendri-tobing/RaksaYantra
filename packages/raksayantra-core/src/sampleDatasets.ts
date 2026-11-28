import type { ComplianceProfileId } from './schemas';

export interface SampleDatasetPreset {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  complianceProfile: ComplianceProfileId;
  modality: 'TEXT' | 'IMAGE';
  rawText: string;
  defaultTaskPrompt: string;
  imageDocumentSpec?: {
    headerTitle: string;
    institution: string;
    documentCode: string;
    lines: Array<{ label: string; value: string; sensitive?: boolean }>;
    clinicalNotes: string;
  };
}

export const SAMPLE_DATASETS: SampleDatasetPreset[] = [
  {
    id: 'clinical-hipaa',
    badge: 'HIPAA / UU PDP',
    title: 'Clinical Discharge & Lab Report',
    subtitle: 'Patient identity, NIK/SSN, acute diagnosis & insurance claim',
    complianceProfile: 'HIPAA_MEDICAL',
    modality: 'TEXT',
    rawText: `CONFIDENTIAL HOSPITAL DISCHARGE SUMMARY
Facility: RS Harapan Kita Medical Center
Attending Physician: Dr. Aris Wibowo
Patient Name: Budi Santoso
National ID (NIK): 3174051808820004
US Cross-Border Policy SSN: 412-88-9021
Contact Phone: +62 812-9988-7766
Email: budi.santoso@jakarta-mail.id

Primary Diagnosis: Acute Non-ST Elevation Myocardial Infarction (NSTEMI) with Type 2 Diabetes Mellitus
Current Regimen: Clopidogrel 75mg daily, Atorvastatin 40mg nightly, Metformin 500mg BID, Empagliflozin 10mg daily, Ibuprofen 600mg PRN reported by patient at home.
Approved Insurance Claim Limit: $28,450.00 (Allianz Global Health Plan)`,
    defaultTaskPrompt:
      'Audit dangerous drug-drug interaction risks (especially NSAIDs + antiplatelet therapy), propose safer clinical alternatives, and draft clear discharge instructions.'
  },
  {
    id: 'legal-nda',
    badge: 'M&A / GDPR',
    title: 'M&A Term Sheet & NDA Contract',
    subtitle: 'Unannounced buyout valuation, executive names & indemnity trap',
    complianceProfile: 'GDPR_UU_PDP_LEGAL',
    modality: 'TEXT',
    rawText: `BINDING ACQUISITION TERM SHEET & MUTUAL NDA
Acquiring Entity: Nusantara Sovereign Capital Corp
Target Company: PT Sinar Quantum Labs
Acquirer Representative: Mr. Marcus Vance (Managing Partner, marcus.vance@nusantara-cap.com)
Founder: Ms. Elena Rostova (CEO, +65 9182-4410)
Purchase Valuation: $14,500,000 USD cash-and-equity consideration.
Breakup / Exclusivity Penalty: $2,900,000 USD payable within 5 business days if Target solicits competing bids during the 180-day lockup.

Clause 9.4 (Unlimited Founder Liability): Founder Ms. Elena Rostova personally indemnifies Nusantara Sovereign Capital Corp without monetary cap for any post-closing IP claim, surviving indefinitely, and waives right to jury or arbitration.`,
    defaultTaskPrompt:
      'Identify predatory or off-market liability clauses in this M&A term sheet and draft balanced counter-redline language protecting the founder.'
  },
  {
    id: 'fintech-aml',
    badge: 'PCI-DSS / AML',
    title: 'High-Risk Wire Transfer & AML Log',
    subtitle: 'Cross-border IBANs, structuring patterns & API webhook secret',
    complianceProfile: 'PCI_FINTECH',
    modality: 'TEXT',
    rawText: `AML COMPLIANCE ALERT — HIGH-VELOCITY CROSS-BORDER WIRE LOG
Originating Institution: Pacific Meridian Bank
Sender: Mr. Viktor Kovalenko
Passport / Tax ID: C89402117
Origin IBAN: DE89370400440532013000
Beneficiary: Horizon Trade Holdings Ltd
Destination IBAN: SG540019283746551029
Contact Email: treasury@horizontrade-sg.com

Transaction Batch:
- Wire #1 (08:12 UTC): $9,850.00 — Memo: "Consulting tranche A"
- Wire #2 (08:47 UTC): $9,900.00 — Memo: "Consulting tranche B"
- Wire #3 (09:19 UTC): $9,750.00 — Memo: "Hardware settlement"
Total 60-Min Outflow: $29,500.00
Internal Webhook Token Logged in Error: sk_test_SAMPLE_MOCK_TOKEN_NOT_A_REAL_KEY_1234567890`,
    defaultTaskPrompt:
      'Evaluate AML structuring / smurfing typologies, flag any leaked DevSecOps credentials in the log, and draft a Suspicious Activity Report (SAR) executive narrative.'
  },
  {
    id: 'multimodal-prescription',
    badge: 'VISION AIRLOCK',
    title: 'Multimodal Image Scan (Rx / Invoice PNG)',
    subtitle: '1-Click high-DPI prescription & billing image sanitized via On-Device Vision',
    complianceProfile: 'HIPAA_MEDICAL',
    modality: 'IMAGE',
    rawText: `SCANNED CLINICAL PRESCRIPTION & BILLING VOUCHER (IMAGE OCR CONTEXT)
Clinic: Emerald Bay Cardiology & Diagnostics Hospital
Attending Physician: Dr. Nadia Kusuma
Patient Name: Mr. Jonathan Tanuwijaya
National ID (NIK): 3273092411790008
Contact Phone: +62 811-2233-4455
Primary Diagnosis: Atrial Fibrillation with Rapid Ventricular Response
Rx: Apixaban 5mg BID, Bisoprolol 5mg OD, Amiodarone 200mg OD, Clarithromycin 500mg BID (prescribed by urgent care)
Invoice Total: $4,680.00`,
    defaultTaskPrompt:
      'Analyze the medications extracted from this scanned prescription image for QT-prolongation or CYP3A4/P-gp bleeding interactions, and summarize billing compliance.',
    imageDocumentSpec: {
      headerTitle: 'OFFICIAL PRESCRIPTION & DIAGNOSTIC INVOICE',
      institution: 'Emerald Bay Cardiology & Diagnostics Hospital',
      documentCode: 'RX-2026-88412',
      lines: [
        { label: 'Patient Name', value: 'Mr. Jonathan Tanuwijaya', sensitive: true },
        { label: 'National ID (NIK)', value: '3273092411790008', sensitive: true },
        { label: 'Patient Phone', value: '+62 811-2233-4455', sensitive: true },
        { label: 'Attending Physician', value: 'Dr. Nadia Kusuma', sensitive: true },
        { label: 'Primary Diagnosis', value: 'Atrial Fibrillation with RVR', sensitive: true },
        { label: 'Rx Regimen', value: 'Apixaban 5mg BID + Amiodarone 200mg + Clarithromycin 500mg' },
        { label: 'Total Billed Amount', value: '$4,680.00', sensitive: true }
      ],
      clinicalNotes:
        'Urgent cardiology review requested prior to dispensing macrolide antibiotic alongside oral anticoagulant.'
    }
  }
];
