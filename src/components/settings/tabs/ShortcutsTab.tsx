import React from 'react';
import { Keyboard } from 'lucide-react';
import { ShortcutConfig } from '../../../types';
import { defaultShortcuts, displayCombo } from '../../../services/shortcuts';

export const SHORTCUT_FIELDS: { key: keyof ShortcutConfig; label: string; desc: string }[] = [
  { key: 'focusInput', label: 'Focus message box', desc: 'Jump into the message input (press again to leave).' },
  { key: 'modelSelector', label: 'Open model selector', desc: 'Show the model / provider picker.' },
  { key: 'toggleSidebar', label: 'Toggle sidebar', desc: 'Show or hide the sidebar.' },
  { key: 'openSettings', label: 'Open Settings', desc: 'Open or close the Settings modal.' },
  { key: 'newChat', label: 'New chat', desc: 'Start a new conversation.' },
  {
    key: 'toggleMap',
    label: 'Conversation map',
    desc: 'Show or hide the branch map for this chat.',
  },
  {
    key: 'focusMapSearch',
    label: 'Focus map search',
    desc: 'Jump to the search box inside the open conversation map.',
  },
  {
    key: 'compactMode',
    label: 'Compact mode',
    desc: 'Toggle the window to minimum width, full height, docked right.',
  },
  {
    key: 'alwaysOnTop',
    label: 'Keep on top',
    desc: 'Pin the window above all other windows.',
  },
  {
    key: 'compress',
    label: 'Compress conversation',
    desc: 'Compress the active chat into a checkpoint.',
  },
  {
    key: 'searchChats',
    label: 'Search chats',
    desc: 'Open the sidebar and jump to chat search.',
  },
  {
    key: 'copyLastReply',
    label: 'Copy last reply',
    desc: 'Copy the latest assistant message to the clipboard.',
  },
  {
    key: 'exportChat',
    label: 'Export chat',
    desc: 'Save the active conversation as a Markdown file.',
  },
  {
    key: 'nextChat',
    label: 'Next chat',
    desc: 'Switch to the next conversation in the sidebar.',
  },
  {
    key: 'prevChat',
    label: 'Previous chat',
    desc: 'Switch to the previous conversation in the sidebar.',
  },
];

interface ShortcutsTabProps {
  shortcuts?: ShortcutConfig;
  onRecord: (key: keyof ShortcutConfig) => void;
  onReset: () => void;
}

export const ShortcutsTab: React.FC<ShortcutsTabProps> = ({
  shortcuts,
  onRecord,
  onReset,
}) => {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between">
        <div>
          <h3 className="text-sm font-semibold text-th-text mb-1">Keyboard Shortcuts</h3>
          <p className="text-xs text-th-muted">
            Click a key badge to record a new combination.
          </p>
        </div>
        <button
          onClick={onReset}
          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-red-900/60 text-red-400 hover:bg-red-950/40 transition-colors"
        >
          Reset all
        </button>
      </div>

      {SHORTCUT_FIELDS.map((field) => (
        <div
          key={field.key}
          className="flex items-center justify-between bg-th-panel border border-th-border rounded-xl px-4 py-3"
        >
          <div>
            <p className="text-sm text-th-text font-medium">{field.label}</p>
            <p className="text-[11px] text-th-faint mt-0.5">{field.desc}</p>
          </div>
          <button
            onClick={() => onRecord(field.key)}
            className="px-3 py-2 rounded-lg text-xs font-mono border border-th-border text-th-text bg-th-surface hover:bg-th-hover hover:border-th-border-strong transition-colors min-w-[7rem] text-center"
          >
            {displayCombo(
              shortcuts?.[field.key] ?? defaultShortcuts[field.key]
            )}
          </button>
        </div>
      ))}

      <div className="p-3 bg-th-sidebar/60 rounded-xl border border-th-border flex items-start gap-3">
        <Keyboard className="w-5 h-5 text-emerald-400 mt-0.5 shrink-0" />
        <p className="text-xs text-th-muted leading-relaxed">
          Shortcuts are saved with your settings. The focus-message shortcut toggles the
          message box in and out; the model-selector shortcut opens the picker.
        </p>
      </div>
    </div>
  );
};
