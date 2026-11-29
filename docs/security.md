# Security & Local Storage

## Local Database Encryption

Quite stores conversation history, settings, and provider configurations locally as JSON.

- **OS-Level Encryption (Electron):** In the desktop app, `electron/main.ts` encrypts the persisted JSON database using Electron's `safeStorage` API (`safeStorage.encryptString` / `safeStorage.decryptString`) backed by the operating system's credential store before writing to disk.
- **Browser Preview Fallback:** When running in a browser preview without Electron, `src/services/storage.ts` falls back to `localStorage`.
- **Context Isolation:** The Electron renderer runs with context isolation enabled, communicating with the main process strictly through the typed preload bridge (`electron/preload.ts`).

## API Keys

- Provider API keys configured in **Settings → Providers** are cached in memory for the active session (`src/services/keyStore.ts`) and persisted inside the `safeStorage`-encrypted local database.
- Keys are never transmitted anywhere except directly to the configured provider endpoint.
- `src/services/crypto.ts` provides SHA-256 hashing helpers (`hashApiKey`, `verifyApiKeyHash`) for key verification without comparing plaintext.
