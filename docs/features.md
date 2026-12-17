# Features Guide

Quite is a Windows AI chat app for OpenAI-compatible providers. Conversations are saved locally, and the main features are available from the chat view, sidebar, and Settings.

## Branching chats

Editing or regenerating a message creates an alternate branch and keeps the previous response. Use the branch switcher to move between replies, or fork a point in a conversation into a separate chat. The conversation map shows the full message tree and supports pan, zoom, search, node selection, and JSON or Markdown export.

## Providers and models

Add a built-in provider preset or configure a custom OpenAI-compatible endpoint, including local services such as Ollama or LM Studio. Each provider can store multiple model IDs and optional display names. Switch models from the selector beside the composer.

Requests are sent to the endpoint configured for the selected provider. See [Security & Local Data](./security.md) for what is stored locally and what is sent to the provider.

## Thinking effort

The thinking selector beside the model selector offers **Off**, **Low**, **Medium**, and **High**. Effort controls are sent only when supported by the selected provider/model. With thinking off, Quite omits explicit reasoning options and filters recognized thinking tags from the displayed reply; a model may still perform internal reasoning that its API does not expose or let the client control.

## Compression and checkpoints

Conversation compression summarizes earlier messages into a checkpoint, then sends the summary and newer messages as context. Choose a concise, balanced, detailed, or custom style; manually create checkpoints from the conversation map. Compression settings are in **Settings → Compression**.

## Roles and personalization

System roles provide reusable instructions for new chats. Built-in roles can be copied and customized, and custom roles can be edited and selected as defaults. **Settings → Personalization** controls model-generated titles and whether completed thinking content is collapsed.

## Appearance

Choose from seven theme families with dark and light variants, or select **OLED Dark** for black backgrounds. Settings also include automatic theme mode, high-contrast text, bundled fonts, text size, and message width.

## Search, navigation, and shortcuts

- Search chats from the sidebar; search within the conversation map to find nodes. With the sidebar open, `ArrowUp`/`ArrowDown` step through the list (including search results) and `Enter` opens the highlighted chat.
- A custom scrollbar on the chat's edge shows one line per exchange — hover for a preview, click or wheel to jump, and pick its side in **Settings → Personalization**.
- Scroll position and selected conversation state are persisted locally.
- Rebind shortcuts in **Settings → Shortcuts**. Defaults include `Ctrl+N` for a new chat, `Ctrl+/` for chat search, `Ctrl+.` for compression, and `Ctrl+[` / `Ctrl+]` for next and previous chat.
- `Escape` closes the topmost open UI layer; `Ctrl+K` toggles compact mode by default.

## Updates

Quite checks for updates on startup and from **Settings → About**. After an update, the release notes appear once and must be acknowledged before the popup closes. Downloads require user confirmation. A verified fallback installer applies automatically on quit; the update dialog also offers an explicit **Install on Quit** option. If an installer cannot be verified automatically, Quite opens the GitHub release page instead. See [Development & Building](./development.md) for release artifact details.
