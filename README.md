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
  <img src="https://img.shields.io/github/license/Slornex/Quite" alt="license" />
  <img src="https://img.shields.io/badge/platform-Windows%20x64-0078D4" alt="Windows x64" />
</p>

---

**Quite** is an AI chat application for Windows, built around a simple idea: conversations should be flexible. You can work with different AI-compatible endpoints, customize the instructions used in a conversation, and explore alternate responses without losing the path you were already following.

This README documents how the app actually works — the architecture, the data model, the request pipeline, and the file that implements each piece.

## Contents

- [Highlights](#highlights)
- [Architecture](#architecture)
- [Data & storage](#data--storage)
- [Conversation branching](#conversation-branching)
- [AI request pipeline](#ai-request-pipeline)
- [Compression & checkpoints](#compression--checkpoints)
- [Theming](#theming)
- [Markdown rendering](#markdown-rendering)
- [Settings, roles & shortcuts](#settings-roles--shortcuts)
- [Auto-updates](#auto-updates)
- [Security model](#security-model)
- [Screenshots](#screenshots)
- [Development](#development)
- [Project structure](#project-structure)
- [Documentation](#documentation)
- [Known limitations](#known-limitations)
- [Contributing and support](#contributing-and-support)
- [License](#license)

## Highlights

- **Branching conversations** — messages form a tree via `parentId`; edit or regenerate any message to fork a new branch while the original is preserved (`src/services/branches.ts`).
- **Branch map** — an interactive SVG visualization of the whole conversation tree with pan/zoom, keyboard panning, node dragging, full-map search with glowing matches, a minimap, and JSON/Markdown export (`src/components/chat/BranchDiagram.tsx`).
- **Compression & checkpoints** — long conversations are summarized into checkpoint messages; subsequent requests only send new messages since the last checkpoint (`buildContextForAI` in `src/services/branches.ts`).
- **7 theme families with 14 color variants** — Obsidian, Graphite, Aurora, Paper, Breeze, Forest, and Snow each have dark and light palettes; OLED Dark and high-contrast text are also available (`src/services/themes.ts`).
- **Multiple AI endpoints** — OpenAI-compatible `/chat/completions` endpoints with per-endpoint model lists and API keys (`src/services/ai.ts`).
- **Streaming** — token-by-token responses through the Electron main process, with a `/__quite_proxy` Vite fallback for browser dev (`src/services/ai.ts`, `electron/ai.ts`, `vite.config.ts`).
- **Custom system roles, keyboard shortcuts, smooth text caret** — all user-configurable (`src/services/shortcuts.ts`, `src/components/common/TextCaret.tsx`).
- **Compact mode & universal Escape** — `Ctrl+L` (rebindable) snaps the window to a minimal right-docked strip and back; Escape walks back one layer at a time — popover, menu, map, settings — then to the previous chat (`src/services/escape.ts`).
- **Automatic in-app updates** — silent startup check via `electron-updater`, with a GitHub Releases fallback that downloads the installer with live progress (`electron/updater.ts`).

## Architecture

Quite is an Electron app with three layers:

```
┌─────────────────────────────────────────────────┐
│ Renderer (React 19 + Vite + Tailwind v4)        │
│   src/App.tsx + hooks/useChat.ts — app state & orchestration │
│   src/components/** — UI                         │
│   src/services/** — storage, AI, themes, etc.    │
├─────────────────────────────────────────────────┤
│ Preload (contextBridge)                          │
│   electron/preload.ts → window.electronAPI       │
├─────────────────────────────────────────────────┤
│ Main process (Node)                              │
│   electron/main.ts — window, IPC, theme sync     │
│   electron/db.ts — JSON persistence + safeStorage│
│   electron/ai.ts — HTTP proxy + SSE streaming    │
│   electron/updater.ts — auto-update pipeline     │
└─────────────────────────────────────────────────┘
```

The renderer runs with Node integration disabled, context isolation enabled, and the sandbox enabled. Privileged work goes through the narrow `window.electronAPI` bridge exposed by `electron/preload.ts`; the main process checks the trusted app frame before handling IPC.

### Why the proxy lives in the main process

The main process owns the Electron AI request proxy to handle CORS and enforce provider URL checks. The trusted app renderer receives settings, including decrypted API keys, through the settings bridge so it can construct requests; API calls then pass through `electron/ai.ts`:

- `ai:request` — one-shot POST proxy used for non-streaming calls.
- `ai:start` / `ai:chunk` / `ai:done` / `ai:error` / `ai:aborted` — a streaming pipeline keyed by request id, with an `AbortController` map so `ai:abort` can cancel in-flight requests.

The renderer picks a transport in `src/services/ai.ts`: `electronAPI.streamChat` when packaged, the Vite dev proxy at `/__quite_proxy` (defined by the `localAiProxy` plugin in `vite.config.ts`) when running `npm run dev`, or a direct `fetch` SSE fallback in plain-browser previews.

### Main process responsibilities

`electron/main.ts` handles:

- Window state persistence (size/position) across restarts.
- `app:set-theme` / `setTitleBarTheme` — syncs the native Windows titlebar with the active theme via `nativeTheme`.
- `app:save-file` — native save dialog + file write, used by export and update downloads.
- `app:open-external` — opens release pages and download URLs in the system browser.
- Single-instance lock and `window.open` interception so external links can't spawn Electron windows.

## Data & storage

The primary chat data lives in two files in Electron's `userData` directory, written atomically (tmp file + rename) by `electron/db.ts`. Window bounds are stored in `window-state.json`; the update recovery copy sits alongside the `userData` folder:

| File | Contents | Written by |
| --- | --- | --- |
| `quite_db.json` | `{ conversations }` — conversations and branches; older files may also contain legacy settings | `db-save` IPC |
| `settings.json` | Preferences, endpoints, models, and API keys | `settings-save` IPC |

### API key encryption

`electron/db.ts` encrypts endpoint `apiKey` values with Electron `safeStorage` and stores them with an `enc:` prefix. Existing plaintext keys are migrated when secure storage is available; if it is unavailable, they are removed from disk rather than written in plaintext. New API keys cannot be saved until secure storage is available. **Only API-key values are encrypted; conversations and other settings are local plaintext JSON.**

On app shutdown, Quite keeps a recovery copy of its persisted files beside the Electron `userData` folder. On startup it restores missing or invalid files before loading chats and settings. The installer’s explicit clean-install option also removes this recovery copy.

The renderer side is `src/services/storage.ts`:

- `loadDatabase()` / `saveConversations()` — conversation persistence; falls back to `localStorage` key `quite_offline_backup` when the Electron bridge is absent.
- `loadSettings()` / `saveSettings()` — settings persistence via `settingsLoad`/`settingsSave`, fallback `quite_settings`.
- `defaultSettings`, `COMPRESSION_PRESETS`, `defaultCompressionSettings` — the canonical defaults merged in by `normalizeSettings()`, which also backfills missing fields when loading older data.
- `cacheSessionKeys()` — keeps decrypted API keys in memory so requests never re-read the store per call.

## Conversation branching

The core data model is a **flat message array forming a tree**: every `ChatMessage` has an optional `parentId`, and `Conversation.activeLeafId` points at the currently active tip. All tree logic lives in `src/services/branches.ts`:

| Function | Purpose |
| --- | --- |
| `getActivePath(messages, activeLeafId)` | Walks `parentId` links from the leaf to the root, returning the active conversation in order. |
| `getPathTo(messages, id)` | Same walk to an arbitrary message — used for edit/regenerate context. |
| `getSiblings(messages, id)` | Children of a message's parent — powers the "‹ 1/3 ›" branch switcher. |
| `deepestLeaf(messages)` | Follows first/last children to find a leaf when `activeLeafId` is missing. |
| `migrateConversation()` | Repairs legacy/corrupt trees on load (dangling parents, cycles). |
| `layoutTree()` | Computes x/y positions for every node — feeds the branch map SVG. |
| `buildContextForAPI()` | See [Compression](#compression--checkpoints). |
| `estimateTokens()` | Rough token estimate for the context-usage meter. |

### How branching works in the UI

`src/App.tsx` owns all conversation state. Three actions create branches:

- **Regenerate** (`handleRegenerate`) — appends a new assistant sibling under the same parent; the old response stays reachable via the sibling switcher.
- **Edit & resend** — clones the user message as a new sibling and attaches a fresh assistant reply beneath it.
- **Fork to new chat** (`handleForkToNewChat`) — copies the path up to a message into a brand-new conversation.

`src/components/chat/BranchDiagram.tsx` renders `layoutTree()` output as a pannable/zoomable SVG: wheel zoom around the cursor, WASD/arrow-key panning via a rAF velocity loop, draggable node subtrees, click-to-select, and export of either the selected branch or all branches to JSON/Markdown (`src/services/export.ts`).

## AI request pipeline

`src/services/ai.ts` is the single entry point for model calls:

1. **Endpoint resolution** — `normalizeBaseUrl()` coerces user input into a valid base URL; `buildHeaders()` attaches `Authorization: Bearer <key>` (the literal `"none"` sentinel means "no key") plus OpenRouter referer headers when the host matches.
2. **API key lookup** — `resolveApiKey()` checks session-cached keys first, then the endpoint config.
3. **Transport** — `streamChat` via Electron → `/__quite_proxy` in dev → direct SSE `fetch`.
4. **High-level helpers** — `sendChatMessage()` streams a reply token-by-token; `generateChatTitle()` produces a short title after the first exchange; `compressConversationMessages()` asks the model to summarize history for checkpoints.

In the renderer, `App.tsx` orchestrates each send:

- `handleSendMessage` appends the user message plus an empty assistant placeholder, calls `sendChatMessage`, and streams chunks into the placeholder via `commitAssistantReply`.
- `handleRegenerate`/`handleEditResend` reuse `getPathTo()` so only the active branch's context is sent.
- `handleStop` invokes `ai:abort` through the preload bridge; partial content is committed rather than discarded.
- `handleCompressConversation` writes a checkpoint message and rewires `firstKept.parentId` so the compressed region is skipped on future requests.

## Compression & checkpoints

`buildContextForAPI(messages, activeLeafId, compression)` in `src/services/branches.ts` decides what the model actually sees:

- **`from_checkpoint`** — finds the last message with `isCheckpoint`, sends its `compressedSummary` plus everything after it.
- **`keep_recent`** — sends the last N messages regardless of checkpoints.
- **`off`** — sends the whole active path.

`CompressionSettings` (`src/types/index.ts`) controls `mode`, `style` (`balanced`/`concise`/`detailed`/`custom`), `customInstructions`, `autoCompress` threshold, and `keepRecentCount`. Presets live in `COMPRESSION_PRESETS` in `src/services/storage.ts`.

Checkpoint messages are marked with `isCheckpoint` + `isCompressionCheckpoint` + `compressedCount`/`compressedSummary`; manual checkpoints (bookmark button in the branch map) set only `isCheckpoint` and act as compression boundaries without summarizing.

## Theming

`src/services/themes.ts` is the single source of truth:

- `THEMES` — 7 families × dark/light variants (Obsidian, Graphite, Aurora, Paper, Breeze, Forest, Snow).
- `FONTS` — bundled variable fonts via `@fontsource-variable/*` imports in `src/index.css`.
- `applyTheme()` — writes CSS custom properties (`--th-*`) onto `:root`, sets `data-mode`/`data-font`/`data-contrast`/`data-smooth-caret` attributes, and calls `electronAPI.setTitleBarTheme` to sync the native titlebar.
- `themePreview()` — derives a mini palette used by the theme-picker cards in `AppearanceTab`.
- `resolveVariantMode()` — maps `auto` to the OS preference.

All UI colors are semantic tokens (`bg-th-panel`, `text-th-muted`, …) defined in the `@theme inline` block of `src/index.css`, so components never hardcode colors.

## Markdown rendering

There is **no markdown library** — `src/components/markdown/` implements a small custom renderer:

- `blocks.tsx` — block-level parsing (headings, lists, tables, fenced code, quotes, hr).
- `inline.tsx` — inline parsing (bold, italic, code spans, links).
- `highlight.tsx` — hand-rolled syntax highlighter emitting `--syn-*` token colors that adapt to light/dark themes.

This keeps the bundle small and guarantees output matches the theme system.

## Settings, roles & shortcuts

- **Settings** — `src/components/settings/SettingsModal.tsx` + `tabs/*`: endpoints/providers, compression, appearance, personalization (chat names), system roles, shortcuts, about/updates. Every change flows through `saveSettings()` → `settings-save` IPC.
- **System roles** — built-in read-only presets plus user clones (`src/types` + settings tabs); `App.tsx` injects the active role's prompt as the system message.
- **Shortcuts** — `src/services/shortcuts.ts` defines rebindable actions (`SHORTCUT_FIELDS`) and `matchShortcut()` parses `Ctrl+Shift+K`-style chords; `App.tsx` registers one global `keydown` handler that ignores typing contexts.
- **Caret** — `src/components/common/TextCaret.tsx` is a Neovide-style animated caret that mirrors the real caret position via a hidden mirror div; gated by `settings.smoothCursor` (`html[data-smooth-caret]` in `index.css`).

## Auto-updates

`electron/updater.ts` runs a dual-path pipeline:

1. **Packaged app** — `autoUpdater` (electron-updater) checks `latest.yml` on launch (silent, 3.5 s delay) and on demand. `autoDownload = false` so the user confirms; `autoInstallOnAppQuit = true`.
2. **Fallback** — if the electron-updater check fails, `checkGithubFallback()` queries GitHub Releases, compares versions, and streams the `.exe` with progress updates. Downloads are restricted to official GitHub release asset URLs and require a valid SHA-256 asset digest; a missing or mismatched digest deletes the download and opens the release page instead. A verified installer applies automatically on quit, matching `autoInstallOnAppQuit`.
3. **UI** — `src/components/update/UpdateModal.tsx` and `AboutTab` show checking, download, and install states (including an explicit "Install on Quit" option). Both install paths back up persisted data before installation.

Dev builds skip `autoUpdater` entirely and use the GitHub fallback directly.

## Security model

- **Sandboxed renderer** — Node integration disabled, context isolation enabled, and `sandbox: true`; packaged builds ship a Content-Security-Policy and deny all permission requests (notifications, media, devices).
- **`safeStorage` encryption** for API keys at rest (`enc:` prefix in `settings.json`); keys are not stored in plaintext when secure storage is unavailable.
- **No telemetry** — the app only talks to the AI endpoints you configure and (for updates) GitHub.
- **External links** are forced through `shell.openExternal`; `window.open` is denied in `electron/main.ts`.
- **Local-first** — conversations never leave the device except as prompt context sent to your chosen endpoint.

See [docs/security.md](docs/security.md) for the full write-up.

## Screenshots

| Chat format & inline branching | Conversation branch map |
| --- | --- |
| ![Quite chat format with syntax-highlighted code and inline branch switcher](docs/screenshots/chat-format.png) | ![Quite conversation branch map showing active and alternate branches](docs/screenshots/branch-map.png) |

## Development

### Requirements

- Windows x64 for the packaged app.
- Node.js 22 and npm are recommended for development (Electron 45 embeds Node 24).

### Run from source

```bash
git clone https://github.com/Slornex/Quite.git
cd Quite
npm ci
npm run dev
```

`npm run dev` starts Vite and Electron together; the `localAiProxy` plugin in `vite.config.ts` forwards `/__quite_proxy` requests so the dev renderer can reach AI endpoints without CORS issues.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite + Electron in development mode |
| `npm run build` | Type-check (`tsc`) and build renderer + Electron main/preload |
| `npm run preview` | Preview the production Vite build |
| `npm run pack:win` | Package an unpacked Windows build via `electron-builder` |
| `npm run dist:win` | Build Windows installers (`.exe` NSIS, `.zip`, `.7z`) |

### Release artifacts

electron-builder (`package.json` → `build`) produces NSIS installer, ZIP, and 7z targets for Windows x64, published to GitHub Releases under provider `slornex/Quite`.

## Project structure

```text
Quite/
├── electron/                    # Main process + preload
│   ├── main.ts                  # Window lifecycle, IPC, theme sync
│   ├── preload.ts               # contextBridge → window.electronAPI
│   ├── db.ts                    # quite_db.json / settings.json + safeStorage
│   ├── ai.ts                    # HTTP proxy + SSE streaming + abort
│   └── updater.ts               # electron-updater + GitHub fallback
├── src/
│   ├── main.tsx                 # React entry
│   ├── App.tsx                  # All app state & orchestration (~1.6k LOC)
│   ├── types/index.ts           # Conversation, Message, Settings types
│   ├── services/                # storage, ai, branches, themes,
│   │                            # releases, export, keyStore, shortcuts
│   ├── components/
│   │   ├── chat/                # ChatArea, BranchDiagram
│   │   ├── settings/            # SettingsModal + per-tab editors
│   │   ├── markdown/            # Custom md renderer (blocks/inline/highlight)
│   │   └── common/              # Modal, Toast, TextCaret, UpdateModal, …
│   └── index.css                # Tailwind v4 theme tokens + animations
├── docs/                        # Architecture, features, dev, security
├── web/                         # Marketing/download site
├── public/                      # Static assets and app icons
├── scripts/                     # Build and release helpers
└── build/                       # Installer icons and electron-builder resources
```

## Documentation

- [Documentation Index](docs/README.md)
- [Features](docs/features.md)
- [Architecture](docs/architecture.md)
- [Development Guide](docs/development.md)
- [Security](docs/security.md)

## Known limitations

- Prebuilt release installers currently target Windows (x64). On macOS and Linux, run Quite from source with `npm run dev`.
- API keys cannot be saved if OS `safeStorage` is unavailable. Conversation history and ordinary settings are stored as local plaintext JSON.
- Conversation history is not encrypted at rest.

## Contributing and support

- Report bugs or request features in [GitHub Issues](https://github.com/Slornex/Quite/issues).
- Submit improvements via [Pull Requests](https://github.com/Slornex/Quite/pulls).

## License

Quite is licensed under the [MIT License](LICENSE).
