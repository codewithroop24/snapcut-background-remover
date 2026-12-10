import React, { useRef, useState } from 'react';
import { AlertCircle, ImagePlus, Upload } from 'lucide-react';
import { validateImageFileMeta } from '../../schemas/validation';
import type { SelectedEditorImage } from '../../store/editorStore';
import { formatBytes } from '../../utils/quota';

interface ImageDropzoneProps {
  onImageSelected: (image: SelectedEditorImage) => void;
  compact?: boolean;
}

export function ImageDropzone({ onImageSelected, compact = false }: ImageDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFile = (file: File) => {
    setError(null);
    const validation = validateImageFileMeta({
      filename: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
    });

    if (!validation.valid) {
      setError(validation.message);
      return;
    }

    const reader = new FileReader();
    setProgress(15);

    reader.onprogress = (evt) => {
      if (evt.lengthComputable) {
        setProgress(Math.min(90, Math.round((evt.loaded / evt.total) * 90)));
      }
    };

    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        setProgress(100);
        onImageSelected({
          filename: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          width: img.naturalWidth,
          height: img.naturalHeight,
          previewDataUrl: dataUrl,
        });
        setTimeout(() => setProgress(null), 200);
      };
      img.onerror = () => {
        setProgress(null);
        setError('Unable to decode this image file. Please try another JPG, PNG, or WEBP.');
      };
      img.src = dataUrl;
    };

    reader.onerror = () => {
      setProgress(null);
      setError('Failed to read the selected file.');
    };

    reader.readAsDataURL(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  return (
    <div className="w-full">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`relative rounded-2xl border-2 border-dashed transition-colors ${
          dragging
            ? 'border-[#22C5E8] bg-[#2563EB]/10'
            : 'border-[#3B82F6]/45 bg-[#151D2B] hover:border-[#22C5E8]/80'
        } ${compact ? 'p-6 sm:p-8' : 'p-8 sm:p-14'}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          aria-label="Upload image file"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFile(file);
            e.target.value = '';
          }}
        />

        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#263449] bg-[#101725] text-[#22C5E8]">
            {compact ? <Upload className="h-6 w-6" aria-hidden="true" /> : <ImagePlus className="h-7 w-7" aria-hidden="true" />}
          </div>

          <h3 className="mt-4 font-display text-lg font-semibold text-[#F8FAFC]">
            {dragging ? 'Drop your image to start' : 'Drag and drop an image here'}
          </h3>
          <p className="mt-1.5 text-sm text-[#94A3B8]">
            JPG, JPEG, PNG, WEBP · Max <span className="whitespace-nowrap">{formatBytes(10 * 1024 * 1024)}</span>
          </p>

          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="brand-gradient mt-6 inline-flex h-11 items-center gap-2 rounded-lg px-6 text-sm font-semibold text-[#F8FAFC] transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C5E8] whitespace-nowrap shrink-0"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            Upload Image
          </button>

          {progress !== null && (
            <div className="mt-5 w-full max-w-xs" aria-label="Upload progress">
              <div className="flex justify-between text-xs text-[#94A3B8] tabular-nums">
                <span>Reading image...</span>
                <span>{progress}%</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#101725]">
                <div
                  className="brand-gradient h-full transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-5 flex items-center gap-2 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-2.5 text-left text-xs font-medium text-[#FCA5A5]"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-[#EF4444]" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
