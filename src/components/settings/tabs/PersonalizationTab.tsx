import React from 'react';
import { AlignLeft, AlignRight, Brain, Sparkles } from 'lucide-react';
import { ScrollbarPosition } from '../../../types';

interface PersonalizationTabProps {
  personalizeChatTitles?: boolean;
  onPersonalizeChatTitlesChange?: (enabled: boolean) => void;
  collapseThinking?: boolean;
  onCollapseThinkingChange?: (enabled: boolean) => void;
  scrollbarPosition?: ScrollbarPosition;
  onScrollbarPositionChange?: (position: ScrollbarPosition) => void;
}

export const PersonalizationTab: React.FC<PersonalizationTabProps> = ({
  personalizeChatTitles = true,
  onPersonalizeChatTitlesChange,
  collapseThinking = true,
  onCollapseThinkingChange,
  scrollbarPosition = 'right',
  onScrollbarPositionChange,
}) => {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h3 className="text-sm font-semibold text-th-text mb-1">Personalization</h3>
        <p className="text-xs text-th-muted">
          Customize how Quite adapts to you.
        </p>
      </div>

      <div className="flex items-center justify-between bg-th-panel border border-th-border rounded-xl px-4 py-3">
        <div className="flex items-center gap-3">
          <Brain className="w-4 h-4 text-th-muted shrink-0" />
          <div>
            <p className="text-sm text-th-text font-medium">Collapse after thinking</p>
            <p className="text-[11px] text-th-faint mt-0.5">
              Keep tagged reasoning tucked away in assistant replies.
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={collapseThinking}
          aria-label="Collapse after thinking"
          onClick={() => onCollapseThinkingChange?.(!collapseThinking)}
          className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer shrink-0 ${
            collapseThinking ? 'bg-emerald-500' : 'bg-th-elevated'
          }`}
        >
          <span
            className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
              collapseThinking ? 'translate-x-5' : ''
            }`}
          />
        </button>
      </div>

      {/* Chat names */}
      <div className="flex items-center justify-between bg-th-panel border border-th-border rounded-xl px-4 py-3">
        <div className="flex items-center gap-3">
          <Sparkles className="w-4 h-4 text-th-muted shrink-0" />
          <div>
            <p className="text-sm text-th-text font-medium">Chat names</p>
            <p className="text-[11px] text-th-faint mt-0.5">
              Let the model name new chats from the first message.
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={personalizeChatTitles}
          onClick={() => onPersonalizeChatTitlesChange?.(!personalizeChatTitles)}
          className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer shrink-0 ${
            personalizeChatTitles ? 'bg-emerald-500' : 'bg-th-elevated'
          }`}
        >
          <span
            className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
              personalizeChatTitles ? 'translate-x-5' : ''
            }`}
          />
        </button>
      </div>

      {/* Scrollbar position */}
      <div className="flex flex-col gap-2">
        <label className="text-[10px] text-th-faint font-medium uppercase tracking-wider">
          Chat scrollbar position
        </label>
        <div className="flex gap-1.5 p-1 bg-th-panel border border-th-border rounded-xl w-fit">
          {[
            { id: 'right' as const, label: 'Right', icon: <AlignRight className="w-3.5 h-3.5" /> },
            { id: 'left' as const, label: 'Left', icon: <AlignLeft className="w-3.5 h-3.5" /> },
          ].map((opt) => {
            const active = scrollbarPosition === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onScrollbarPositionChange?.(opt.id)}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-th-surface text-th-text shadow-sm border border-th-border-strong'
                    : 'text-th-muted hover:text-th-text hover:bg-th-hover hover:border-th-border border border-transparent'
                }`}
              >
                {opt.icon}
                {opt.label}
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-th-faint">
          Position of the custom chat scrollbar that shows message previews on hover.
        </p>
      </div>
    </div>
  );
};
