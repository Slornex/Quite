# Quite Documentation

**Quite** is a minimal, privacy-focused AI chat desktop application built with Electron, React, TypeScript, and Vite. It is designed around local-first storage, multi-provider flexibility, and non-linear branching conversations.

## Key Capabilities

- **Branching Conversations:** Fork any message into a new branch and navigate your conversation tree visually with the interactive Branch Diagram.
- **Multi-Provider & Custom Endpoints:** Connect to any OpenAI-compatible API endpoint, configure multiple models with custom nicknames, and switch models mid-conversation.
- **System Roles:** Create, edit, and set default system prompts for new chats.
- **OS-Encrypted Local Storage:** Conversations, settings, and API keys are stored locally in an encrypted JSON database protected by Electron `safeStorage`.
- **Customizable Keyboard Shortcuts:** Rebind shortcuts for model selection, branching, and navigation.

## Documentation Index

- [Architecture Overview](./architecture.md) — Tech stack, project structure, IPC bridge, and state/data flow
- [Features Guide](./features.md) — Detailed breakdown of branching, providers, system roles, and shortcuts
- [Development & Building](./development.md) — Local setup, npm scripts, icon generation, and GitHub Actions releases
- [Security & Local Storage](./security.md) — OS-level `safeStorage` encryption, key caching, and context isolation
