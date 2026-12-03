# Quite

<p align="center">
  <img src="public/icon.png" alt="Quite application icon" width="112" />
</p>

<h3 align="center">A calmer space for AI conversations.</h3>

<p align="center">
  A privacy-conscious AI chat desktop application with branching conversations, configurable AI endpoints, and local data storage.
</p>

<p align="center">
  <a href="https://github.com/Slornex/Quite/releases/latest">Download</a>
  ·
  <a href="docs/README.md">Documentation</a>
  ·
  <a href="https://github.com/Slornex/Quite/issues">Report an issue</a>
</p>

<p align="center">
  <img src="https://img.shields.io/github/v/release/Slornex/Quite?label=release" alt="Latest release" />
  <img src="https://img.shields.io/github/license/Slornex/Quite" alt="MIT license" /> MIT
  <img src="https://img.shields.io/badge/platform-Windows%20x64-0078D4" alt="Windows x64" />
</p>

---

**Quite** is an AI chat application for Windows, built around a simple idea: conversations should be flexible. You can work with different AI-compatible endpoints, customize the instructions used in a conversation, and explore alternate responses without losing the path you were already following.

Quite is in active development. The first public release is available, and some parts of the application are still being polished.

## Contents

- [Highlights](#highlights)
- [Conversation branching](#conversation-branching)
- [AI providers and models](#ai-providers-and-models)
- [Local data and security](#local-data-and-security)
- [Download and installation](#download-and-installation)
- [Getting started](#getting-started)
- [Development](#development)
- [Project structure](#project-structure)
- [Documentation](#documentation)
- [Known limitations](#known-limitations)
- [Contributing and support](#contributing-and-support)
- [License](#license)

## Highlights

- **Branching conversations** — edit or regenerate a message to explore another direction while keeping the previous branch.
- **Branch navigation** — move between sibling responses and choose which conversation path is active.
- **Branch tree visualization** — inspect how a conversation has branched instead of treating the chat as one flat timeline.
- **Conversation compression & checkpoints** — summarize long conversations into a checkpoint (Concise, Balanced, Detailed, or Custom presets) and incrementally compress only new messages after the last checkpoint.
- **10 built-in Appearance themes** — 8 dark and 2 light themes (`Obsidian`, `Midnight`, `Nordic`, `Emerald`, `Rose`, `Amber`, `Slate`, `Void`, `Paper`, `Daylight`) with live color tokens and native Windows titlebar synchronization.
- **Automatic in-app updates** — silent startup update check, release notes popup, live download progress bar, and one-click Restart & Install.
- **Multiple AI endpoints** — configure and switch between different OpenAI-compatible API endpoints.
- **Model selection** — configure the models exposed by each endpoint.
- **Custom system roles** — create reusable instructions and choose the behavior you want for a conversation.
- **Local conversation history** — conversations and application settings are persisted on your device.
- **Streaming responses** — compatible endpoints can stream generated response text into the chat.
- **Keyboard shortcuts** — use configurable shortcuts for common application actions.
- **Desktop-first interface** — a focused Electron application with smooth message animations and theme-aware Markdown/syntax highlighting.

## Conversation branching

Most chat interfaces present a conversation as a single sequence. Quite stores messages as a tree: a message can have multiple child messages, allowing alternate replies and follow-up paths to coexist.

For example, you can:

1. Ask a question and receive a response.
2. Edit your message or regenerate the response.
3. Explore the new direction without discarding the earlier response.
4. Switch between sibling responses and continue from the branch you prefer.
5. Open the branch visualization to understand the conversation structure.

This makes it easier to compare ideas, try different prompts, and explore alternatives while retaining the original context.

### Screenshots

| Chat format & inline branching | Conversation branch map |
| --- | --- |
| ![Quite chat format with syntax-highlighted code and inline branch switcher](docs/screenshots/chat-format.png) | ![Quite conversation branch map showing active and alternate branches](docs/screenshots/branch-map.png) |

## AI providers and models

Quite is designed to work with configurable **OpenAI-compatible chat-completions endpoints**. Add an endpoint in Settings, provide its base URL, configure its available model IDs, and enter an API key if that service requires one.

Examples of services or compatible servers you may be able to configure include:

- OpenAI
- OpenRouter
- DeepSeek
- Ollama (when exposed through a compatible API)
- vLLM
- Other services that implement the compatible chat-completions API

Compatibility depends on the endpoint's API behavior and configuration. Quite does not provide AI models or API access; you connect it to the provider or server you choose.

### Configure an endpoint

1. Open **Settings** from the application sidebar.
2. Go to the provider/endpoint settings.
3. Add an endpoint and enter its base URL.
4. Add an API key if the endpoint requires one.
5. Configure the model IDs offered by that endpoint.
6. Save the configuration and select the endpoint and model for your chat.

For local servers, use the URL and API configuration exposed by that server.

## Local data and security

Quite is a desktop application and stores its application data in the local Electron user-data directory. The Electron main process handles persistence through a restricted preload bridge; the renderer runs with Node integration disabled and context isolation enabled.

### API key protection

- On supported systems, Quite uses Electron's `safeStorage` API to protect configured endpoint API keys using the operating system's available encryption facility.
- API keys are decrypted by the main process when the application loads its saved settings.
- When using the browser-preview fallback instead of the Electron desktop app, API keys are kept in memory for the session and are omitted from the local-storage backup.

### Important storage detail

Conversation history and ordinary application settings are stored locally in the application's data file. In the current implementation, the `safeStorage` encryption is applied to endpoint API-key values; it should **not** be interpreted as full-database or conversation-history encryption.

When you use a hosted AI provider, the messages you send are transmitted to the endpoint you configured so that it can generate a response. Review that provider's privacy and data-handling policies before sending sensitive information.

For implementation details, see [Security & Local Storage](docs/security.md).

## Download and installation

**[Get the latest Quite release](https://github.com/Slornex/Quite/releases/latest)**

The current release workflow builds Windows x64 packages:

| Package | Description |
| --- | --- |
| Windows installer (`.exe`) | Guided installation using the NSIS installer. |
| Portable ZIP (`.zip`) | Compressed portable application package. |
| Portable 7z (`.7z`) | 7-Zip portable application package. |

1. Open the [latest release page](https://github.com/Slornex/Quite/releases/latest).
2. Download the installer or portable package from the release assets.
3. If you downloaded the installer, run it and follow the setup steps.
4. Launch Quite from the installed application shortcut or the extracted portable folder.

The installer allows you to choose an installation directory and creates Start Menu and desktop shortcuts.

> **Updates:** Quite v1.1.0 includes automatic in-app updates via GitHub Releases. The app checks for updates on launch (or manually in **Settings → About**), displays release notes with a live download progress bar, and lets you restart to install.

## Getting started

### Requirements

- Windows x64.
- For development: Node.js 22 and npm.

### Run from source

Clone the repository and install its dependencies:

```bash
git clone https://github.com/Slornex/Quite.git
cd Quite
npm ci
npm run dev
```

## Development

Common npm scripts from `package.json`:

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite and Electron in development mode |
| `npm run build` | Type-check and build the renderer and Electron main process |
| `npm run preview` | Preview the production Vite build |
| `npm run pack:win` | Package an unpacked Windows build via `electron-builder` |
| `npm run dist:win` | Build Windows installers (`.exe` NSIS, `.zip`, `.7z`) |

## Project structure

```text
Quite/
├── electron/       # Electron main process, preload, storage, and auto-updater
├── src/            # React + TypeScript UI components and state
├── docs/           # Architecture, features, development, and security docs
├── public/         # Static assets and app icons
├── scripts/        # Build and release helper scripts
└── build/          # Installer icons and electron-builder resources
```

## Documentation

- [Documentation Index](docs/README.md)
- [Features](docs/features.md)
- [Architecture](docs/architecture.md)
- [Development Guide](docs/development.md)
- [Security](docs/security.md)

## Known limitations

- Prebuilt release installers currently target Windows (x64). On macOS and Linux, run Quite from source with `npm run dev`.

## Contributing and support

- Report bugs or request features in [GitHub Issues](https://github.com/Slornex/Quite/issues).
- Submit improvements via [Pull Requests](https://github.com/Slornex/Quite/pulls).

## License

Quite is licensed under the [MIT License](LICENSE).
