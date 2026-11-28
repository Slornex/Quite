# Quite 💬

An Electron + Vite + React + TypeScript AI desktop chat application.

## Features
- **ChatGPT-Style Minimalist UI**: Clean, uncluttered dark theme layout with a bottom-docked chat bar.
- **Multiple API Endpoints**: Add, switch, and configure multiple endpoints (e.g. OpenAI, OpenRouter, Local Ollama, DeepSeek, vLLM, etc.) and individual API keys.
- **Custom System Roles / Prompts**: Set customized instructions and personas globally or per conversation.
- **Persistent Local Database**: Automatically saves conversations, endpoints, API keys, and settings to local storage and electron user data path.
- **Collapsible Sidebar**: Easily switch chats, delete conversations, and start new ones.
- **Branch Tree**: Every regenerate or edit forks the conversation into a real branch. Browse, jump between branches, and step through sibling replies with the version arrows.
- **Settings Modal**: Accessible from the bottom-left corner of the sidebar to configure endpoints, API keys, models, and system prompts.

## Quick Start

### 1. Development mode
```bash
npm run dev
```

### 2. Build for production
```bash
npm run build
```
