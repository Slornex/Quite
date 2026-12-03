import React, { useMemo, useState, useRef, useEffect, useCallback } from 'react';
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

const MIN_SIDEBAR_WIDTH = 200;
const MAX_SIDEBAR_WIDTH = 480;
const DEFAULT_SIDEBAR_WIDTH = 256;
const SIDEBAR_WIDTH_STORAGE_KEY = 'quite_sidebar_width';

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
  
  // Resizable width state
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY);
      if (saved) {
        const parsed = parseInt(saved, 10);
        if (!isNaN(parsed) && parsed >= MIN_SIDEBAR_WIDTH && parsed <= MAX_SIDEBAR_WIDTH) {
          return parsed;
        }
      }
    } catch {
      // localStorage may fail in restricted contexts
    }
    return DEFAULT_SIDEBAR_WIDTH;
  });

  const [isResizing, setIsResizing] = useState(false);
  const isResizingRef = useRef(false);

  const startResizing = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    isResizingRef.current = true;
    setIsResizing(true);
  }, []);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizingRef.current) return;
      const newWidth = Math.min(Math.max(e.clientX, MIN_SIDEBAR_WIDTH), MAX_SIDEBAR_WIDTH);
      setSidebarWidth(newWidth);
    };

    const handleMouseUp = () => {
      if (isResizingRef.current) {
        isResizingRef.current = false;
        setIsResizing(false);
        try {
          localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, sidebarWidth.toString());
        } catch {
          // Ignore storage quota or access issues
        }
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [sidebarWidth]);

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
        style={{ width: isOpen ? `${sidebarWidth}px` : '0px' }}
        className={`relative h-[calc(100vh-1rem)] my-2 bg-th-sidebar overflow-visible select-none text-th-text-2 transition-[width,opacity] ease-in-out ${
          isResizing ? 'duration-0 select-none' : 'duration-300'
        } ${
          isOpen
            ? 'opacity-100 border-y border-r border-th-border-subtle rounded-r-2xl'
            : 'opacity-0 border border-transparent pointer-events-none'
        }`}
      >
        <div
          style={{ width: `${sidebarWidth}px` }}
          className={`h-full flex flex-col justify-between overflow-hidden transition-opacity duration-200 ${
            isOpen ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {/* Top Header / Action Area */}
          <div className="p-3 pb-2 drag-region">
            <div className="flex items-center justify-between mb-3 px-1">
              <div className="flex items-center gap-2">
                <img src="./logo.svg" alt="Quite" className="w-5 h-5 rounded-[5px]" />
                <span className="font-semibold text-sm tracking-wide text-th-text">Quite</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={onNewChat}
                  title="New chat"
                  className="p-1.5 text-th-muted hover:text-th-text hover:bg-th-surface rounded-lg transition-colors no-drag cursor-pointer"
                >
                  <SquarePen className="w-4 h-4" />
                </button>
                <button
                  onClick={onToggleOpen}
                  title="Collapse sidebar"
                  className="p-1.5 text-th-muted hover:text-th-text hover:bg-th-surface rounded-lg transition-colors no-drag cursor-pointer"
                >
                  <PanelLeftClose className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Search */}
            <div className="relative no-drag">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-th-faint pointer-events-none" />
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
                className="w-full bg-th-input border border-th-border rounded-lg pl-8 pr-7 py-1.5 text-xs text-th-text placeholder:text-th-faint focus:outline-none focus:border-th-border-strong transition-colors"
              />
              {query && (
                <button
                  onClick={() => setQuery('')}
                  title="Clear search"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-th-faint hover:text-th-text transition-colors cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Conversations List */}
          <div className="flex-1 overflow-y-auto px-2 space-y-0.5">
            {filtered.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-th-faint">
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
                        ? 'bg-th-surface text-th-text font-medium'
                        : 'text-th-muted hover:text-th-text-2 hover:bg-th-surface/60'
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
                          className="w-full bg-th-input border border-th-border-strong rounded px-1.5 py-0.5 text-xs text-th-text focus:outline-none focus:border-th-accent"
                        />
                      ) : (
                        <span className="truncate flex-1 min-w-0">{conv.title || 'Untitled Chat'}</span>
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
                        className={`p-1 rounded text-th-muted hover:text-th-text hover:bg-th-elevated transition-all duration-200 ease-in-out shrink-0 cursor-pointer ${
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
          <div className="p-3 border-t border-th-border-subtle">
            <button
              onClick={onOpenSettings}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs text-th-text-2 hover:text-th-text hover:bg-th-surface transition-colors cursor-pointer"
            >
              <SettingsIcon className="w-4 h-4 text-th-muted" />
              <span className="font-medium">Settings</span>
            </button>
          </div>
        </div>

        {/* Resizer Handle */}
        {isOpen && (
          <div
            onMouseDown={startResizing}
            title="Drag to resize sidebar"
            className="absolute top-0 right-0 -mr-1.5 w-3 h-full cursor-col-resize z-30 group flex items-center justify-center select-none"
          >
            <div
              className={`w-1 h-8 rounded-full transition-colors ${
                isResizing
                  ? 'bg-th-muted'
                  : 'bg-transparent group-hover:bg-th-border-strong'
              }`}
            />
          </div>
        )}
      </aside>

      {/* Dropdown Menu (Context Menu & 3-Dot Menu) */}
      {menuState && (
        <div
          ref={menuRef}
          style={{ top: menuState.y, left: menuState.x }}
          className="fixed z-50 w-36 bg-th-panel border border-th-border rounded-xl shadow-xl py-1 text-xs text-th-text-2 animate-in fade-in zoom-in-95 duration-100 select-none"
          onClick={(e) => e.stopPropagation()}
        >
          {(() => {
            const target = conversations.find((c) => c.id === menuState.convId);
            if (!target) return null;
            return (
              <>
                <button
                  onClick={() => handleStartRename(target)}
                  className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-th-surface hover:text-th-text transition-colors cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5 text-th-muted" />
                  <span>Rename</span>
                </button>
                <button
                  onClick={() => handlePromptDelete(target)}
                  className="w-full flex items-center gap-2 px-3 py-2 text-left text-red-500 hover:bg-red-500/10 hover:text-red-400 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 text-red-500" />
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
            className="bg-th-panel border border-th-border w-[360px] max-w-[90vw] rounded-2xl p-5 shadow-2xl text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 mb-2 text-amber-500">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <h3 className="text-sm font-semibold text-th-text">Delete Chat?</h3>
            </div>
            <p className="text-xs text-th-muted leading-relaxed mb-5">
              Are you sure you want to delete <span className="text-th-text font-medium">"{deleteWarningConv.title || 'Untitled Chat'}"</span>? This action cannot be undone and all conversation branches will be lost.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteWarningConv(null)}
                className="px-3 py-1.5 text-xs rounded-lg text-th-text-2 hover:text-th-text hover:bg-th-elevated transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-3 py-1.5 text-xs rounded-lg bg-red-600 text-white hover:bg-red-500 transition-colors font-medium shadow cursor-pointer"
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
