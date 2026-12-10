# Features Guide

## Branching Conversations

Unlike linear chat apps, Quite stores messages as a tree (`src/services/branches.ts`):

- **Forking:** You can branch from any assistant or user message to explore alternative prompts or follow-ups without losing the original thread.
- **Branch Diagram:** `src/components/chat/BranchDiagram.tsx` renders an interactive map of all branches in the current conversation so you can jump between paths. Includes pan/zoom, a draggable minimap, full-map search with glowing matches (rebindable `/` shortcut), node dragging, and JSON/Markdown export.
- **Legacy Migration:** Older linear conversations are automatically upgraded to the branch-tree format on load (`migrateConversation`).

## Multi-Provider & Model Configuration

Configured in **Settings → Providers** (`src/components/SettingsModal.tsx`):

- **Provider Presets & Custom Endpoints:** Add any OpenAI-compatible base URL (e.g., OpenAI, OpenRouter, local Ollama/LM Studio, or custom gateways).
- **Model Management:** Add multiple model IDs per provider with optional display nicknames.
- **Quick Switcher:** Use `ModelSelector.tsx` (or the model selector shortcut) to switch active models on the fly.

## System Roles

Configured in **Settings → System Role**:

- Store multiple reusable system prompts.
- Mark any role as **Default** to automatically apply it to new conversations.

## Personalization

Configured in **Settings → Personalization**:

- **Chat names** — when on, the model generates a short title for new chats from the first message; when off, chats keep the snippet/`New chat` fallback. Persisted as `personalizeChatTitles` in `settings.json`.

## Window & Navigation

- **Resizable sidebar** — drag the edge handle to resize (200–480px, persisted); sliding it to the screen edge snap-closes the sidebar and restores the previous width on reopen.
- **Compact mode** — `Ctrl+L` (rebindable via Settings → Shortcuts) or the chat menu's "Compact mode" snaps the window to minimum width, full height, docked right; activating again restores the previous bounds.
- **Escape = back** — a shared escape stack (`src/services/escape.ts` + `useEscapeClose`) lets the topmost layer consume Escape first (menus, popovers, map, settings sub-states); with nothing open it returns to the previously viewed chat.

## Keyboard Shortcuts

Configured in **Settings → Shortcuts** (`src/services/shortcuts.ts`):

- All shortcuts are customizable via click-to-record keybindings.
- Includes a **Reset all** option to restore defaults.
