# Architecture Overview

## Tech Stack

- **Desktop Shell:** Electron (`electron/main.ts`, `electron/preload.ts`)
- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Build Tooling:** Vite, `vite-plugin-electron`, `electron-builder` (Windows NSIS installer + portable `.zip` and `.7z`)
- **Persistence:** JSON database encrypted at rest via Electron `safeStorage` (with `localStorage` fallback in browser preview)

## Project Structure

```text
Quite/
├── .github/workflows/
│   └── release.yml         # Manual GitHub Actions build & release workflow
├── build/                  # Windows installer assets (icon.ico, icon.png, installer.nsh)
├── docs/                   # Project documentation
├── electron/
│   ├── main.ts             # Main process: window lifecycle, IPC handlers, safeStorage encryption
│   └── preload.ts          # Context-isolated preload bridge exposing window.electronAPI
├── public/                 # Static assets (logo.svg, icon.ico, icon.png)
├── scripts/
│   └── generate-icons.js   # Zero-dependency ICO + PNG generator using sharp
├── src/
│   ├── components/
│   │   ├── BranchDiagram.tsx   # Interactive visual conversation tree
│   │   ├── ChatArea.tsx        # Message stream, input, and branch controls
│   │   ├── MarkdownContent.tsx # Markdown & code block rendering
│   │   ├── ModelSelector.tsx   # Quick model & provider switcher
│   │   ├── SettingsModal.tsx   # Settings tabs: providers, compression, appearance,
│   │   │                        # personalization, roles, shortcuts, about/updates
│   │   └── Sidebar.tsx         # Conversation list and navigation
│   ├── services/
│   │   ├── ai.ts               # Streaming OpenAI-compatible chat completions client
│   │   ├── branches.ts         # Branch tree creation, navigation, and migration
│   │   ├── crypto.ts           # SHA-256 hashing helpers for API key verification
│   │   ├── keyStore.ts         # In-memory session cache for provider API keys
│   │   ├── shortcuts.ts        # Default keyboard shortcuts and matching helpers
│   │   └── storage.ts          # Database load/save via Electron IPC or localStorage
│   ├── types/                  # Shared TypeScript interfaces (Conversation, AppSettings, etc.)
│   ├── App.tsx                 # Root application state and layout
│   └── main.tsx                # React entry point
├── package.json                # Dependencies, scripts, and electron-builder configuration
└── vite.config.ts              # Vite + Electron plugin configuration
```

## Process Communication (IPC)

The renderer process runs with `contextIsolation: true` and `nodeIntegration: false`. All privileged operations go through `electron/preload.ts`:

- `dbLoad` / `dbSave` — Reads and writes the `safeStorage`-encrypted JSON database in Electron's `userData` directory.
- Window controls & app lifecycle events handled in `electron/main.ts`.
