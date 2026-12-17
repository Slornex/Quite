import React, { useMemo, useState } from 'react';
import { Keyboard, Search, X } from 'lucide-react';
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
  const [search, setSearch] = useState('');
  const filteredFields = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return SHORTCUT_FIELDS;
    return SHORTCUT_FIELDS.filter((field) =>
      `${field.label} ${field.desc} ${field.key} ${displayCombo(shortcuts?.[field.key] ?? defaultShortcuts[field.key])}`
        .toLowerCase()
        .includes(query)
    );
  }, [search, shortcuts]);

  return (
    <div className="flex flex-col gap-4 h-full min-h-0">
      <div className="flex items-start justify-between shrink-0">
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

      <label className="relative block shrink-0">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-th-faint pointer-events-none" />
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search shortcuts…"
          aria-label="Search keyboard shortcuts"
          className="w-full pl-9 pr-9 py-2.5 text-sm rounded-xl bg-th-panel border border-th-border text-th-text placeholder:text-th-faint focus:outline-none focus:border-th-accent/60"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            aria-label="Clear shortcut search"
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-th-muted hover:text-th-text"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </label>

      <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1">
        {filteredFields.length ? filteredFields.map((field) => (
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
        )) : (
          <p className="py-6 text-center text-sm text-th-muted">No shortcuts match “{search}”.</p>
        )}
      </div>

      <div className="p-3 bg-th-sidebar/60 rounded-xl border border-th-border flex items-start gap-3 shrink-0">
        <Keyboard className="w-5 h-5 text-emerald-400 mt-0.5 shrink-0" />
        <p className="text-xs text-th-muted leading-relaxed">
          Shortcuts are saved with your settings. The focus-message shortcut toggles the
          message box in and out; the model-selector shortcut opens the picker.
        </p>
      </div>
    </div>
  );
};
