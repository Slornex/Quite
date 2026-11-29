# Architecture Overview

## Tech Stack

- **Desktop Shell:** Electron (`electron/main.ts`, `electron/preload.ts`)
- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Build Tooling:** Vite, `vite-plugin-electron`, `electron-builder` (NSIS for Windows)
- **Local Database:** `sql.js` (SQLite in WebAssembly) persisted via Electron IPC

## Project Structure

```text
Quite/
├── build/                  # Windows installer assets (icon.ico, icon.png, installer.nsh)
├── docs/                   # Project documentation
├── electron/
│   ├── main.ts             # Electron main process, window lifecycle, IPC, safeStorage
│   └── preload.ts          # Context-isolated preload bridge
├── public/                 # Static public assets (logo.svg, icons)
├── scripts/
│   └── generate-icons.js   # Icon generation helper
├── src/
│   ├── components/         # UI components (ChatArea, Sidebar, BranchDiagram, SettingsModal, etc.)
│   ├── services/           # Core logic (ai.ts, branches.ts, storage.ts, crypto.ts, keyStore.ts, shortcuts.ts)
│   ├── types/              # TypeScript interfaces and types
│   ├── App.tsx             # Root application component
│   └── main.tsx            # React entry point
├── .github/workflows/      # GitHub Actions (manual release workflow)
├── package.json            # Dependencies, scripts, and electron-builder config
└── vite.config.ts          # Vite + Electron plugin configuration
```

## Key Features

- **Branching Conversations:** Fork and visualize conversation trees (`BranchDiagram.tsx`, `branches.ts`).
- **Multi-Provider Support:** Configure custom OpenAI-compatible providers, endpoints, models, and system roles (`SettingsModal.tsx`).
- **Keyboard Shortcuts:** Customizable shortcuts for navigation, model selection, and chat actions (`shortcuts.ts`).
