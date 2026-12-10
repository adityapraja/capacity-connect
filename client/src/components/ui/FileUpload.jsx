'use client';

import { useId, useState } from 'react';
import { FileText, Trash2, CloudUpload } from 'lucide-react';

const DEFAULT_MAX_SIZE = 50 * 1024 * 1024; // 50 MB document cap per API.md §7

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** idx).toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function FileUpload({
  id,
  label = 'Upload file',
  accept = '.pdf,.png,.jpg,.jpeg,.mp4,.ppt,.pptx,.doc,.docx',
  maxSizeBytes = DEFAULT_MAX_SIZE,
  multiple = false,
  files = [],
  progress = null,
  error = null,
  helperText = 'PDF, PNG, JPEG, MP4, PPT/PPTX, DOC/DOCX',
  onFilesSelected,
  onRemove,
  disabled = false,
}) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const errorId = `${inputId}-error`;
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState(null);

  const activeError = error || validationError;

  const validateAndEmit = fileList => {
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;

    const oversized = incoming.find(file => file.size > maxSizeBytes);
    if (oversized) {
      setValidationError(
        `"${oversized.name}" exceeds the ${formatBytes(maxSizeBytes)} size limit.`
      );
      return;
    }

    setValidationError(null);
    onFilesSelected?.(multiple ? incoming : [incoming[0]]);
  };

  return (
    <div className="w-full">
      {label && <span className="mb-1.5 block text-sm font-medium text-ink">{label}</span>}

      <label
        htmlFor={inputId}
        onDragOver={e => {
          e.preventDefault();
          if (!disabled) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={e => {
          e.preventDefault();
          setIsDragging(false);
          if (!disabled) validateAndEmit(e.dataTransfer.files);
        }}
        className={[
          'relative flex flex-col items-center justify-center rounded-card border-2 border-dashed px-6 py-7 text-center transition-colors',
          'focus-within:ring-2 focus-within:ring-primary-700 focus-within:ring-offset-2',
          disabled ? 'cursor-not-allowed bg-surface-muted opacity-60' : 'cursor-pointer bg-surface',
          isDragging
            ? 'border-primary-700 bg-primary-50/50'
            : activeError
              ? 'border-danger-600'
              : 'border-surface-border hover:border-primary-400',
        ].join(' ')}
      >
        <input
          id={inputId}
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          aria-invalid={Boolean(activeError)}
          aria-describedby={activeError ? errorId : undefined}
          className="sr-only"
          onChange={e => {
            validateAndEmit(e.target.files);
            e.target.value = '';
          }}
        />
        <CloudUpload className="mb-2 h-7 w-7 text-primary-700" aria-hidden="true" />
        <p className="text-sm font-medium text-ink">
          Drag and drop or{' '}
          <span className="text-primary-700 underline underline-offset-2">browse</span>
        </p>
        <p className="mt-1 text-xs tabular-nums text-ink-subtle">
          {helperText} · Max {formatBytes(maxSizeBytes)}
        </p>
      </label>

      {typeof progress === 'number' && (
        <div className="mt-3 tabular-nums">
          <div className="mb-1 flex justify-between text-xs text-ink-muted">
            <span>Uploading…</span>
            <span>{Math.min(100, Math.max(0, progress))}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
            <div
              className="h-full bg-primary-700 transition-all"
              style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
            />
          </div>
        </div>
      )}

      {activeError && (
        <p id={errorId} role="alert" className="mt-1.5 text-xs font-medium text-danger-700">
          {activeError}
        </p>
      )}

      {files.length > 0 && (
        <ul className="mt-3 space-y-2" aria-label="Selected files">
          {files.map((file, idx) => (
            <li
              key={`${file.name}-${idx}`}
              className="flex items-center justify-between gap-3 rounded-control border border-surface-border bg-surface px-3 py-2 text-sm"
            >
              <div className="flex min-w-0 items-center gap-2">
                <FileText className="h-4 w-4 shrink-0 text-primary-700" aria-hidden="true" />
                <span className="truncate font-medium text-ink">{file.name}</span>
                <span className="shrink-0 text-xs tabular-nums text-ink-subtle">
                  ({formatBytes(file.size)})
                </span>
              </div>
              {onRemove && (
                <button
                  type="button"
                  onClick={() => onRemove(idx, file)}
                  aria-label={`Remove ${file.name}`}
                  className="rounded-control p-1 text-ink-subtle hover:bg-surface-muted hover:text-danger-700"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default FileUpload;
