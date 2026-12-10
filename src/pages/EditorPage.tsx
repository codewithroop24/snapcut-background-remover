import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { BeforeAfterSlider } from '../components/preview/BeforeAfterSlider';
import { ImageDropzone } from '../components/upload/ImageDropzone';
import { authFetch } from '../lib/firebase';
import { useEditorStore } from '../store/editorStore';
import type { JobStatusDto } from '../types/api';
import { formatBytes } from '../utils/quota';

export function EditorPage() {
  const selectedImage = useEditorStore((s) => s.selectedImage);
  const activeJobId = useEditorStore((s) => s.activeJobId);
  const comparisonPercent = useEditorStore((s) => s.comparisonPercent);
  const viewMode = useEditorStore((s) => s.viewMode);
  const setSelectedImage = useEditorStore((s) => s.setSelectedImage);
  const setActiveJobId = useEditorStore((s) => s.setActiveJobId);
  const setComparisonPercent = useEditorStore((s) => s.setComparisonPercent);
  const setViewMode = useEditorStore((s) => s.setViewMode);
  const resetEditor = useEditorStore((s) => s.resetEditor);
  const addToast = useEditorStore((s) => s.addToast);

  const [submitting, setSubmitting] = useState(false);
  const [job, setJob] = useState<JobStatusDto | null>(null);
  const [resultObjectUrl, setResultObjectUrl] = useState<string | null>(null);
  const [errorState, setErrorState] = useState<{ code: string; message: string } | null>(null);
  const [progressValue, setProgressValue] = useState(20);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);

  // Clean up created object URL on unmount or reset
  useEffect(() => {
    return () => {
      if (resultObjectUrl) URL.revokeObjectURL(resultObjectUrl);
    };
  }, [resultObjectUrl]);

  // Poll active job status (supports page refresh recovery via sessionStorage activeJobId)
  useEffect(() => {
    if (!activeJobId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const poll = async () => {
      try {
        const res = await authFetch(`/api/jobs/${encodeURIComponent(activeJobId)}`);
        const data = await res.json();
        if (cancelled) return;

        if (!res.ok || !data.success) {
          setErrorState({
            code: data.error?.code ?? 'JOB_FETCH_FAILED',
            message: data.error?.message ?? 'Unable to retrieve processing job.',
          });
          setSubmitting(false);
          return;
        }

        const fetchedJob: JobStatusDto = data.job;
        setJob(fetchedJob);

        if (fetchedJob.status === 'processing' || fetchedJob.status === 'queued') {
          setProgressValue((p) => (p < 88 ? p + 12 : p));
          timer = setTimeout(poll, 1100);
          return;
        }

        setSubmitting(false);

        if (fetchedJob.status === 'failed') {
          setErrorState({
            code: fetchedJob.errorCode ?? 'PROCESSING_FAILED',
            message: fetchedJob.errorMessage ?? 'Unable to process this image. Please try again.',
          });
          return;
        }

        if (fetchedJob.status === 'expired') {
          setErrorState({
            code: 'ASSET_EXPIRED',
            message: 'Temporary storage for this result has expired (30-minute limit). Please upload again.',
          });
          return;
        }

        if (fetchedJob.status === 'completed' && fetchedJob.resultUrl) {
          setProgressValue(100);
          const imgRes = await authFetch(fetchedJob.resultUrl);
          if (imgRes.ok) {
            const blob = await imgRes.blob();
            const objUrl = URL.createObjectURL(blob);
            setResultObjectUrl((prev) => {
              if (prev) URL.revokeObjectURL(prev);
              return objUrl;
            });
          }
        }
      } catch {
        if (!cancelled) {
          timer = setTimeout(poll, 2000);
        }
      }
    };

    void poll();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [activeJobId]);

  const handleRemoveBackground = async () => {
    if (!selectedImage || submitting) return;
    setSubmitting(true);
    setErrorState(null);
    setJob(null);
    setProgressValue(18);

    try {
      // Step 1: Request upload session
      const sessionRes = await authFetch('/api/upload/session', {
        method: 'POST',
        body: JSON.stringify({
          filename: selectedImage.filename,
          mimeType: selectedImage.mimeType,
          sizeBytes: selectedImage.sizeBytes,
        }),
      });
      const sessionData = await sessionRes.json();
      if (!sessionRes.ok || !sessionData.success) {
        setErrorState({
          code: sessionData.error?.code ?? 'UPLOAD_SESSION_FAILED',
          message: sessionData.error?.message ?? 'Unable to create upload session.',
        });
        setSubmitting(false);
        return;
      }

      setProgressValue(35);

      let cloudinaryPublicId: string | undefined;
      let cloudinaryUrl: string | undefined;

      // Step 2: Direct upload to Cloudinary if configured
      if (sessionData.storageProvider === 'cloudinary' && sessionData.cloudinary) {
        const cld = sessionData.cloudinary;
        const blobRes = await fetch(selectedImage.previewDataUrl);
        const fileBlob = await blobRes.blob();
        const formData = new FormData();
        formData.append('file', fileBlob, selectedImage.filename);
        formData.append('api_key', cld.apiKey);
        formData.append('timestamp', String(cld.timestamp));
        formData.append('folder', cld.folder);
        formData.append('public_id', cld.publicId);
        formData.append('type', cld.type);
        formData.append('signature', cld.signature);

        const cldUpload = await fetch(cld.uploadUrl, { method: 'POST', body: formData });
        if (cldUpload.ok) {
          const cldResult = await cldUpload.json();
          cloudinaryPublicId = cldResult.public_id;
          cloudinaryUrl = cldResult.secure_url;
          await authFetch('/api/upload/complete', {
            method: 'POST',
            body: JSON.stringify({ sessionId: sessionData.sessionId, publicId: cloudinaryPublicId }),
          });
        }
      }

      setProgressValue(52);

      // Step 3: Trigger AI processing job
      const idempotencyKey = `${selectedImage.filename}-${selectedImage.sizeBytes}-${Date.now()}`;
      const processRes = await authFetch('/api/process', {
        method: 'POST',
        body: JSON.stringify({
          filename: selectedImage.filename,
          mimeType: selectedImage.mimeType,
          sizeBytes: selectedImage.sizeBytes,
          imageBase64: cloudinaryUrl ? undefined : selectedImage.previewDataUrl,
          cloudinaryPublicId,
          cloudinaryUrl,
          idempotencyKey,
        }),
      });

      const processData = await processRes.json();
      if (!processRes.ok || !processData.success) {
        setErrorState({
          code: processData.error?.code ?? 'PROCESSING_FAILED',
          message: processData.error?.message ?? 'Unable to process image.',
        });
        setSubmitting(false);
        return;
      }

      setActiveJobId(processData.jobId);
    } catch {
      setErrorState({
        code: 'NETWORK_ERROR',
        message: 'Network interruption while starting processing. Please check your connection and retry.',
      });
      setSubmitting(false);
    }
  };

  const handleReplaceFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        setActiveJobId(null);
        setJob(null);
        setErrorState(null);
        setResultObjectUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
        setSelectedImage({
          filename: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          width: img.naturalWidth,
          height: img.naturalHeight,
          previewDataUrl: dataUrl,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadPng = async () => {
    if (!resultObjectUrl && !job?.resultUrl) return;
    try {
      let urlToDownload = resultObjectUrl;
      if (!urlToDownload && job?.resultUrl) {
        const res = await authFetch(job.resultUrl);
        if (!res.ok) throw new Error('Download expired');
        const blob = await res.blob();
        urlToDownload = URL.createObjectURL(blob);
      }
      if (!urlToDownload) return;
      const a = document.createElement('a');
      a.href = urlToDownload;
      a.download = 'snapcut-ai-result.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      addToast({ type: 'success', title: 'PNG downloaded', description: 'Saved as snapcut-ai-result.png' });
    } catch {
      addToast({
        type: 'error',
        title: 'Download failed',
        description: 'Temporary file may have expired. Please process the image again.',
      });
    }
  };

  const handleProcessAnother = () => {
    if (resultObjectUrl) URL.revokeObjectURL(resultObjectUrl);
    setResultObjectUrl(null);
    setJob(null);
    setErrorState(null);
    setSubmitting(false);
    resetEditor();
  };

  const isProcessing =
    submitting || job?.status === 'processing' || job?.status === 'queued';
  const isCompleted = job?.status === 'completed' && Boolean(resultObjectUrl);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex flex-col justify-between gap-4 border-b border-[#263449] pb-6 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#F8FAFC] sm:text-3xl">
            Background Remover Editor
          </h1>
          <p className="mt-1.5 text-sm text-[#94A3B8]">
            Upload an image, remove its background with AI, inspect transparency, and download as PNG.
          </p>
        </div>
        <p className="text-xs text-[#94A3B8]">
          Temporary files auto-expire in 30 minutes
        </p>
      </div>

      {/* Hidden input for Replace Image action */}
      <input
        ref={replaceInputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        className="sr-only"
        aria-label="Replace image file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleReplaceFile(f);
          e.target.value = '';
        }}
      />

      {/* STATE 1: Initial Upload Screen */}
      {!selectedImage && !activeJobId && (
        <div className="mt-8">
          <ImageDropzone
            onImageSelected={(img) => {
              setErrorState(null);
              setJob(null);
              setSelectedImage(img);
            }}
          />
        </div>
      )}

      {/* STATE 2: Processing Screen */}
      {isProcessing && (
        <div className="mt-8 rounded-2xl border border-[#263449] bg-[#151D2B] p-8 sm:p-12 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-[#263449] bg-[#101725]">
            <Loader2 className="h-8 w-8 animate-spin text-[#22C5E8]" aria-hidden="true" />
          </div>
          <h2 className="mt-5 font-display text-xl font-bold text-[#F8FAFC]">
            Removing background...
          </h2>
          <p className="mt-2 text-sm text-[#94A3B8]">
            Transmitting image to AI provider and verifying transparent PNG alpha channel.
          </p>
          <div className="mx-auto mt-6 max-w-md">
            <div className="flex justify-between text-xs text-[#94A3B8] tabular-nums">
              <span>Processing job</span>
              <span>{progressValue}%</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#101725]">
              <div
                className="brand-gradient h-full transition-all duration-300"
                style={{ width: `${progressValue}%` }}
              />
            </div>
          </div>
          {activeJobId && (
            <p className="mt-5 font-mono-tabular text-xs text-[#94A3B8]">
              Job ID: {activeJobId}
            </p>
          )}
        </div>
      )}

      {/* STATE 3: Result Screen */}
      {!isProcessing && isCompleted && resultObjectUrl && (
        <div className="mt-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#263449] bg-[#151D2B] p-4">
            <div className="flex items-center gap-1 rounded-xl bg-[#101725] p-1">
              {(['split', 'result', 'original'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  className={`h-9 rounded-lg px-3.5 text-xs font-semibold capitalize transition-colors ${
                    viewMode === mode
                      ? 'brand-gradient text-[#F8FAFC]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  {mode === 'split' ? 'Compare' : mode === 'result' ? 'Transparent PNG' : 'Original'}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleProcessAnother}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#263449] bg-[#101725] px-4 text-xs font-semibold text-[#F8FAFC] transition-colors hover:border-[#3B82F6]"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Process Another Image
              </button>
              <button
                type="button"
                onClick={handleDownloadPng}
                className="brand-gradient inline-flex h-10 items-center gap-2 rounded-xl px-5 text-xs font-semibold text-[#F8FAFC] transition-opacity hover:opacity-95"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Download PNG
              </button>
            </div>
          </div>

          {viewMode === 'split' && selectedImage ? (
            <BeforeAfterSlider
              beforeSrc={selectedImage.previewDataUrl}
              afterSrc={resultObjectUrl}
              value={comparisonPercent}
              onChange={setComparisonPercent}
            />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-[#263449] bg-checkerboard aspect-[4/3]">
              <img
                src={viewMode === 'original' && selectedImage ? selectedImage.previewDataUrl : resultObjectUrl}
                alt={viewMode === 'original' ? 'Original uploaded image' : 'Transparent PNG cutout'}
                className="h-full w-full object-contain"
              />
            </div>
          )}

          {job && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#263449] bg-[#101725] px-5 py-3 text-xs text-[#94A3B8]">
              <span>
                File: <strong className="text-[#F8FAFC]">{job.originalFilename}</strong>
              </span>
              {job.width && job.height && (
                <span className="font-mono-tabular">
                  {job.width} × {job.height} px · PNG with Alpha
                </span>
              )}
              <span>Expires at {new Date(job.expiresAt).toLocaleTimeString()}</span>
            </div>
          )}
        </div>
      )}

      {/* STATE 4: After Upload Preview (and Error / Configuration Feedback) */}
      {!isProcessing && !isCompleted && selectedImage && (
        <div className="mt-8 grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <div className="overflow-hidden rounded-2xl border border-[#263449] bg-[#151D2B] p-4">
              <div className="overflow-hidden rounded-xl bg-[#101725] aspect-[4/3]">
                <img
                  src={selectedImage.previewDataUrl}
                  alt={selectedImage.filename}
                  className="h-full w-full object-contain"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-4">
            <div className="rounded-2xl border border-[#263449] bg-[#151D2B] p-6">
              <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">Image Details</h2>

              <dl className="mt-4 space-y-3 border-t border-[#263449] pt-4 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[#94A3B8]">Filename</dt>
                  <dd className="truncate font-medium text-[#F8FAFC] max-w-[180px]" title={selectedImage.filename}>
                    {selectedImage.filename}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[#94A3B8]">Dimensions</dt>
                  <dd className="font-mono-tabular font-medium text-[#F8FAFC]">
                    {selectedImage.width} × {selectedImage.height} px
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[#94A3B8]">File Size</dt>
                  <dd className="font-mono-tabular font-medium text-[#F8FAFC]">
                    {formatBytes(selectedImage.sizeBytes)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[#94A3B8]">Output Format</dt>
                  <dd className="font-mono-tabular font-medium text-[#22C5E8]">PNG (Alpha)</dd>
                </div>
              </dl>

              <p className="mt-5 rounded-xl border border-[#263449] bg-[#101725] p-3 text-xs leading-relaxed text-[#94A3B8]">
                Images are sent securely to the configured AI provider and deleted automatically
                after 30 minutes.
              </p>

              <div className="mt-6 space-y-3">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleRemoveBackground}
                  className="brand-gradient flex h-12 w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold text-[#F8FAFC] transition-opacity hover:opacity-95 disabled:opacity-60"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Remove Background
                </button>

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => replaceInputRef.current?.click()}
                    className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#263449] bg-[#101725] px-3.5 text-xs font-semibold text-[#F8FAFC] transition-colors hover:border-[#3B82F6] whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Replace Image
                  </button>
                  <button
                    type="button"
                    onClick={handleProcessAnother}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#263449] bg-[#101725] px-4 text-xs font-semibold text-[#94A3B8] transition-colors hover:border-[#EF4444]/60 hover:text-[#FCA5A5] whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Error / Configuration Missing Feedback */}
      {errorState && (
        <div
          role="alert"
          className="mt-6 rounded-2xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-6"
        >
          <div className="flex items-start gap-3">
            {errorState.code === 'AI_PROVIDER_NOT_CONFIGURED' ? (
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#EF4444]" aria-hidden="true" />
            ) : (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#EF4444]" aria-hidden="true" />
            )}
            <div className="min-w-0 flex-1">
              <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                {errorState.code === 'AI_PROVIDER_NOT_CONFIGURED'
                  ? 'AI Background Removal Provider Not Configured'
                  : 'Unable to Complete Processing'}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#FCA5A5]">
                {errorState.message}
              </p>
              {errorState.code === 'AI_PROVIDER_NOT_CONFIGURED' && (
                <p className="mt-3 text-xs leading-relaxed text-[#94A3B8]">
                  Setup step: Set <code className="text-[#F8FAFC]">BACKGROUND_REMOVAL_API_KEY</code>{' '}
                  (from remove.bg or a compatible provider) in your server environment secrets and
                  restart the server. Any reserved credit was automatically released.
                </p>
              )}
              {(errorState.code === 'GUEST_LIMIT_REACHED' ||
                errorState.code === 'INSUFFICIENT_CREDITS' ||
                errorState.code === 'DAILY_LIMIT_REACHED') && (
                <div className="mt-4 flex flex-wrap gap-3">
                  <Link
                    to="/pricing"
                    className="brand-gradient inline-flex h-10 items-center rounded-xl px-4 text-xs font-semibold text-[#F8FAFC]"
                  >
                    View Plans & Credits
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex h-10 items-center rounded-xl border border-[#263449] bg-[#101725] px-4 text-xs font-semibold text-[#F8FAFC]"
                  >
                    Sign In
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
