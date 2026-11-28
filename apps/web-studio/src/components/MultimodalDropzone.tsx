import React, { useRef } from 'react';
import { ImagePlus, X, Eye } from 'lucide-react';

interface MultimodalDropzoneProps {
  imagePreviewUrl: string | null;
  onImageSelected: (payload: {
    dataUrl: string;
    base64Data: string;
    mimeType: string;
  }) => void;
  onClearImage: () => void;
}

export const MultimodalDropzone: React.FC<MultimodalDropzoneProps> = ({
  imagePreviewUrl,
  onImageSelected,
  onClearImage
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type)) return;

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64Data = dataUrl.split(',')[1] || '';
      onImageSelected({
        dataUrl,
        base64Data,
        mimeType: file.type
      });
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="mt-2.5">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />

      {imagePreviewUrl ? (
        <div className="relative overflow-hidden rounded-lg border border-amber-500/40 bg-slate-950 p-2">
          <div className="mb-1.5 flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-mono text-amber-300">
              <Eye className="h-3.5 w-3.5" />
              MULTIMODAL VISION INPUT LOADED (JPEG/PNG Local Airlock)
            </span>
            <button
              type="button"
              onClick={onClearImage}
              className="inline-flex items-center gap-1 rounded bg-slate-800 px-1.5 py-0.5 text-slate-300 hover:bg-rose-950 hover:text-rose-300"
            >
              <X className="h-3 w-3" />
              Remove Image
            </button>
          </div>
          <img
            src={imagePreviewUrl}
            alt="Sensitive document scan for on-device PII scrubbing"
            className="max-h-44 w-full rounded border border-slate-800 object-contain bg-white"
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-slate-700 bg-slate-900/40 px-3 py-2 text-xs text-slate-400 transition hover:border-amber-500/50 hover:text-amber-200"
        >
          <ImagePlus className="h-4 w-4 text-amber-400" />
          Attach Prescription / Contract / ID Image (JPEG/PNG On-Device Vision Airlock)
        </button>
      )}
    </div>
  );
};
