import React from 'react';
import { Shrink } from 'lucide-react';
import { CompressionSettings, CompressionStyle, EndpointConfig } from '../../../types';
import { defaultCompressionSettings, COMPRESSION_PRESETS } from '../../../services/storage';

interface CompressionTabProps {
  compression?: CompressionSettings;
  endpoints: EndpointConfig[];
  onUpdate: (patch: Partial<CompressionSettings>) => void;
}

const SectionLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="text-[10px] font-medium uppercase tracking-wider text-th-faint px-1">
    {children}
  </p>
);

const Card: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <div className={`bg-th-panel border border-th-border rounded-2xl p-5 ${className}`}>
    {children}
  </div>
);

const FieldLabel: React.FC<{ title: string; hint?: string }> = ({ title, hint }) => (
  <div>
    <p className="text-sm text-th-text font-medium">{title}</p>
    {hint && <p className="text-[11px] text-th-faint mt-0.5">{hint}</p>}
  </div>
);

const numberInputClass =
  'bg-th-surface border border-th-border rounded-lg px-3 py-1.5 text-sm text-th-text text-center font-mono hover:border-th-border-strong focus:outline-none focus:border-emerald-500/60 transition-colors';

export const CompressionTab: React.FC<CompressionTabProps> = ({
  compression,
  endpoints,
  onUpdate,
}) => {
  const mode = compression?.mode ?? 'from_checkpoint';
  const style = compression?.style ?? 'balanced';

  return (
    <div className="flex flex-col gap-6 max-w-2xl">
      <div>
        <h3 className="text-sm font-semibold text-th-text mb-1">Context Compression</h3>
        <p className="text-xs text-th-muted">
          Older messages are summarized into a checkpoint so long chats stay
          fast and cheap. Full history is always kept in the chat and map.
        </p>
      </div>

      {/* ── Scope ───────────────────────────────────────── */}
      <div className="flex flex-col gap-2.5">
        <SectionLabel>Scope</SectionLabel>
        <Card>
          <FieldLabel
            title="What gets compressed"
            hint="Choose which messages are folded into the checkpoint when you compress."
          />
          <div className="grid grid-cols-1 gap-2 mt-4">
            {(
              [
                {
                  id: 'from_checkpoint' as const,
                  title: 'Whole chat from last checkpoint',
                  badge: 'Default',
                  desc: 'Compresses everything since the last checkpoint (or the start of the chat), regardless of message count.',
                },
                {
                  id: 'keep_recent' as const,
                  title: 'Keep recent messages',
                  desc: 'Compresses older messages but keeps the latest N messages verbatim after the checkpoint.',
                },
              ] as const
            ).map((opt) => {
              const active = mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdate({ mode: opt.id })}
                  className={`flex items-start gap-3 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    active
                      ? 'border-emerald-500/60 bg-emerald-500/10'
                      : 'border-th-border bg-th-surface/50 hover:border-th-border-strong hover:bg-th-hover'
                  }`}
                >
                  <span
                    className={`mt-0.5 w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                      active ? 'border-emerald-400' : 'border-th-border-strong'
                    }`}
                  >
                    {active && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
                  </span>
                  <div className="flex-1">
                    <p className="text-xs font-medium text-th-text">
                      {opt.title}
                      {'badge' in opt && opt.badge && (
                        <span className="text-[10px] text-emerald-400 font-normal ml-1.5">
                          {opt.badge}
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-th-muted mt-0.5 leading-relaxed">
                      {opt.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {mode === 'keep_recent' && (
            <div className="flex items-center justify-between mt-4 pt-4 border-t border-th-border gap-4">
              <div>
                <p className="text-xs text-th-text-2 font-medium">Messages to keep verbatim</p>
                <p className="text-[11px] text-th-faint mt-0.5">
                  Recent messages stay untouched after the checkpoint.
                </p>
              </div>
              <input
                type="number"
                min={0}
                max={50}
                value={
                  compression?.keepRecentMessages ??
                  defaultCompressionSettings.keepRecentMessages
                }
                onChange={(e) => {
                  const val = Math.max(
                    0,
                    Math.min(50, parseInt(e.target.value, 10) || 0)
                  );
                  onUpdate({ keepRecentMessages: val });
                }}
                className={`${numberInputClass} w-20`}
              />
            </div>
          )}
        </Card>
      </div>

      {/* ── Automation ──────────────────────────────────── */}
      <div className="flex flex-col gap-2.5">
        <SectionLabel>Automation</SectionLabel>
        <Card>
          <div className="flex items-center justify-between gap-4">
            <FieldLabel
              title="Auto-compress"
              hint="Automatically compress when the active context exceeds a token threshold."
            />
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(compression?.autoCompress)}
              onClick={() => onUpdate({ autoCompress: !compression?.autoCompress })}
              className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer shrink-0 ${
                compression?.autoCompress ? 'bg-emerald-500' : 'bg-th-elevated'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                  compression?.autoCompress ? 'translate-x-5' : ''
                }`}
              />
            </button>
          </div>

          {compression?.autoCompress && (
            <div className="flex items-center justify-between mt-4 pt-4 border-t border-th-border gap-4">
              <div>
                <p className="text-xs text-th-text-2 font-medium">Token threshold</p>
                <p className="text-[11px] text-th-faint mt-0.5">
                  Approximate active-context size that triggers compression.
                </p>
              </div>
              <input
                type="number"
                min={2000}
                max={200000}
                step={1000}
                value={
                  compression?.autoCompressThreshold ??
                  defaultCompressionSettings.autoCompressThreshold
                }
                onChange={(e) => {
                  const val = Math.max(
                    2000,
                    Math.min(200000, parseInt(e.target.value, 10) || 16000)
                  );
                  onUpdate({ autoCompressThreshold: val });
                }}
                className={`${numberInputClass} w-28`}
              />
            </div>
          )}
        </Card>
      </div>

      {/* ── Summary ─────────────────────────────────────── */}
      <div className="flex flex-col gap-2.5">
        <SectionLabel>Summary</SectionLabel>
        <Card>
          <FieldLabel
            title="Summary style"
            hint="Pick a standard compaction format, or write your own prompt below."
          />
          <div className="grid grid-cols-2 gap-2 mt-4">
            {(Object.keys(COMPRESSION_PRESETS) as Exclude<CompressionStyle, 'custom'>[]).map(
              (key) => {
                const preset = COMPRESSION_PRESETS[key];
                const active = style === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onUpdate({ style: key, prompt: preset.prompt })}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'border-emerald-500/60 bg-emerald-500/10'
                        : 'border-th-border bg-th-surface/50 hover:border-th-border-strong hover:bg-th-hover'
                    }`}
                  >
                    <p className="text-xs font-medium text-th-text">{preset.label}</p>
                    <p className="text-[10px] text-th-muted mt-1 leading-snug">
                      {preset.desc}
                    </p>
                  </button>
                );
              }
            )}
            <button
              type="button"
              onClick={() => onUpdate({ style: 'custom' })}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                style === 'custom'
                  ? 'border-emerald-500/60 bg-emerald-500/10'
                  : 'border-th-border bg-th-surface/50 hover:border-th-border-strong hover:bg-th-hover'
              }`}
            >
              <p className="text-xs font-medium text-th-text">Custom</p>
              <p className="text-[10px] text-th-muted mt-1 leading-snug">
                Edit the prompt directly for your own compaction format.
              </p>
            </button>
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between gap-3">
            <FieldLabel
              title="Compression prompt"
              hint="Instructions sent to the model when creating a checkpoint."
            />
            <button
              type="button"
              onClick={() =>
                onUpdate({
                  style: 'balanced',
                  prompt: defaultCompressionSettings.prompt,
                })
              }
              className="px-2.5 py-1 text-[11px] rounded-lg border border-th-border text-th-text-2 hover:text-th-text hover:bg-th-hover transition-colors cursor-pointer shrink-0"
            >
              Reset default
            </button>
          </div>
          <textarea
            rows={5}
            value={compression?.prompt ?? defaultCompressionSettings.prompt}
            onChange={(e) => onUpdate({ style: 'custom', prompt: e.target.value })}
            className="w-full mt-4 bg-th-surface border border-th-border rounded-lg px-3 py-2.5 text-xs text-th-text leading-relaxed resize-y hover:border-th-border-strong focus:outline-none focus:border-emerald-500/60 transition-colors font-mono"
          />
        </Card>
      </div>

      {/* ── Model ───────────────────────────────────────── */}
      <div className="flex flex-col gap-2.5">
        <SectionLabel>Model</SectionLabel>
        <Card>
          <FieldLabel
            title="Compression model"
            hint="Use a dedicated model for summarizing, or the active conversation's model."
          />
          <select
            value={
              compression?.endpointId && compression?.model
                ? `${compression.endpointId}::${compression.model}`
                : ''
            }
            onChange={(e) => {
              const val = e.target.value;
              if (!val) {
                onUpdate({ endpointId: undefined, model: undefined });
              } else {
                const sep = val.indexOf('::');
                onUpdate({
                  endpointId: val.slice(0, sep),
                  model: val.slice(sep + 2),
                });
              }
            }}
            className="w-full mt-4 bg-th-surface border border-th-border rounded-lg px-3 py-2 text-xs text-th-text hover:border-th-border-strong focus:outline-none focus:border-emerald-500/60 transition-colors cursor-pointer"
          >
            <option value="">Use active chat model (default)</option>
            {endpoints
              .filter((ep) => ep.baseUrl?.trim() && (ep.models?.length ?? 0) > 0)
              .map((ep) => (
                <optgroup key={ep.id} label={ep.name || 'Provider'}>
                  {ep.models.map((m) => (
                    <option key={`${ep.id}::${m.id}`} value={`${ep.id}::${m.id}`}>
                      {m.nickname || m.id}
                    </option>
                  ))}
                </optgroup>
              ))}
          </select>
        </Card>
      </div>

      {/* Info note */}
      <div className="flex items-start gap-3 p-4 bg-th-sidebar/60 rounded-2xl border border-th-border">
        <Shrink className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
        <p className="text-xs text-th-muted leading-relaxed">
          Compressing creates a checkpoint node in your conversation tree.
          Future replies only send the checkpoint summary plus recent messages
          to the model — the full history stays available in the chat and map.
        </p>
      </div>
    </div>
  );
};
