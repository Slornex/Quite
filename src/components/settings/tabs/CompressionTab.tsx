import React from 'react';
import { Minimize2 } from 'lucide-react';
import { CompressionSettings, CompressionStyle, EndpointConfig } from '../../../types';
import { defaultCompressionSettings, COMPRESSION_PRESETS } from '../../../services/storage';

interface CompressionTabProps {
  compression?: CompressionSettings;
  endpoints: EndpointConfig[];
  onUpdate: (patch: Partial<CompressionSettings>) => void;
}

export const CompressionTab: React.FC<CompressionTabProps> = ({
  compression,
  endpoints,
  onUpdate,
}) => {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h3 className="text-sm font-semibold text-th-text mb-1">Context Compression</h3>
        <p className="text-xs text-th-muted">
          Configure how older messages are summarized into a checkpoint when you click Compress in the app bar.
        </p>
      </div>

      {/* Compression scope */}
      <div className="flex flex-col gap-2.5 bg-th-panel border border-th-border rounded-xl px-4 py-3">
        <div>
          <p className="text-sm text-th-text font-medium">Compression scope</p>
          <p className="text-[11px] text-th-faint mt-0.5">
            Choose which messages are included when you click Compress.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {(
            [
              {
                mode: 'from_checkpoint' as const,
                title: 'Whole chat from last checkpoint',
                badge: '(Default)',
                desc: 'Compresses all messages from the last checkpoint (or start of chat) regardless of message count.',
              },
              {
                mode: 'keep_recent' as const,
                title: 'Keep recent messages',
                desc: 'Keep the latest N messages verbatim after the compression checkpoint.',
              },
            ] as const
          ).map((opt) => {
            const active = (compression?.mode ?? 'from_checkpoint') === opt.mode;
            return (
              <button
                key={opt.mode}
                type="button"
                onClick={() => onUpdate({ mode: opt.mode })}
                className={`flex items-start gap-3 p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-emerald-500/60 bg-emerald-500/10'
                    : 'border-th-border bg-th-panel hover:border-th-border'
                }`}
              >
                <span
                  className={`mt-0.5 w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                    active ? 'border-emerald-400' : 'border-th-border-strong'
                  }`}
                >
                  {active && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
                </span>
                <div className="flex-1">
                  <p className="text-xs font-medium text-th-text">
                    {opt.title}
                    {'badge' in opt && opt.badge && (
                      <span className="text-[10px] text-emerald-400 font-normal ml-1">{opt.badge}</span>
                    )}
                  </p>
                  <p className="text-[11px] text-th-muted mt-0.5">{opt.desc}</p>
                </div>
              </button>
            );
          })}
        </div>

        {compression?.mode === 'keep_recent' && (
          <div className="flex items-center justify-between pt-2 border-t border-th-border gap-4">
            <p className="text-xs text-th-text-2">Messages to keep verbatim</p>
            <input
              type="number"
              min={0}
              max={50}
              value={compression?.keepRecentMessages ?? defaultCompressionSettings.keepRecentMessages}
              onChange={(e) => {
                const val = Math.max(0, Math.min(50, parseInt(e.target.value, 10) || 0));
                onUpdate({ keepRecentMessages: val });
              }}
              className="w-20 bg-th-surface border border-th-border rounded-lg px-3 py-1.5 text-sm text-th-text text-center font-mono focus:outline-none focus:border-emerald-500/60"
            />
          </div>
        )}
      </div>

      {/* Auto-compress */}
      <div className="flex flex-col gap-2.5 bg-th-panel border border-th-border rounded-xl px-4 py-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm text-th-text font-medium">Auto-compress</p>
            <p className="text-[11px] text-th-faint mt-0.5">
              Automatically compress when active context exceeds a token threshold.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(compression?.autoCompress)}
            onClick={() =>
              onUpdate({ autoCompress: !compression?.autoCompress })
            }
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
          <div className="flex items-center justify-between pt-2 border-t border-th-border gap-4">
            <p className="text-xs text-th-text-2">Token threshold (approx.)</p>
            <input
              type="number"
              min={2000}
              max={200000}
              step={1000}
              value={compression?.autoCompressThreshold ?? defaultCompressionSettings.autoCompressThreshold}
              onChange={(e) => {
                const val = Math.max(2000, Math.min(200000, parseInt(e.target.value, 10) || 16000));
                onUpdate({ autoCompressThreshold: val });
              }}
              className="w-28 bg-th-surface border border-th-border rounded-lg px-3 py-1.5 text-sm text-th-text text-center font-mono focus:outline-none focus:border-emerald-500/60"
            />
          </div>
        )}
      </div>

      {/* Summary style */}
      <div className="flex flex-col gap-2 bg-th-panel border border-th-border rounded-xl px-4 py-3">
        <div>
          <p className="text-sm text-th-text font-medium">Summary style</p>
          <p className="text-[11px] text-th-faint mt-0.5">
            Pick a standard compaction format or write your own custom prompt below.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(COMPRESSION_PRESETS) as Exclude<CompressionStyle, 'custom'>[]).map((key) => {
            const preset = COMPRESSION_PRESETS[key];
            const active = (compression?.style ?? 'balanced') === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onUpdate({ style: key, prompt: preset.prompt })}
                className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-emerald-500/60 bg-emerald-500/10'
                    : 'border-th-border bg-th-panel hover:border-th-border'
                }`}
              >
                <p className="text-xs font-medium text-th-text">{preset.label}</p>
                <p className="text-[10px] text-th-muted mt-0.5 leading-snug">{preset.desc}</p>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onUpdate({ style: 'custom' })}
            className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
              compression?.style === 'custom'
                ? 'border-emerald-500/60 bg-emerald-500/10'
                : 'border-th-border bg-th-panel hover:border-th-border'
            }`}
          >
            <p className="text-xs font-medium text-th-text">Custom</p>
            <p className="text-[10px] text-th-muted mt-0.5 leading-snug">
              Edit the prompt directly for your own compaction format.
            </p>
          </button>
        </div>
      </div>

      {/* Compression model */}
      <div className="flex flex-col gap-2 bg-th-panel border border-th-border rounded-xl px-4 py-3">
        <div>
          <p className="text-sm text-th-text font-medium">Compression model</p>
          <p className="text-[11px] text-th-faint mt-0.5">
            Choose a dedicated model for summarizing, or use the active conversation&apos;s model.
          </p>
        </div>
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
          className="w-full bg-th-surface border border-th-border rounded-lg px-3 py-2 text-xs text-th-text focus:outline-none focus:border-emerald-500/60"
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
      </div>

      {/* Compression prompt */}
      <div className="flex flex-col gap-2 bg-th-panel border border-th-border rounded-xl px-4 py-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-th-text font-medium">Compression prompt</p>
            <p className="text-[11px] text-th-faint mt-0.5">
              Instructions sent to the model when creating a compression checkpoint.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdate({
                style: 'balanced',
                prompt: defaultCompressionSettings.prompt,
              })
            }
            className="px-2.5 py-1 text-[11px] rounded-lg border border-th-border text-th-text-2 hover:text-th-text hover:bg-th-surface transition-colors cursor-pointer"
          >
            Reset default
          </button>
        </div>
        <textarea
          rows={4}
          value={compression?.prompt ?? defaultCompressionSettings.prompt}
          onChange={(e) =>
            onUpdate({ style: 'custom', prompt: e.target.value })
          }
          className="w-full bg-th-surface border border-th-border rounded-lg px-3 py-2 text-xs text-th-text leading-relaxed resize-y focus:outline-none focus:border-emerald-500/60"
        />
      </div>

      <div className="p-3 bg-th-sidebar/60 rounded-xl border border-th-border flex items-start gap-3">
        <Minimize2 className="w-5 h-5 text-amber-400 mt-0.5 shrink-0" />
        <p className="text-xs text-th-muted leading-relaxed">
          Compressing creates a checkpoint node in your conversation tree. Full history remains accessible in the chat and map, while future replies only send the checkpoint summary and recent messages to the model.
        </p>
      </div>
    </div>
  );
};
