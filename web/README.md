# Quite — website

Static marketing site for the Quite desktop app. No build step and no dependencies.

## Links

- Repository: <https://github.com/slornex/getquite>
- README: <https://github.com/slornex/getquite/blob/main/README.md>

## Preview

Open `index.html` directly in a browser, or serve the folder:

```bash
npx serve web
```

## Files

- `index.html` — page structure, inline SVG icon sprite, and app UI mockups
- `styles.css` — app-matched dark theme (`#212121`, `#171717`, `#2f2f2f`, emerald accent), layout, and responsive rules
- `script.js` — searchable/filterable feature index (64 features), interactive conversation-map demo, mobile nav, and reveal-on-scroll
- `download/index.html` — download page served at `/download/`, with Windows and Linux marked as coming soon
- `download/download.css` — download-page layout and platform cards
- `download/download.js` — mobile navigation for the download page

The app screenshots are recreated as HTML/CSS mockups because the repository does not include image assets.
