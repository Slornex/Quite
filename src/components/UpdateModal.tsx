import React from 'react';
import {
  Download,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  X,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import { MarkdownContent } from './MarkdownContent';

export interface AppUpdateState {
  status: 'idle' | 'checking' | 'latest' | 'available' | 'downloading' | 'downloaded' | 'error';
  version?: string;
  notes?: string;
  downloadUrl?: string;
  releaseUrl?: string;
  progress?: {
    percent: number;
    bytesPerSecond: number;
    transferred: number;
    total: number;
  };
  error?: string;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, i);
  return `${value.toFixed(i >= 2 ? 1 : 0)} ${units[i]}`;
}

interface UpdateModalProps {
  isOpen: boolean;
  currentVersion: string;
  updateState: AppUpdateState;
  onDownload: () => void;
  onInstall: () => void;
  onRetry: () => void;
  onClose: () => void;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  isOpen,
  currentVersion,
  updateState,
  onDownload,
  onInstall,
  onRetry,
  onClose,
}) => {
  if (!isOpen) return null;

  const { status, version, notes, progress, error } = updateState;
  if (
    status !== 'available' &&
    status !== 'downloading' &&
    status !== 'downloaded' &&
    status !== 'error'
  ) {
    return null;
  }

  const percent = Math.max(0, Math.min(100, progress?.percent ?? 0));

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center bg-black/65 backdrop-blur-sm animate-in fade-in duration-150 p-4"
      onClick={onClose}
    >
      <div
        className="bg-th-panel border border-th-border w-[460px] max-w-full rounded-2xl shadow-2xl overflow-hidden text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3 border-b border-th-border">
          <div className="flex items-center gap-2.5 min-w-0">
            {status === 'downloaded' ? (
              <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-500 shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            ) : status === 'error' ? (
              <div className="w-8 h-8 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-500 shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
            ) : (
              <div className="w-8 h-8 rounded-xl bg-th-surface border border-th-border flex items-center justify-center text-th-text shrink-0">
                {status === 'downloading' ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
              </div>
            )}
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-th-text truncate">
                {status === 'downloaded'
                  ? 'Update Ready to Install'
                  : status === 'downloading'
                    ? 'Downloading Update…'
                    : status === 'error'
                      ? 'Update Failed'
                      : 'New Update Available'}
              </h3>
              {version && (
                <div className="flex items-center gap-1.5 text-[11px] font-mono text-th-muted mt-0.5">
                  <span>v{currentVersion}</span>
                  <ArrowRight className="w-3 h-3" />
                  <span className="text-th-text font-medium">
                    {version.startsWith('v') ? version : `v${version}`}
                  </span>
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-th-muted hover:text-th-text hover:bg-th-surface transition-colors cursor-pointer"
            title={status === 'downloading' ? 'Minimize' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-4 space-y-4">
          {status === 'downloading' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-th-text-2 font-medium">
                  {progress && progress.total > 0
                    ? `${formatBytes(progress.transferred)} / ${formatBytes(progress.total)}`
                    : 'Downloading installer…'}
                </span>
                <span className="font-mono text-th-muted">
                  {percent.toFixed(0)}%
                  {progress && progress.bytesPerSecond > 0
                    ? ` · ${formatBytes(progress.bytesPerSecond)}/s`
                    : ''}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-th-surface border border-th-border overflow-hidden">
                <div
                  className="h-full bg-th-cta transition-all duration-150 rounded-full"
                  style={{ width: `${percent}%` }}
                />
              </div>
              <p className="text-[11px] text-th-muted">
                You can minimize this window and continue chatting while the update downloads.
              </p>
            </div>
          )}

          {status === 'downloaded' && (
            <p className="text-xs text-th-text-2 leading-relaxed">
              Version{' '}
              <span className="font-mono font-medium text-th-text">
                {version?.startsWith('v') ? version : `v${version}`}
              </span>{' '}
              has finished downloading. Restart Quite to apply the update now, or it will install automatically when you quit.
            </p>
          )}

          {status === 'error' && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-500 leading-relaxed">
              {error || 'An error occurred while checking or downloading the update.'}
            </div>
          )}

          {notes && status !== 'error' && (
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-th-muted block">
                What&apos;s New
              </span>
              <div className="max-h-52 overflow-y-auto pr-1.5 rounded-xl bg-th-surface/60 border border-th-border p-3 text-xs text-th-text-2">
                <MarkdownContent content={notes} />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-th-border bg-th-surface/30">
          {status === 'available' && (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 text-xs rounded-lg border border-th-border text-th-text-2 hover:text-th-text hover:bg-th-surface transition-colors cursor-pointer"
              >
                Later
              </button>
              <button
                type="button"
                onClick={onDownload}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs rounded-lg bg-th-cta text-th-cta-text hover:bg-th-cta-hover transition-colors font-medium cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download Update
              </button>
            </>
          )}

          {status === 'downloading' && (
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs rounded-lg border border-th-border text-th-text-2 hover:text-th-text hover:bg-th-surface transition-colors cursor-pointer"
            >
              Download in Background
            </button>
          )}

          {status === 'downloaded' && (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 text-xs rounded-lg border border-th-border text-th-text-2 hover:text-th-text hover:bg-th-surface transition-colors cursor-pointer"
              >
                Install on Quit
              </button>
              <button
                type="button"
                onClick={onInstall}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors font-medium cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restart &amp; Install
              </button>
            </>
          )}

          {status === 'error' && (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 text-xs rounded-lg border border-th-border text-th-text-2 hover:text-th-text hover:bg-th-surface transition-colors cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs rounded-lg bg-th-cta text-th-cta-text hover:bg-th-cta-hover transition-colors font-medium cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
