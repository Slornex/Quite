import React from 'react';
import { Sparkles } from 'lucide-react';

interface PersonalizationTabProps {
  personalizeChatTitles?: boolean;
  onPersonalizeChatTitlesChange?: (enabled: boolean) => void;
}

export const PersonalizationTab: React.FC<PersonalizationTabProps> = ({
  personalizeChatTitles = true,
  onPersonalizeChatTitlesChange,
}) => {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h3 className="text-sm font-semibold text-th-text mb-1">Personalization</h3>
        <p className="text-xs text-th-muted">
          Customize how Quite adapts to you.
        </p>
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
    </div>
  );
};
