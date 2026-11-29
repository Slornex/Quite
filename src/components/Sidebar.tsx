import React, { useMemo, useState, useRef, useEffect } from 'react';
import { Conversation, AppSettings } from '../types';
import {
  SquarePen,
  MessageSquare,
  Trash2,
  Settings as SettingsIcon,
  PanelLeftClose,
  Search,
  X,
  MoreVertical,
  Pencil,
  AlertTriangle,
} from 'lucide-react';

interface SidebarProps {
  conversations: Conversation[];
  activeId: string | null;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onDeleteConversation: (id: string) => void;
  onRenameConversation: (id: string, newTitle: string) => void;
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
  onRenameConversation,
  onOpenSettings,
  isOpen,
  onToggleOpen,
  settings,
}) => {
  const [query, setQuery] = useState('');
  
  // Menu state: convId and coordinates (either button-anchored or mouse click for right-click)
  const [menuState, setMenuState] = useState<{
    convId: string;
    x: number;
    y: number;
  } | null>(null);

  // Rename inline editing
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const editInputRef = useRef<HTMLInputElement>(null);

  // Delete warning dialog state
  const [deleteWarningConv, setDeleteWarningConv] = useState<Conversation | null>(null);

  const menuRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside or escape
  useEffect(() => {
    if (!menuState) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuState(null);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuState(null);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuState]);

  // Focus rename input on start
  useEffect(() => {
    if (editingId) {
      requestAnimationFrame(() => {
        editInputRef.current?.focus();
        editInputRef.current?.select();
      });
    }
  }, [editingId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        (c.title || '').toLowerCase().includes(q) ||
        c.messages.some((m) => (m.content || '').toLowerCase().includes(q))
    );
  }, [conversations, query]);

  const handleStartRename = (conv: Conversation) => {
    setMenuState(null);
    setEditingId(conv.id);
    setEditingTitle(conv.title || '');
  };

  const handleSaveRename = () => {
    if (editingId && editingTitle.trim()) {
      onRenameConversation(editingId, editingTitle.trim());
    }
    setEditingId(null);
    setEditingTitle('');
  };

  const handleCancelRename = () => {
    setEditingId(null);
    setEditingTitle('');
  };

  const handlePromptDelete = (conv: Conversation) => {
    setMenuState(null);
    setDeleteWarningConv(conv);
  };

  const handleConfirmDelete = () => {
    if (deleteWarningConv) {
      onDeleteConversation(deleteWarningConv.id);
      setDeleteWarningConv(null);
    }
  };

  return (
    <>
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
                const isEditing = conv.id === editingId;
                const isMenuOpen = menuState?.convId === conv.id;

                return (
                  <div
                    key={conv.id}
                    onClick={() => {
                      if (!isEditing) onSelectConversation(conv.id);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setMenuState({
                        convId: conv.id,
                        x: Math.min(e.clientX, window.innerWidth - 170),
                        y: Math.min(e.clientY, window.innerHeight - 100),
                      });
                    }}
                    className={`group relative flex items-center justify-between px-3 py-2 rounded-xl text-xs cursor-pointer transition-all ${
                      isActive
                        ? 'bg-[#212121] text-white font-medium'
                        : 'text-zinc-400 hover:text-zinc-200 hover:bg-[#1c1c1c]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 overflow-hidden flex-1 min-w-0 pr-1">
                      <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-70" />
                      {isEditing ? (
                        <input
                          ref={editInputRef}
                          type="text"
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === 'Enter') handleSaveRename();
                            if (e.key === 'Escape') handleCancelRename();
                          }}
                          onBlur={handleSaveRename}
                          className="w-full bg-[#181818] border border-zinc-600 rounded px-1.5 py-0.5 text-xs text-white focus:outline-none focus:border-white"
                        />
                      ) : (
                        <span className="truncate max-w-[145px]">{conv.title || 'Untitled Chat'}</span>
                      )}
                    </div>

                    {!isEditing && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          const rect = e.currentTarget.getBoundingClientRect();
                          setMenuState({
                            convId: conv.id,
                            x: Math.min(rect.right + 4, window.innerWidth - 170),
                            y: Math.min(rect.top, window.innerHeight - 100),
                          });
                        }}
                        title="Chat options"
                        className={`p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-[#2c2c2c] transition-all duration-200 ease-in-out ${
                          isMenuOpen ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        <MoreVertical className="w-3.5 h-3.5" />
                      </button>
                    )}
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

      {/* Dropdown Menu (Context Menu & 3-Dot Menu) */}
      {menuState && (
        <div
          ref={menuRef}
          style={{ top: menuState.y, left: menuState.x }}
          className="fixed z-50 w-36 bg-[#1e1e1e] border border-[#2f2f2f] rounded-xl shadow-xl py-1 text-xs text-zinc-200 animate-in fade-in zoom-in-95 duration-100 select-none"
          onClick={(e) => e.stopPropagation()}
        >
          {(() => {
            const target = conversations.find((c) => c.id === menuState.convId);
            if (!target) return null;
            return (
              <>
                <button
                  onClick={() => handleStartRename(target)}
                  className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-[#2a2a2a] hover:text-white transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Rename</span>
                </button>
                <button
                  onClick={() => handlePromptDelete(target)}
                  className="w-full flex items-center gap-2 px-3 py-2 text-left text-red-400 hover:bg-red-500/10 hover:text-red-300 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5 text-red-400" />
                  <span>Delete</span>
                </button>
              </>
            );
          })()}
        </div>
      )}

      {/* Warning Popup for Delete Confirmation */}
      {deleteWarningConv && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setDeleteWarningConv(null)}
        >
          <div
            className="bg-[#1e1e1e] border border-[#2f2f2f] w-[360px] max-w-[90vw] rounded-2xl p-5 shadow-2xl text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 mb-2 text-amber-400">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <h3 className="text-sm font-semibold text-white">Delete Chat?</h3>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed mb-5">
              Are you sure you want to delete <span className="text-zinc-200 font-medium">"{deleteWarningConv.title || 'Untitled Chat'}"</span>? This action cannot be undone and all conversation branches will be lost.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteWarningConv(null)}
                className="px-3 py-1.5 text-xs rounded-lg text-zinc-300 hover:text-white hover:bg-[#333333] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-3 py-1.5 text-xs rounded-lg bg-red-600 text-white hover:bg-red-500 transition-colors font-medium shadow"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
