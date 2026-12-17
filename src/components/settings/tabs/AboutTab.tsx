import React from 'react';
import { ExternalLink, RefreshCw, Download, RotateCcw } from 'lucide-react';

// lucide-react no longer ships brand icons, so the GitHub mark is inlined.
const GithubIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
  </svg>
);
import { AppUpdateState } from '../../../types';
import { MarkdownContent } from '../../markdown/MarkdownContent';

interface AboutTabProps {
  appVersion: string;
  updateState: AppUpdateState;
  onCheckUpdates: () => void;
  onDownloadUpdate: () => void;
  onInstallUpdate: () => void;
  onClearData: () => void;
}

const SectionLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="text-[10px] font-medium uppercase tracking-wider text-th-faint px-1">
    {children}
  </p>
);

export const AboutTab: React.FC<AboutTabProps> = ({
  appVersion,
  updateState,
  onCheckUpdates,
  onDownloadUpdate,
  onInstallUpdate,
  onClearData,
}) => {
  const status = updateState.status;
  const busy = status === 'checking' || status === 'downloading';
  const latestVersion = updateState.version?.replace(/^v/i, '') ?? '';

  // Single context-aware action for the Updates card.
  const updateAction =
    status === 'downloaded'
      ? { label: 'Restart & Install', icon: <RotateCcw className="w-3.5 h-3.5 text-emerald-500" />, run: onInstallUpdate }
      : status === 'available'
        ? {
            label:
              updateState.installerAvailable === false
                ? 'View release'
                : `Download v${latestVersion}`,
            icon: <Download className="w-3.5 h-3.5 text-emerald-500" />,
            run: onDownloadUpdate,
          }
        : status === 'error'
          ? { label: 'Retry check', icon: <RefreshCw className="w-3.5 h-3.5" />, run: onCheckUpdates }
          : {
              label: status === 'checking' ? 'Checking…' : status === 'downloading' ? `Downloading… ${Math.round(updateState.progress?.percent ?? 0)}%` : 'Check for updates',
              icon: (
                <RefreshCw
                  className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`}
                />
              ),
              run: onCheckUpdates,
            };

  const statusText =
    status === 'latest'
      ? `You're on the latest version (v${appVersion}).`
      : status === 'available'
        ? `v${latestVersion} is available — you're on v${appVersion}.`
        : status === 'downloaded'
          ? `v${latestVersion} is downloaded and ready to install.`
          : status === 'error'
            ? updateState.error || 'Update check failed.'
            : null;

  return (
    <div className="flex flex-col gap-6">
      {/* ── App ─────────────────────────────────────────── */}
      <div className="flex flex-col gap-2.5">
        <SectionLabel>App</SectionLabel>
        <div className="bg-th-panel border border-th-border rounded-2xl p-5">
          <div className="flex items-start gap-4">
            <img
              src="./logo.svg"
              alt="Quite"
              className="w-12 h-12 rounded-xl border border-th-border bg-th-surface p-1.5 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold text-th-text">Quite</h3>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-th-surface text-th-text-2 border border-th-border">
                  v{appVersion}
                </span>
              </div>
              <p className="text-xs text-th-muted mt-1.5 leading-relaxed">
                A quiet, local-first AI chat desktop app with branching
                conversations, custom system roles, and multi-provider support.
              </p>
              <a
                href="https://github.com/slornex/Quite"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 mt-3 px-3 py-1.5 rounded-lg bg-th-surface hover:bg-th-hover border border-th-border text-xs text-th-text transition-colors"
              >
                <GithubIcon className="w-3.5 h-3.5" />
                GitHub Repository
                <ExternalLink className="w-3 h-3 text-th-faint" />
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* ── Updates ─────────────────────────────────────── */}
      <div className="flex flex-col gap-2.5">
        <SectionLabel>Updates</SectionLabel>
        <div
          className={`bg-th-panel rounded-2xl p-5 border ${
            status === 'available' || status === 'downloaded'
              ? 'border-emerald-500/35'
              : 'border-th-border'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h4 className="text-sm font-semibold text-th-text">
                {status === 'available'
                  ? `Update v${latestVersion} available`
                  : status === 'downloaded'
                    ? `Update v${latestVersion} ready`
                    : 'Software updates'}
              </h4>
              {statusText && (
                <p className="text-xs text-th-muted mt-0.5 truncate">{statusText}</p>
              )}
            </div>
            <button
              type="button"
              onClick={updateAction.run}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-th-surface hover:bg-th-hover disabled:opacity-70 border border-th-border text-xs font-medium text-th-text transition-colors shrink-0 cursor-pointer"
            >
              {updateAction.icon}
              {updateAction.label}
            </button>
          </div>

          {status === 'downloading' && (
            <div className="mt-4 space-y-1.5">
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

          {updateState.notes &&
            (status === 'available' || status === 'downloaded') && (
              <div className="border-t border-th-border mt-4 pt-3">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-th-muted block mb-2">
                  What&apos;s New
                </span>
                <div className="max-h-48 overflow-y-auto pr-1 text-xs text-th-text-2">
                  <MarkdownContent content={updateState.notes} />
                </div>
              </div>
            )}
        </div>
      </div>

      {/* ── Developer ───────────────────────────────────── */}
      <div className="flex flex-col gap-2.5">
        <SectionLabel>Developer</SectionLabel>
        <div className="bg-th-panel border border-th-border rounded-2xl p-5">
          <div className="flex items-start gap-4">
            <img
              src="./slornex.png"
              alt="Slornex"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
              className="w-14 h-14 rounded-full border border-th-border object-cover shrink-0 bg-th-surface"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-sm font-semibold text-th-text">Slornex</h4>
                <span className="text-[10px] uppercase tracking-wider text-th-muted bg-th-surface px-2 py-0.5 rounded">
                  Developer
                </span>
                <span className="text-[10px] uppercase tracking-wider text-th-muted bg-th-surface px-2 py-0.5 rounded">
                  Maintainer
                </span>
              </div>
              <p className="text-xs text-th-muted mt-1.5 leading-relaxed">
                Creator and maintainer of Quite — a quiet, local-first AI chat
                desktop app with branching conversations, custom system roles,
                and multi-provider support. Focused on building fast, private
                tools that keep your data on your machine.
              </p>
              <div className="flex flex-wrap items-center gap-2 mt-3">
                <a
                  href="https://github.com/slornex"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-th-surface hover:bg-th-hover border border-th-border text-xs text-th-text transition-colors"
                >
                  <GithubIcon className="w-3.5 h-3.5" />
                  GitHub Profile
                  <ExternalLink className="w-3 h-3 text-th-faint" />
                </a>
                <a
                  href="https://github.com/slornex/Quite"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-th-surface hover:bg-th-hover border border-th-border text-xs text-th-text transition-colors"
                >
                  <GithubIcon className="w-3.5 h-3.5" />
                  Repository
                  <ExternalLink className="w-3 h-3 text-th-faint" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── License ─────────────────────────────────────── */}
      <div className="flex flex-col gap-2.5">
        <SectionLabel>License</SectionLabel>
        <div className="bg-th-panel border border-th-border rounded-2xl p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h4 className="text-sm font-semibold text-th-text flex items-center gap-2">
                MIT License
                <span className="text-[10px] font-mono uppercase tracking-wider text-th-muted bg-th-surface px-2 py-0.5 rounded border border-th-border">
                  Open Source
                </span>
              </h4>
              <p className="text-xs text-th-muted mt-1 leading-relaxed">
                Quite is free and open-source software. You are free to use,
                copy, modify, merge, publish, and distribute it.
              </p>
            </div>
            <a
              href="https://github.com/slornex/Quite/blob/main/LICENSE"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-th-surface hover:bg-th-hover border border-th-border text-xs text-th-text transition-colors shrink-0"
            >
              Full text
              <ExternalLink className="w-3 h-3 text-th-faint" />
            </a>
          </div>
          <div className="mt-4 rounded-xl bg-th-surface/60 border border-th-border p-4 space-y-4">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-th-faint mb-1">
                MIT License
              </p>
              <p className="text-xs text-th-text-2">
                Copyright (c) 2026 Slornex
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-th-faint mb-1">
                Permission
              </p>
              <p className="text-xs text-th-text-2 leading-relaxed">
                Permission is hereby granted, free of charge, to any person obtaining a copy
                of this software and associated documentation files (the &quot;Software&quot;), to deal
                in the Software without restriction, including without limitation the rights
                to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
                copies of the Software, and to permit persons to whom the Software is
                furnished to do so.
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-th-faint mb-1">
                Condition
              </p>
              <p className="text-xs text-th-text-2 leading-relaxed">
                The above copyright notice and this permission notice shall be included in all
                copies or substantial portions of the Software.
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-th-faint mb-1">
                Disclaimer
              </p>
              <p className="text-xs text-th-text-2 leading-relaxed">
                THE SOFTWARE IS PROVIDED &quot;AS IS&quot;, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
                IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
                FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
                AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
                LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
                OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
                SOFTWARE.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ── Data ────────────────────────────────────────── */}
      <div className="flex flex-col gap-2.5">
        <SectionLabel>Data</SectionLabel>
        <div className="bg-red-950/15 border border-red-900/40 rounded-2xl p-5 flex items-center justify-between gap-4">
          <div>
            <h4 className="text-sm font-semibold text-red-300">Clear App Data</h4>
            <p className="text-xs text-th-muted mt-1 leading-relaxed">
              Permanently delete all conversations, providers, API keys,
              system roles, and shortcuts.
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
    </div>
  );
};
