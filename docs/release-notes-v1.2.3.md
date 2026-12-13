# Quite v1.2.3 — Release Notes

Quite v1.2.3 is a Windows desktop release focused on dependable updates and data safety, smoother chat navigation, provider-aware thinking controls, and a more consistent settings experience.

## Highlights

### Chat navigation and long conversations

- Chat scrolling now keeps its position stable when messages are sent, edited, or regenerated. Each conversation remembers its scroll position and whether it should keep following new messages.
- The chat view renders long histories through a measured virtual list, reducing the amount of off-screen message UI that must stay mounted while retaining access to older messages.
- Opening a conversation waits for saved data to finish loading before rendering interactive chat state. This prevents default state from being written over existing chats during startup.
- Message width scaling now applies once to the message container and is clamped to the supported range.
- Branch-tree migration repairs dangling parents, self-parent links, cycles, and invalid active leaves so existing conversation paths remain navigable.

### Thinking controls

- Choose **Off**, **Low**, **Medium**, or **High** from the thinking selector beside the model selector. The selected effort is saved per conversation.
- Thinking controls are sent only when the selected provider and model support them. Off mode omits explicit reasoning requests where possible and keeps ordinary chat working on providers without a controllable reasoning setting.
- Some models may still perform internal reasoning that their API does not expose or allow Quite to disable.
- When enabled, completed thinking can be collapsed from **Settings → Personalization**. With collapse-after-thinking enabled, visible reasoning collapses as soon as the answer starts, without waiting for the full response to finish.
- The streamed thinking area follows the chat’s text style, with smoother disclosure animation and less visual framing.

### Providers and model selection

- Add and edit providers in the same compact dialog. Provider presets are selected from a dropdown, and the existing provider list remains available behind the dialog.
- Added an **NVIDIA NIM** quick-start preset with its OpenAI-compatible endpoint and starter models.
- Improved recovery when a provider is removed: conversations are reassigned to an available provider/model, and stale model IDs are corrected before sending, compressing, or generating titles.
- Improved provider and model selection, including keyboard list navigation and clearer model availability errors.

### Settings and appearance

- Added the **OLED Dark** appearance option for black surfaces, alongside Automatic, Dark, and Light modes.
- Improved text, loading shimmer, and secondary-text contrast in OLED Dark.
- Organized the Compression settings and added search and clearer editing flows for system roles.
- Refined provider, role, model, and thinking dialogs, including unsaved-change handling and validation.
- Added searchable keyboard shortcut settings. Shortcut recording now identifies conflicts and prevents saving duplicate bindings.
- Changed the default next-chat shortcut to **Ctrl+[** and previous-chat to **Ctrl+]**. Previously saved defaults are migrated to the new bindings.
- Improved the animated text caret so it stays aligned when the interface moves and hides when the field is clipped, scrolled out of view, or covered by another element.

### Updates and data protection

- Fixed update and startup paths that could leave existing user data missing or allow empty defaults to overwrite data before loading completed.
- Added startup recovery for missing or invalid conversation and settings files using a local recovery copy. Legacy API keys are migrated to encrypted storage when supported; when OS secure storage is unavailable, keys are not written back as plaintext.
- Clear-data actions now stop and report a save failure instead of reloading as if the wipe succeeded.
- Tightened Electron navigation and IPC checks so privileged requests must originate from Quite’s trusted main frame.
- Restricted the AI proxy to configured provider origins and URL paths, rechecked redirect destinations, and removed authorization headers on cross-origin redirects.
- The fallback updater verifies installer downloads against the SHA-256 digest published by GitHub Releases before allowing installation. A missing or mismatched digest blocks automatic installation.
- Fixed the updater fallback when a release has no installer asset: Quite now offers the release page directly instead of presenting a broken download action.
- Release publishing validates its tag and generated updater metadata, and includes `latest.yml` and blockmap files so installed copies can discover and download releases.
- Saved window positions outside the available display area are no longer restored off-screen.

### Performance and polish

- Virtualized long chat histories and reduced sibling-index work from repeated scans to a single pass.
- Load optional bundled fonts when selected instead of loading every font at startup.
- Improved chat, branch, thinking, and settings transitions, along with keyboard navigation and list interaction.
- Fixed markdown and code rendering details, including improved formatting behavior for chat content.

## Privacy and storage notes

Conversation history and ordinary settings are stored locally as JSON and are not encrypted as a whole. API keys are encrypted individually using Electron `safeStorage` when the operating system provides secure storage. Chat prompts and their selected context are sent to the provider configured for the request. Quite does not provide account-based chat sync.

## Updating

Quite checks for updates on startup and from **Settings → About**. Update downloads require user confirmation. If automatic verification or installation is unavailable, Quite directs you to the GitHub release page. Keep a separate backup of important chats before manually replacing application files.

## Platform

The packaged release targets **Windows x64**. The project can also be run from source on other desktop platforms; packaged builds for those platforms are not included in this release.

## Links

- [Download the latest release](https://github.com/Slornex/Quite/releases/latest)
- [Report an issue](https://github.com/Slornex/Quite/issues)
- [Project documentation](README.md)
