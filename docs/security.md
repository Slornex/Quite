# Security & Local Storage

## Local Database & API Key Encryption

Quite stores conversation history, settings, and provider configurations locally as JSON (`quite_db.json` in Electron's `userData` directory).

- **API Key Encryption (Electron):** In the desktop app, `electron/db.ts` encrypts configured endpoint API keys (`db.settings.endpoints[].apiKey`) using Electron's `safeStorage` API (`safeStorage.encryptString` / `safeStorage.decryptString`) backed by the operating system's credential store (prefixed with `enc:`) before writing to disk.
- **Plaintext Scope:** Conversation history and ordinary application settings are stored as plaintext JSON in `quite_db.json`. `safeStorage` encryption applies **only** to endpoint API-key values, not the entire database.
- **Browser Preview Fallback:** When running in a browser preview without Electron, `src/services/storage.ts` falls back to `localStorage`.

## Electron Process & Navigation Security

- **Context Isolation:** The Electron renderer runs with `nodeIntegration: false` and `contextIsolation: true`, communicating with the main process strictly through the typed preload bridge (`electron/preload.ts` → `preload.cjs`).
- **External Links:** `electron/main.ts` blocks new Electron windows (`setWindowOpenHandler`) and external in-app navigation (`will-navigate`), routing only `http:` and `https:` URLs to the user's default browser via `shell.openExternal` (also exposed via the `app:open-external` IPC handler).

## API Keys

- Provider API keys configured in **Settings → Providers** are cached in memory for the active session (`src/services/keyStore.ts`) and persisted with `safeStorage` encryption in `quite_db.json`.
- Keys are never transmitted anywhere except directly to the configured provider endpoint.

## AI Request Proxy

- Chat requests are proxied through the main process (`electron/ai.ts`) to bypass CORS on OpenAI-compatible servers. The proxy only forwards to origins (and path prefixes) matching a configured provider endpoint, and re-validates every redirect hop against that allowlist.
- **Residual risk:** the allowlist is derived from user settings, which the renderer can write via `settingsSave`. A fully compromised renderer could register a new endpoint origin before proxying to it — the same renderer can already read decrypted keys via `settings-load`, so this does not grant it new secrets, only new network reach.
