# Security & Local Data

## What stays on this device

Quite stores conversation history in `quite_db.json` and preferences and provider configuration in `settings.json`, inside Electron's `userData` folder. Conversation content and ordinary settings are local plaintext JSON; the database as a whole is not encrypted. API keys are encrypted individually with Electron `safeStorage` and marked with an `enc:` prefix.

If OS secure storage is unavailable, Quite does not persist API keys as plaintext. New keys remain available only in the current app session, and legacy plaintext keys are migrated to encrypted values or removed from disk. A user may need to enter a key again if secure storage was unavailable when it was loaded.

Quite keeps an update recovery copy of its durable files beside the `userData` folder. On startup it restores missing or invalid data before the renderer loads it. The installer’s explicit clean-install option also removes that recovery copy.

## Where requests go

- Chat prompts and conversation context are sent to the provider endpoint selected for that request. The provider handles those requests under its own policies.
- Update checks use GitHub Releases. The fallback installer path checks the release asset's GitHub API SHA-256 digest before allowing the installer to run; a missing or mismatched digest prevents automatic installation. Installer downloads are restricted to official GitHub release asset URLs, and a verified installer launches silently on quit.
- Quite does not require an account or sync chats to a Quite cloud service.

## Electron security boundaries

- The renderer has Node integration disabled, context isolation enabled, and the sandbox enabled.
- The preload exposes a limited `window.electronAPI` bridge rather than the full Electron API.
- Packaged builds ship a Content-Security-Policy (self scripts/styles, no objects or frames, connect-src limited to app origins and http(s) for user-configured AI endpoints).
- The session denies all permission requests (notifications, media, devices, etc.) — the app needs none.
- Packaged navigation is restricted to Quite's own `dist/index.html`; external HTTPS links and `mailto:` open in the system browser.
- Privileged IPC handlers verify that requests come from Quite's top-level app frame.
- The main-process AI proxy permits only configured provider origins and path prefixes, and rechecks redirect targets.

## Backups and exports

Conversation exports are written only after the user selects a destination in the native save dialog. The update recovery copy is local and is not uploaded. Anyone with access to the operating-system account or its files may be able to read conversation JSON and recovery files, so use operating-system disk and account protections for sensitive data.
