# Features Guide

## Branching Conversations

Unlike linear chat apps, Quite stores messages as a tree (`src/services/branches.ts`):

- **Forking:** You can branch from any assistant or user message to explore alternative prompts or follow-ups without losing the original thread.
- **Branch Diagram:** `src/components/BranchDiagram.tsx` renders an interactive map of all branches in the current conversation so you can jump between paths.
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

## Keyboard Shortcuts

Configured in **Settings → Shortcuts** (`src/services/shortcuts.ts`):

- All shortcuts are customizable via click-to-record keybindings.
- Includes a **Reset all** option to restore defaults.
