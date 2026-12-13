import React, { useCallback, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { ThinkingLevel } from '../../types';
import { useDismissable } from '../../hooks/useToasts';

interface ThinkingSelectorProps {
  value: ThinkingLevel;
  model?: string;
  onChange: (level: ThinkingLevel) => void;
  disabled?: boolean;
}

const LEVELS: Array<Exclude<ThinkingLevel, 'off'>> = ['low', 'medium', 'high'];

export const ThinkingSelector: React.FC<ThinkingSelectorProps> = ({ value, model = '', onChange, disabled }) => {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const rootRef = useDismissable(open, close);
  const enabled = value !== 'off';
  const inklingModel = /^(thinkingmachines\/)?inkling-2-mini$/i.test(model);

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={enabled ? `Thinking settings, ${value} effort` : 'Thinking settings, off'}
        title={enabled ? `Thinking: ${value}` : 'Thinking mode off'}
        onClick={() => setOpen((current) => !current)}
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed no-drag ${
          enabled
            ? 'text-th-text bg-th-elevated'
            : 'text-th-text-2 hover:text-th-text hover:bg-th-elevated'
        }`}
      >
        <span className="text-[10px] uppercase text-th-muted">{enabled ? value : 'off'}</span>
        <ChevronDown className="w-3 h-3 opacity-70" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Thinking mode settings"
          className="absolute bottom-full mb-2 left-0 w-52 rounded-xl border border-th-border bg-th-panel shadow-xl z-50 p-2 animate-in fade-in slide-in-from-bottom-2 duration-150"
        >
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            onClick={() => onChange(enabled ? 'off' : 'medium')}
            className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-left hover:bg-th-surface cursor-pointer"
          >
            <span className="text-xs font-medium text-th-text">Thinking mode</span>
            <span className={`relative w-9 h-[18px] rounded-full transition-colors ${enabled ? 'bg-emerald-500' : 'bg-th-elevated'}`}>
              <span className={`absolute top-[2px] left-[2px] h-[14px] w-[14px] rounded-full bg-white transition-transform ${enabled ? 'translate-x-[18px]' : ''}`} />
            </span>
          </button>
          <div className="mt-1 border-t border-th-border pt-2">
            <p className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-th-faint">Effort</p>
            <div className="grid grid-cols-3 gap-1">
              {LEVELS.map((level) => (
                <button
                  key={level}
                  type="button"
                  aria-pressed={value === level}
                  onClick={() => onChange(level)}
                  className={`rounded-md px-1.5 py-1.5 text-[11px] capitalize transition-colors cursor-pointer ${
                    value === level
                      ? 'bg-th-elevated text-th-text font-medium'
                      : 'text-th-text-2 hover:bg-th-surface hover:text-th-text'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
            <p className="px-2 pt-2 text-[10px] leading-relaxed text-th-faint">
              {inklingModel
                ? 'Off requests the lowest effort and keeps new reasoning out of chat. Inkling’s internal passes remain model-controlled.'
                : 'Sent as reasoning effort for compatible models.'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
