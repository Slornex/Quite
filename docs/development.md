# Development & Building

## Prerequisites

- **Node.js** (v22 recommended)
- **npm**

## Getting Started

1. Install dependencies:
   ```bash
   npm ci
   ```

2. Start the development server:
   ```bash
   npm run dev
   ```

## Available Scripts

| Script | Description |
| :--- | :--- |
| `npm run dev` | Starts the Vite dev server and Electron app in development mode |
| `npm run build` | Type-checks with `tsc` and builds the renderer & Electron bundles |
| `npm run preview` | Previews the production Vite build |
| `npm run pack:win` | Builds and packages an unpacked Windows directory (`release/windows`) |
| `npm run dist:win` | Builds and packages the Windows NSIS installer (`release/windows`) |

## Releases (GitHub Actions)

Releases are triggered manually via `.github/workflows/release.yml` (`workflow_dispatch`):

1. Open the **Actions** tab on GitHub and select **Build & Release**.
2. Click **Run workflow** and provide:
   - **tag**: Version tag (e.g. `v1.0.0`)
   - **release_notes_mode**: `auto` (GitHub auto-generated notes) or `custom`
   - **custom_notes**: Optional release body when using `custom`
   - **prerelease**: Whether to mark as a pre-release
3. The workflow builds the Windows NSIS installer and publishes the release marked as **Latest** (`make_latest: true`).
