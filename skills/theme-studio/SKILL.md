---
name: theme-studio
description: >-
  Open and drive AGY Theme Studio in the side pane to visually tune UI themes,
  Prism syntax colors, animated SVG wallpapers, column rails, and plugin logos,
  and handle direct edit requests sent from the studio.
---

# AGY Theme Studio

Use this skill when the user asks to open Theme Studio, visually adjust theme
colors with sliders, design animated Home/Chat wallpapers or Column Rails, size
a plugin logo, or when a message arrives from Theme Studio's **Send Direct**
control.

## Opening the Studio

Call the `open_theme_studio` tool on the `agy-theme-studio_studio` MCP server.
Optional arguments:

- `focusTab`: `"workspace"`, `"surfaces"`, `"home"`, `"chat"`, `"chatColumn"`, or `"logo"`.
- `pluginDir`: directory name of a theme plugin under `~/.gemini/config/plugins/`.

Opening in the conversation **Side Pane** (`aux_pane`) enables live two-way
communication (`Send Direct` into chat + instant refresh). The left-sidebar
(`global`) entrypoint provides a full-page editor without an active chat thread.

## Handling Direct Edits from Theme Studio

When the user clicks an element box in Theme Studio and hits **Send Direct**,
the prompt includes the preset label, target plugin directory, theme filename,
target section/element, and active colors or SVG markup:

1. Back up the target file before overwriting it.
2. Apply the requested theme JSON or SVG asset edit to `~/.gemini/config/plugins/<pluginDir>/`.
   - Keep SVGs strict UTF-8 XML (`<= 512 KiB`, no DTD/ENTITY, no raw `&`,
     include `@media (prefers-reduced-motion: reduce)`).
   - Keep `wallpapers.chatColumn` rails distortion-free with
     `vector-effect="non-scaling-stroke"`.
   - Maintain WCAG AA contrast (`>= 4.5:1` for body and primary controls,
     `>= 3:1` for accents, links, inline code, and comments).
3. Call `open_theme_studio` with the matching `focusTab` and `pluginDir` so the
   user's Side Pane reloads the updated files immediately.
4. Guide the user to apply any newly created theme preset via
   `[<Display Name>](customization://<pluginDir>)` or
   **Settings > Appearance > Preset**.
