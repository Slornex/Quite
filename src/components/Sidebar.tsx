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
import { ConfirmDialog } from './common/ConfirmDialog';
import { useEscapeClose } from '../hooks/useEscapeClose';

const MIN_SIDEBAR_WIDTH = 200;
const MAX_SIDEBAR_WIDTH = 480;
const DEFAULT_SIDEBAR_WIDTH = 333;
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
  /** Compact mode: render as a floating overlay drawer instead of pushing content. */
  overlay?: boolean;
  /** Increment to focus the search field (keyboard shortcut). */
  searchFocusNonce?: number;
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
  overlay = false,
  searchFocusNonce = 0,
  settings,
}) => {
  const [query, setQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  // Keyboard navigation highlight within the filtered conversation list.
  const [navId, setNavId] = useState<string | null>(null);
  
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
  // Width the sidebar had when the drag started — restored if the drag
  // snap-closes the sidebar, so reopening shows the previous size.
  const widthBeforeDragRef = useRef(sidebarWidth);

  // Persist continuously: reopen and app restart always restore the last
  // width the user actually dragged to.
  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, sidebarWidth.toString());
    } catch {
      // localStorage may fail in restricted contexts
    }
  }, [sidebarWidth]);

  const startResizing = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    isResizingRef.current = true;
    widthBeforeDragRef.current = sidebarWidth;
    setIsResizing(true);
  }, [sidebarWidth]);

  useEffect(() => {
    // Sliding the handle this close to the left edge collapses the sidebar
    // entirely instead of clamping at the minimum width.
    const SNAP_CLOSE_X = 120;

    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizingRef.current) return;
      if (e.clientX < SNAP_CLOSE_X) {
        isResizingRef.current = false;
        setIsResizing(false);
        // The drag clamped the width down to the minimum on the way here —
        // put the pre-drag width back so reopening restores it.
        setSidebarWidth(widthBeforeDragRef.current);
        onToggleOpen();
        return;
      }
      const newWidth = Math.min(Math.max(e.clientX, MIN_SIDEBAR_WIDTH), MAX_SIDEBAR_WIDTH);
      setSidebarWidth(newWidth);
    };

    const handleMouseUp = () => {
      if (isResizingRef.current) {
        isResizingRef.current = false;
        setIsResizing(false);
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [sidebarWidth, onToggleOpen]);

  // Menu state: convId and coordinates (either button-anchored or mouse click for right-click)
  // In overlay mode the drawer floats above the chat — cap its width so a
  // previously-resized wide sidebar can't cover nearly the whole window.
  const drawerWidth = overlay
    ? Math.min(sidebarWidth, Math.max(220, Math.floor(window.innerWidth * 0.78)))
    : sidebarWidth;

  const [menuState, setMenuState] = useState<{
    convId: string;
    x: number;
    y: number;
  } | null>(null);

  // Rename inline editing
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const editInputRef = useRef<HTMLInputElement>(null);
  // Escape cancels the rename, but the input's onBlur can still fire as it
  // unmounts — skip that save so a cancelled edit isn't committed.
  const skipBlurSaveRef = useRef(false);

  // Delete warning dialog state
  const [deleteWarningConv, setDeleteWarningConv] = useState<Conversation | null>(null);

  const menuRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside; Escape via the shared stack.
  useEscapeClose(!!menuState, () => setMenuState(null));
  useEffect(() => {
    if (!menuState) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuState(null);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [menuState]);

  // Focus the search field when the search shortcut fires. Deferred a frame
  // so the overlay drawer has finished opening in compact mode.
  useEffect(() => {
    if (searchFocusNonce === 0) return;
    const id = requestAnimationFrame(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    });
    return () => cancelAnimationFrame(id);
  }, [searchFocusNonce]);

  // Escape closes the overlay drawer (via the shared stack).
  useEscapeClose(overlay && isOpen, onToggleOpen);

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

  // Bucket conversations by recency so long histories stay scannable.
  const grouped = useMemo(() => {
    const day = 86400000;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayTs = today.getTime();
    const buckets: { label: string; items: Conversation[] }[] = [
      { label: 'Today', items: [] },
      { label: 'Yesterday', items: [] },
      { label: 'Previous 7 days', items: [] },
      { label: 'Older', items: [] },
    ];
    for (const c of filtered) {
      const ts = new Date(c.updatedAt || c.createdAt || Date.now())
        .setHours(0, 0, 0, 0);
      if (ts >= todayTs) buckets[0].items.push(c);
      else if (ts >= todayTs - day) buckets[1].items.push(c);
      else if (ts >= todayTs - 7 * day) buckets[2].items.push(c);
      else buckets[3].items.push(c);
    }
    return buckets.filter((b) => b.items.length > 0);
  }, [filtered]);

  // Arrow-key order must match what's on screen: grouped buckets reorder
  // `filtered`, so navigate the flattened visual order, not the raw list.
  const navIds = useMemo(
    () => grouped.flatMap((b) => b.items.map((c) => c.id)),
    [grouped]
  );

  // Arrow keys navigate the chat list while the sidebar is open — including
  // from the search field, so typing a query then arrowing walks the results.
  // Enter opens the highlighted chat. Other text fields (composer, rename)
  // keep their normal arrow behavior.
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter')
        return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const inField = !!target?.closest(
        'input, textarea, select, [contenteditable="true"]'
      );
      const isSidebarSearch = !!target?.closest('[data-sidebar-search]');
      if (inField && !isSidebarSearch) return;

      if (e.key === 'Enter') {
        if (navId) {
          e.preventDefault();
          onSelectConversation(navId);
        }
        return;
      }

      if (navIds.length === 0) return;
      e.preventDefault();
      setNavId((prev) => {
        let idx = prev ? navIds.indexOf(prev) : navIds.indexOf(activeId ?? '');
        if (idx === -1) idx = e.key === 'ArrowDown' ? -1 : navIds.length;
        idx =
          e.key === 'ArrowDown'
            ? Math.min(idx + 1, navIds.length - 1)
            : Math.max(idx - 1, 0);
        return navIds[idx];
      });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, navIds, activeId, navId, onSelectConversation]);

  // A new query invalidates the highlight; keep it across live conversation
  // updates so streaming doesn't reset an in-progress navigation.
  useEffect(() => setNavId(null), [query]);

  // Keep the highlighted row visible inside the scrollable list.
  useEffect(() => {
    if (!navId) return;
    const id = requestAnimationFrame(() => {
      document
        .querySelector(`[data-conv-id="${navId}"]`)
        ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
    return () => cancelAnimationFrame(id);
  }, [navId]);

  const handleStartRename = (conv: Conversation) => {
    setMenuState(null);
    skipBlurSaveRef.current = false;
    setEditingId(conv.id);
    setEditingTitle(conv.title || '');
  };

  const handleSaveRename = () => {
    if (skipBlurSaveRef.current) {
      skipBlurSaveRef.current = false;
    } else if (editingId && editingTitle.trim()) {
      onRenameConversation(editingId, editingTitle.trim());
    }
    setEditingId(null);
    setEditingTitle('');
  };

  const handleCancelRename = () => {
    skipBlurSaveRef.current = true;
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
      {/* Backdrop for overlay (compact) mode — click to dismiss the drawer. */}
      {overlay && isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 backdrop-blur-[2px] animate-in fade-in duration-200"
          onClick={onToggleOpen}
        />
      )}
      <aside
        data-sidebar
        style={{ width: isOpen ? `${drawerWidth}px` : '0px' }}
        className={`bg-th-sidebar overflow-visible select-none text-th-text-2 transition-[width,opacity,transform] ease-in-out ${
          isResizing ? 'duration-0 select-none' : 'duration-300'
        } ${
          overlay
            ? `fixed left-2 top-2 bottom-2 z-40 border border-th-border-subtle rounded-2xl shadow-2xl ${
                isOpen ? 'opacity-100' : 'opacity-0 border-transparent pointer-events-none'
              }`
            : `relative h-[calc(100vh-1rem)] my-2 ${
                isOpen
                  ? 'opacity-100 border-y border-r border-th-border-subtle rounded-r-2xl'
                  : 'opacity-0 border border-transparent pointer-events-none'
              }`
        }`}
      >
        <div
          style={{ width: `${drawerWidth}px` }}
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
                ref={searchInputRef}
                data-sidebar-search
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
                className="w-full bg-th-input border border-th-border rounded-lg pl-8 pr-7 py-2 text-xs text-th-text placeholder:text-th-faint focus:outline-none focus:border-th-border-strong transition-colors"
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
          <div className="flex-1 overflow-y-auto scrollbar-hidden px-2 space-y-0.5">
            {filtered.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-th-faint">
                {conversations.length === 0 ? 'Start a new chat' : 'No chats found'}
              </div>
            ) : (
              grouped.map((bucket) => (
                <div key={bucket.label} className="mb-1.5 last:mb-0">
                  <p className="px-3 pt-2 pb-1 text-[10px] font-medium uppercase tracking-wider text-th-faint select-none">
                    {bucket.label}
                  </p>
                  <div className="space-y-0.5">
                    {bucket.items.map((conv) => {
                const isActive = conv.id === activeId;
                const isEditing = conv.id === editingId;
                const isMenuOpen = menuState?.convId === conv.id;

                return (
                  <div
                    key={conv.id}
                    data-conv-id={conv.id}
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
                      conv.id === navId
                        ? 'bg-th-elevated text-th-text ring-1 ring-inset ring-th-accent/60'
                        : isActive
                          ? 'bg-th-surface text-th-text font-medium shadow-[inset_2px_0_0_0_var(--th-accent)]'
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
                    })}
                  </div>
                </div>
              ))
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

        {/* Resizer Handle (hidden in overlay mode — width is fixed there) */}
        {isOpen && !overlay && (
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
        <ConfirmDialog
          zIndex={70}
          title={
            <span className="flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" />
              Delete Chat?
            </span>
          }
          message={
            <>
              Are you sure you want to delete{' '}
              <span className="text-th-text font-medium">
                "{deleteWarningConv.title || 'Untitled Chat'}"
              </span>
              ? This action cannot be undone and all conversation branches will be
              lost.
            </>
          }
          confirmLabel="Delete"
          onCancel={() => setDeleteWarningConv(null)}
          onConfirm={handleConfirmDelete}
        />
      )}
    </>
  );
};
