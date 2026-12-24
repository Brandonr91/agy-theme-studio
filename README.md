# AGY Theme Studio

A native visual theme builder for Google Antigravity, built as an interactive **MCP App** plugin (side pane + full-page sidebar) with standalone single-file HTML export support.

## Features

- **Live HSL + Alpha Sliders:** Tune all 32 Antigravity theme schema tokens (`14` UI surface/text `seeds` + `18` Prism `syntax` tokens) plus `2` procedural wallpaper accent sliders, with tab-scoped pickers and an editable hex input.
- **Import Current & Load Theme:** Pull your active theme into the editor in one click, or click **Load Theme** to name and save/override directly into your local theme plugin with automatic backups.
- **Live WCAG AA Contrast Audit:** Continuous contrast ratios across all 9 key text/surface pairings with one-click jump to any failing token.
- **10 Animated SVG Backgrounds:** Preselectable midnight-coder SVG backdrops for Home and Chat wallpapers (Synthetic Pulse Waves, Midnight Surge Grid, Fiber Data Bus, Horizon Synth Grid, Fibonacci Golden Spiral, Stealth Hex Lattice, Oscilloscope Harmonics, Optical Vertical Rain, Antigravity Monogram, and Neural Dot Matrix), plus custom SVG/image upload.
- **10 Distortion-Free Column Rails:** Non-scaling-stroke animated reading-column rails (`wallpapers.chatColumn`) that stay crisp at any window or split-pane width.
- **16 Curated SVG Color Palettes:** Instant dropdown with a live horizontal color bar preview to recolor procedural or uploaded SVGs.
- **Smart Logo Sizer:** Auto-trims whitespace and centers any PNG, SVG, JPG, or WebP logo into a 512x512 plugin badge with live dark/light card previews.
- **Direct Element Chat Relay:** Click any element in the live preview and click **Send Direct** in the Side Pane to send targeted edit instructions straight to your agent.
- **Plugin ZIP Export & Share Links:** Package your presets, wallpapers, and logo into a ready-to-install `.zip` bundle or copy a `#import=` share link from the **More** menu.

## Requirements

- Node.js 18+ (`node` on `PATH`) for the bundled zero-dependency MCP server (`server/server.mjs`).

## Installation

Install directly from GitHub using the Antigravity CLI:

```bash
agy plugin install https://github.com/Brandonr91/agy-theme-studio
```

Or copy the release `agy-theme-studio` folder into your plugins directory:

- **Windows:** `%USERPROFILE%\.gemini\config\plugins\agy-theme-studio\`
- **macOS / Linux:** `~/.gemini/config/plugins/agy-theme-studio/`

Open **Theme Studio** from the left sidebar or from the Side Pane `+` menu (recommended for live **Send Direct** chat edits).

## Development & Packaging

```bash
npm install
npm run build
npm run package:plugin
npm test
```

`npm run package:plugin` produces a self-contained release folder at `release/agy-theme-studio/` and a deterministic DEFLATE archive at `release/agy-theme-studio.zip` with zero `node_modules` required at runtime.

## License

MIT
