import React from 'react';
import { ExternalLink, RefreshCw, Download, RotateCcw } from 'lucide-react';
import { AppUpdateState } from '../../../types';
import { MarkdownContent } from '../../markdown/MarkdownContent';

interface AboutTabProps {
  appVersion: string;
  slornexDp: string;
  updateState: AppUpdateState;
  onCheckUpdates: () => void;
  onDownloadUpdate: () => void;
  onInstallUpdate: () => void;
  onClearData: () => void;
}

export const AboutTab: React.FC<AboutTabProps> = ({
  appVersion,
  slornexDp,
  updateState,
  onCheckUpdates,
  onDownloadUpdate,
  onInstallUpdate,
  onClearData,
}) => {
  return (
    <div className="space-y-5">
      {/* App Info Card */}
      <div className="bg-th-panel border border-th-border rounded-2xl p-5 flex items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <img
            src="./logo.svg"
            alt="Quite"
            className="w-12 h-12 rounded-xl border border-th-border bg-th-surface p-1.5 shrink-0"
          />
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold text-th-text">Quite</h3>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-th-surface text-th-text-2 border border-th-border">
                v{appVersion}
              </span>
            </div>
            <p className="text-xs text-th-muted mt-1.5 leading-relaxed">
              A quiet, local-first AI chat desktop application with branching conversations, custom system roles, and multi-provider support.
            </p>
            <div className="flex items-center gap-2.5 mt-3 flex-wrap">
              <a
                href="https://github.com/slornex/Quite"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-th-surface hover:bg-th-elevated border border-th-border text-xs text-th-text transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                GitHub Repository
              </a>
              <button
                type="button"
                onClick={
                  updateState.status === 'downloaded'
                    ? onInstallUpdate
                    : updateState.status === 'available'
                      ? onDownloadUpdate
                      : onCheckUpdates
                }
                disabled={updateState.status === 'checking' || updateState.status === 'downloading'}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-th-surface hover:bg-th-elevated disabled:opacity-70 border border-th-border text-xs text-th-text transition-colors cursor-pointer"
              >
                {updateState.status === 'downloaded' ? (
                  <RotateCcw className="w-3.5 h-3.5 text-emerald-500" />
                ) : updateState.status === 'available' ? (
                  <Download className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      updateState.status === 'checking' || updateState.status === 'downloading'
                        ? 'animate-spin'
                        : ''
                    }`}
                  />
                )}
                {updateState.status === 'checking'
                  ? 'Checking…'
                  : updateState.status === 'downloading'
                    ? `Downloading… ${Math.round(updateState.progress?.percent ?? 0)}%`
                    : updateState.status === 'downloaded'
                      ? 'Restart & Install'
                      : updateState.status === 'latest'
                        ? `Up to date (v${appVersion})`
                        : updateState.status === 'available'
                          ? `Download v${updateState.version?.replace(/^v/i, '')}`
                          : updateState.status === 'error'
                            ? 'Check failed — Retry'
                            : 'Check for updates'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Update Available / Downloading / Ready Card */}
      {(updateState.status === 'available' ||
        updateState.status === 'downloading' ||
        updateState.status === 'downloaded') && (
        <div className="bg-th-panel border border-emerald-500/35 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-semibold text-emerald-500">
                {updateState.status === 'downloaded'
                  ? `Update Ready (v${updateState.version?.replace(/^v/i, '')})`
                  : updateState.status === 'downloading'
                    ? `Downloading v${updateState.version?.replace(/^v/i, '')}…`
                    : `New Update Available (v${updateState.version?.replace(/^v/i, '')})`}
              </h4>
              <p className="text-xs text-th-muted mt-0.5">
                You are currently on v{appVersion}.
              </p>
            </div>
            {updateState.status === 'available' && (
              <button
                type="button"
                onClick={onDownloadUpdate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-medium text-white transition-colors shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download Update
              </button>
            )}
            {updateState.status === 'downloaded' && (
              <button
                type="button"
                onClick={onInstallUpdate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-medium text-white transition-colors shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restart &amp; Install
              </button>
            )}
          </div>

          {updateState.status === 'downloading' && (
            <div className="space-y-1.5">
              <div className="h-2 w-full rounded-full bg-th-surface border border-th-border overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-150 rounded-full"
                  style={{
                    width: `${Math.max(0, Math.min(100, updateState.progress?.percent ?? 0))}%`,
                  }}
                />
              </div>
              <div className="flex justify-between text-[11px] font-mono text-th-muted">
                <span>{Math.round(updateState.progress?.percent ?? 0)}%</span>
                {updateState.progress?.total ? (
                  <span>
                    {(updateState.progress.transferred / (1024 * 1024)).toFixed(1)} MB /{' '}
                    {(updateState.progress.total / (1024 * 1024)).toFixed(1)} MB
                  </span>
                ) : null}
              </div>
            </div>
          )}

          {updateState.notes && (
            <div className="border-t border-th-border pt-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-th-muted block mb-2">
                What&apos;s New
              </span>
              <div className="max-h-48 overflow-y-auto pr-1 text-xs text-th-text-2">
                <MarkdownContent content={updateState.notes} />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Developer Card */}
      <div className="bg-th-panel border border-th-border rounded-2xl p-5 flex items-center gap-4">
        <img
          src={slornexDp}
          alt="Slornex"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = 'none';
          }}
          className="w-12 h-12 rounded-full border border-th-border object-cover shrink-0 bg-th-surface"
        />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h4 className="text-sm font-semibold text-th-text">Slornex</h4>
            <span className="text-[10px] uppercase tracking-wider text-th-muted bg-th-surface px-2 py-0.5 rounded">
              Developer
            </span>
          </div>
          <p className="text-xs text-th-muted mt-1 leading-relaxed">
            Creator &amp; maintainer of Quite. Building fast, private, local-first AI tools.
          </p>
        </div>
      </div>

      {/* Danger Zone: Clear App Data */}
      <div className="bg-red-950/15 border border-red-900/40 rounded-2xl p-5 flex items-center justify-between gap-4">
        <div>
          <h4 className="text-sm font-semibold text-red-300">Clear App Data</h4>
          <p className="text-xs text-th-muted mt-1 leading-relaxed">
            Permanently delete all conversations, providers, API keys, system roles, and shortcuts.
          </p>
        </div>
        <button
          type="button"
          onClick={onClearData}
          className="px-3.5 py-2 rounded-lg bg-red-600/90 hover:bg-red-500 text-xs font-medium text-white transition-colors shrink-0 cursor-pointer"
        >
          Clear all data
        </button>
      </div>
    </div>
  );
};
