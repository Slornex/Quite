# Quite Documentation

**Quite AI** is a local-first chat app for Windows. It connects to OpenAI-compatible providers and lets you edit, regenerate, and branch replies while keeping conversation history and settings in local files.

## Key Capabilities

- **Branching Conversations:** Fork any message into a new branch and navigate your conversation tree visually with the interactive Branch Diagram.
- **Multi-Provider & Custom Endpoints:** Connect to any OpenAI-compatible API endpoint, configure multiple models with custom nicknames, and switch models mid-conversation.
- **System Roles:** Create, edit, and set default system prompts for new chats.
- **Local storage:** Conversations and settings are stored as JSON in Electron's user-data folder. API-key values are encrypted with OS-backed `safeStorage`; only keys are encrypted, not the full database.
- **Thinking controls:** Enable model reasoning at off, low, medium, or high effort where the selected provider supports it.
- **Appearance:** Seven theme families, dark and light variants, OLED Dark mode, high-contrast text, and bundled fonts.
- **Customizable Keyboard Shortcuts:** Rebind shortcuts for model selection, branching, and navigation.

## Documentation Index

- [Architecture Overview](./architecture.md) — Tech stack, project structure, IPC bridge, and state/data flow
- [Features Guide](./features.md) — Detailed breakdown of branching, providers, system roles, and shortcuts
- [Development & Building](./development.md) — Local setup, npm scripts, icon generation, and GitHub Actions releases
- [Security & Local Storage](./security.md) — local data boundaries, `safeStorage`, updater checks, and Electron IPC protections
