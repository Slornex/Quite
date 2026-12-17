# Quite v1.2.5 — Release Notes

Quite v1.2.5 is a Windows desktop release focused on navigation and scrolling: a custom chat scrollbar, smoother long-conversation rendering, sidebar keyboard navigation, and a conversation map that pairs each prompt with its reply.

## Highlights

### Custom chat scrollbar

- A dedicated scrollbar on the chat's left or right edge maps every user/assistant exchange to a line whose width reflects message length.
- Hover a line for a preview of both sides of the exchange; click the track or scroll the wheel to jump between messages.
- The highlighted position always stays visible: in long chats the track scrolls independently, sliding smoothly in sync with the chat.
- Choose the scrollbar side in **Settings → Personalization**. In compact windows it hides off-edge and slides in on hover while the chat makes room without reflowing text.
- The preview panel is twice as wide, and long chats stay responsive thanks to memoized lines and constant-cost hover hit-testing.

### Chat scrolling and long conversations

- Long chats now render every row with browser-native `content-visibility`, so messages paint gradually as you scroll — reloads land correctly at the top, middle, or bottom with no blank gaps.
- Sending a message glides the chat to it smoothly, and scrollbar jumps land accurately on the target message even while a reply is still streaming.
- Fixed scrollbar jumps being overridden by auto-follow during generation and by cumulative height-estimate drift.

### Sidebar navigation

- With the sidebar open, `ArrowUp`/`ArrowDown` move through the conversation list — including from the search box — and `Enter` opens the highlighted chat. The chat itself no longer scrolls while navigating.
- The sidebar search bar is taller, its conversation list scrollbar is hidden, and the list scrolls smoothly to keep the highlight visible.

### Conversation map

- Each prompt and its response now appear as a single node, roughly halving the number of dots and the tree depth.
- `Space` zooms in and `Shift` zooms out with a slower, smoother glide; node dragging and the header title were removed.
- Hovering a node shows both the prompt and the reply; jump-to-branch, fork, checkpoint toggles, search, and export all work per exchange.

### Settings and polish

- Restyled the Roles, Compression, and About tabs with plainer section layouts; the License section now shows a structured MIT document.
- The Shortcuts tab keeps its search bar fixed while only the list scrolls, settings scrollbars are hidden, and the compact tab bar is taller.
- Fixed the update-check popup showing raw markdown in release notes (notes render through the markdown renderer everywhere they appear).
- Fixed clipboard writes failing under Electron's permission model.

## Privacy and storage notes

Conversation history and ordinary settings are stored locally as JSON and are not encrypted as a whole. API keys are encrypted individually using Electron `safeStorage` when the operating system provides secure storage. Chat prompts and their selected context are sent to the provider configured for the request. Quite does not provide account-based chat sync.

## Updating

Quite checks for updates on startup and from **Settings → About**. After an update, the release notes appear once and must be acknowledged before the popup closes. Update downloads require user confirmation. If automatic verification or installation is unavailable, Quite directs you to the GitHub release page. Keep a separate backup of important chats before manually replacing application files.

## Platform

The packaged release targets **Windows x64**. The project can also be run from source on other desktop platforms; packaged builds for those platforms are not included in this release.

## Links

- [Download the latest release](https://github.com/Slornex/Quite/releases/latest)
- [Report an issue](https://github.com/Slornex/Quite/issues)
- [Project documentation](README.md)
