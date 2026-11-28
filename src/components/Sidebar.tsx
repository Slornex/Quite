import React, { useMemo, useState } from 'react';
import { Conversation, AppSettings } from '../types';
import {
  SquarePen,
  MessageSquare,
  Trash2,
  Settings as SettingsIcon,
  PanelLeftClose,
  Search,
  X,
} from 'lucide-react';

interface SidebarProps {
  conversations: Conversation[];
  activeId: string | null;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onDeleteConversation: (id: string) => void;
  onOpenSettings: () => void;
  isOpen: boolean;
  onToggleOpen: () => void;
  settings: AppSettings;
}

export const Sidebar: React.FC<SidebarProps> = ({
  conversations,
  activeId,
  onSelectConversation,
  onNewChat,
  onDeleteConversation,
  onOpenSettings,
  isOpen,
  onToggleOpen,
  settings,
}) => {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        (c.title || '').toLowerCase().includes(q) ||
        c.messages.some((m) => (m.content || '').toLowerCase().includes(q))
    );
  }, [conversations, query]);

  return (
    <aside
      className={`h-[calc(100vh-1rem)] my-2 bg-[#171717] overflow-hidden select-none text-zinc-200 transition-all duration-300 ease-in-out ${
        isOpen
          ? 'w-64 opacity-100 border-y border-r border-[#262626] rounded-r-2xl'
          : 'w-0 opacity-0 border border-transparent pointer-events-none'
      }`}
    >
      <div
        className={`w-64 h-full flex flex-col justify-between transition-opacity duration-200 ${
          isOpen ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {/* Top Header / Action Area */}
        <div className="p-3 pb-2 drag-region">
          <div className="flex items-center justify-between mb-3 px-1">
            <div className="flex items-center gap-2">
              <img src="./logo.svg" alt="Quite" className="w-5 h-5 rounded-[5px]" />
              <span className="font-semibold text-sm tracking-wide text-white">Quite</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={onNewChat}
                title="New chat"
                className="p-1.5 text-zinc-400 hover:text-white hover:bg-[#252525] rounded-lg transition-colors no-drag"
              >
                <SquarePen className="w-4 h-4" />
              </button>
              <button
                onClick={onToggleOpen}
                title="Collapse sidebar"
                className="p-1.5 text-zinc-400 hover:text-white hover:bg-[#252525] rounded-lg transition-colors no-drag"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
          </div>
          </div>

          {/* Search */}
          <div className="relative no-drag">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  setQuery('');
                }
              }}
              placeholder="Search chats"
              className="w-full bg-[#1f1f1f] border border-[#2a2a2a] rounded-lg pl-8 pr-7 py-1.5 text-xs text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-zinc-600 transition-colors"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                title="Clear search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-zinc-500 hover:text-zinc-200 transition-colors cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Conversations List */}
        <div className="flex-1 overflow-y-auto px-2 space-y-0.5">
          {filtered.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-zinc-600">
              {conversations.length === 0 ? 'Start a new chat' : 'No chats found'}
            </div>
          ) : (
            filtered.map((conv) => {
              const isActive = conv.id === activeId;
              return (
                <div
                  key={conv.id}
                  onClick={() => onSelectConversation(conv.id)}
                  className={`group relative flex items-center justify-between px-3 py-2 rounded-xl text-xs cursor-pointer transition-all ${
                    isActive
                      ? 'bg-[#212121] text-white font-medium'
                      : 'text-zinc-400 hover:text-zinc-200 hover:bg-[#1c1c1c]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 overflow-hidden">
                    <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    <span className="truncate max-w-[150px]">{conv.title || 'Untitled Chat'}</span>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteConversation(conv.id);
                    }}
                    title="Delete chat"
                    className="opacity-0 group-hover:opacity-100 p-1 text-zinc-500 hover:text-red-400 rounded transition-all"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Bottom: Settings Button */}
        <div className="p-3 border-t border-[#242424]">
          <button
            onClick={onOpenSettings}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs text-zinc-300 hover:text-white hover:bg-[#222222] transition-colors"
          >
            <SettingsIcon className="w-4 h-4 text-zinc-400" />
            <span className="font-medium">Settings</span>
          </button>
        </div>
      </div>
    </aside>
  );
};
