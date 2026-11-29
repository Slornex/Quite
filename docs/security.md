# Security & Local Storage

## Local Database Encryption

Quite stores conversation history and application data locally using `sql.js` (SQLite).

- **Key Management:** Encryption keys are protected by the operating system's credential store via Electron's `safeStorage` API (`electron/main.ts`).
- **Storage Service:** `src/services/storage.ts` and `src/services/crypto.ts` handle encrypting and decrypting database payloads before persisting them to disk.
- **Context Isolation:** The Electron renderer runs with context isolation enabled, communicating with the main process strictly through the typed preload bridge (`electron/preload.ts`).

## API Keys

- Provider API keys configured in **Settings → Providers** are stored locally and never transmitted anywhere except to the configured provider endpoint.
