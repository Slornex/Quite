# Development & Building

## Prerequisites

- **Node.js** (v22 recommended)
- **npm**

## Local Setup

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
| `npm run dev` | Starts Vite and Electron in development mode |
| `npm run build` | Type-checks the renderer with `tsc` and bundles the renderer and Electron main/preload (`dist/`, `dist-electron/`) |
| `npm run preview` | Previews the production Vite build |
| `npm run pack:win` | Builds and packages an unpacked Windows directory in `release/windows/` |
| `npm run dist:win` | Builds and packages the Windows NSIS installer and portable archives in `release/windows/` |
| `npm run release:patch` | Bumps the patch version (`npm version patch`), commits `chore: release vX.Y.Z`, and tags `vX.Y.Z` |
| `npm run release:minor` | Same as above for a minor bump |
| `npm run release:major` | Same as above for a major bump |

`package.json` is the single source of truth for the app version — the renderer (`__APP_VERSION__`), Electron (`app.getVersion()`), electron-builder artifacts, and the NSIS installer all read it automatically. `npm version` also syncs `package-lock.json`; it requires a clean working tree.

## Icon Generation

`scripts/generate-icons.js` converts `public/logo.svg` into `build/icon.png` (256x256) and a multi-resolution `build/icon.ico` (16px–256px) using `sharp` and a built-in Node.js `Buffer` ICO writer.

## Releases (GitHub Actions)

Releases are triggered manually via `.github/workflows/release.yml` (`workflow_dispatch`):

1. Open the **Actions** tab on GitHub and select **Build & Release**.
2. Click **Run workflow** and configure:
   - **tag**: Version tag (e.g. `v1.0.0`)
   - **release_notes_mode**: `auto` (GitHub auto-generated notes) or `custom`
   - **custom_notes**: Custom markdown body when using `custom`
   - **prerelease**: Mark as pre-release if applicable
3. The workflow runs on `windows-latest`, builds `npm run dist:win -- --publish never`, and publishes the **Latest** GitHub Release with:
   - Windows NSIS Installer (`.exe`)
   - Portable `.zip` archive
   - Portable `.7z` archive
   - `latest.yml` and Windows blockmaps for auto-updates

Before publishing, the workflow checks that the tag matches `package.json` and that updater metadata references the matching installer version.
