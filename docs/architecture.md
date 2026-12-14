# Architecture Overview

## Tech Stack

- **Desktop Shell:** Electron (`electron/main.ts`, `electron/preload.ts`)
- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Build Tooling:** Vite, `vite-plugin-electron`, `electron-builder` (Windows NSIS installer + portable `.zip` and `.7z`)
- **Persistence:** Local JSON files; API-key values use Electron `safeStorage` encryption. Browser preview uses `localStorage`.

## Project Structure

```text
Quite/
├── .github/workflows/
│   └── release.yml         # Manual GitHub Actions build & release workflow
├── build/                  # Windows installer assets (icon.ico, icon.png, installer.nsh)
├── docs/                   # Project documentation
├── electron/
│   ├── main.ts             # Main process: window lifecycle, IPC handlers
│   ├── security.ts         # Trusted app URL and main-frame IPC checks
│   ├── db.ts               # quite_db.json / settings.json persistence + safeStorage
│   ├── ai.ts               # HTTP proxy + SSE streaming for AI endpoints
│   ├── updater.ts          # electron-updater + GitHub Releases fallback
│   ├── userDataRecovery.ts # Backup and restore around updates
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

The renderer process runs with `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true`. All privileged operations go through `electron/preload.ts`:

- `dbLoad` / `dbSave` — Reads and writes conversation JSON in Electron's `userData` directory; only API-key values are encrypted.
- Window controls & app lifecycle events handled in `electron/main.ts`.

The production window only permits navigation to the packaged `dist/index.html`. Privileged IPC handlers reject requests that do not originate from the app's top-level frame.
