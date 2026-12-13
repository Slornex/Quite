import React from 'react';
import { Shrink, Gauge, SlidersHorizontal, Sparkles, RotateCcw } from 'lucide-react';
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
  <div className={`bg-th-panel border border-th-border rounded-2xl p-4 ${className}`}>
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
    <div className="flex flex-col gap-1 max-w-3xl">
      <div className="flex items-center gap-3 rounded-2xl border border-th-border bg-gradient-to-r from-th-surface/80 to-th-panel p-4">
        <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
          <Shrink className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-th-text">Context compression</h3>
          <p className="text-[11px] text-th-muted mt-0.5">
            Choose what to keep and how summaries are created.
          </p>
        </div>
      </div>

      {/* Compression behavior */}
      <Card>
          <div className="flex items-center gap-2 mb-3">
            <SlidersHorizontal className="w-3.5 h-3.5 text-th-muted" />
            <SectionLabel>Compression behavior</SectionLabel>
          </div>
          <FieldLabel
            title="What gets compressed"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">
            {(
              [
                {
                  id: 'from_checkpoint' as const,
                  title: 'Whole chat from last checkpoint',
                  badge: 'Default',
                  desc: 'Compress everything since the last checkpoint.',
                },
                {
                  id: 'keep_recent' as const,
                  title: 'Keep recent messages',
                  desc: 'Keep the latest messages unchanged.',
                },
              ] as const
            ).map((opt) => {
              const active = mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdate({ mode: opt.id })}
                  aria-pressed={active}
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
            <div className="flex items-center justify-between mt-3 pt-3 border-t border-th-border gap-4">
              <div>
                <p className="text-xs text-th-text-2 font-medium">Messages to keep verbatim</p>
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

          <div className="mt-5 pt-4 border-t border-th-border">
            <div className="flex items-center gap-2 mb-3">
              <Gauge className="w-3.5 h-3.5 text-th-muted" />
              <SectionLabel>Automation</SectionLabel>
            </div>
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
            <div className="flex items-center justify-between mt-3 pt-3 border-t border-th-border gap-4">
              <div>
                <p className="text-xs text-th-text-2 font-medium">Token threshold</p>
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
          </div>
      </Card>

      {/* Summary output */}
      <div className="flex flex-col gap-2.5">
        <Card>
          <div className="flex items-center gap-2 mb-3">
            <Sparkles className="w-3.5 h-3.5 text-th-muted" />
            <SectionLabel>Summary output</SectionLabel>
          </div>
          <FieldLabel title="Summary style" />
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
            </button>
          </div>
          <div className="flex items-center justify-between gap-3 mt-5 pt-4 border-t border-th-border">
            <FieldLabel
              title="Compression prompt"
            />
            <button
              type="button"
              onClick={() =>
                onUpdate({
                  style: 'balanced',
                  prompt: defaultCompressionSettings.prompt,
                })
              }
              className="inline-flex items-center gap-1.5 px-2 py-1.5 text-[11px] text-th-muted hover:text-th-text transition-colors cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              Reset default
            </button>
          </div>
          <textarea
            rows={4}
            value={compression?.prompt ?? defaultCompressionSettings.prompt}
            onChange={(e) => onUpdate({ style: 'custom', prompt: e.target.value })}
            className="w-full mt-3 bg-th-surface border border-th-border rounded-xl px-3 py-2.5 text-xs text-th-text leading-relaxed resize-y hover:border-th-border-strong focus:outline-none focus:border-emerald-500/60 transition-colors font-mono"
          />
        </Card>
      </div>

      {/* Model selection */}
      <div className="flex flex-col gap-2.5">
        <Card>
          <div className="flex items-center gap-2 mb-3">
            <Shrink className="w-3.5 h-3.5 text-th-muted" />
            <SectionLabel>Model</SectionLabel>
          </div>
          <FieldLabel title="Compression model" />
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
            className="w-full mt-3 bg-th-surface border border-th-border rounded-xl px-3 py-2.5 text-xs text-th-text hover:border-th-border-strong focus:outline-none focus:border-emerald-500/60 transition-colors cursor-pointer"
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

    </div>
  );
};
