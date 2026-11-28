import type { SampleDatasetPreset } from '@raksayantra/core';

/**
 * Generates a crisp, realistic medical prescription / diagnostic invoice PNG in browser memory
 * so judges can test On-Device Multimodal Vision PII Sanitization in 1 click without hunting for a file.
 */
export function renderSampleDocumentToPng(
  spec: NonNullable<SampleDatasetPreset['imageDocumentSpec']>
): { dataUrl: string; base64Data: string; mimeType: 'image/png' } {
  const canvas = document.createElement('canvas');
  canvas.width = 920;
  canvas.height = 560;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { dataUrl: '', base64Data: '', mimeType: 'image/png' };
  }

  // Crisp paper background
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Top emerald/slate medical header band
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, canvas.width, 92);

  ctx.fillStyle = '#10B981';
  ctx.fillRect(0, 88, canvas.width, 4);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 20px Inter, sans-serif';
  ctx.fillText(spec.institution, 32, 42);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 13px JetBrains Mono, monospace';
  ctx.fillText(`${spec.headerTitle}  |  REF: ${spec.documentCode}`, 32, 68);

  // Confidential stamp
  ctx.strokeStyle = '#EF4444';
  ctx.lineWidth = 2;
  ctx.strokeRect(700, 24, 188, 40);
  ctx.fillStyle = '#EF4444';
  ctx.font = 'bold 13px JetBrains Mono, monospace';
  ctx.fillText('CONTAINS RAW PHI / PII', 712, 49);

  // Document rows
  let y = 138;
  for (const row of spec.lines) {
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(32, y + 12, canvas.width - 64, 1);

    ctx.fillStyle = '#475569';
    ctx.font = '600 14px Inter, sans-serif';
    ctx.fillText(`${row.label}:`, 36, y);

    if (row.sensitive) {
      ctx.fillStyle = '#FEF2F2';
      ctx.fillRect(246, y - 18, 630, 26);
      ctx.fillStyle = '#991B1B';
      ctx.font = '600 15px JetBrains Mono, monospace';
    } else {
      ctx.fillStyle = '#0F172A';
      ctx.font = '500 15px Inter, sans-serif';
    }
    ctx.fillText(row.value, 254, y);
    y += 44;
  }

  // Footer clinical note box
  ctx.fillStyle = '#EFF6FF';
  ctx.strokeStyle = '#93C5FD';
  ctx.lineWidth = 1.5;
  ctx.fillRect(32, 456, canvas.width - 64, 72);
  ctx.strokeRect(32, 456, canvas.width - 64, 72);

  ctx.fillStyle = '#1E3A8A';
  ctx.font = '600 13px Inter, sans-serif';
  ctx.fillText('CLINICAL TRIAGE NOTE:', 48, 482);
  ctx.fillStyle = '#1E293B';
  ctx.font = '14px Inter, sans-serif';
  ctx.fillText(spec.clinicalNotes, 48, 508);

  const dataUrl = canvas.toDataURL('image/png');
  const base64Data = dataUrl.replace(/^data:image\/png;base64,/, '');
  return {
    dataUrl,
    base64Data,
    mimeType: 'image/png'
  };
}
