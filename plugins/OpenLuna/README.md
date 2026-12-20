# OpenLuna for TIDAL

> ## BETA - work in progress
>
> OpenLuna is in a **beta phase**. Expect rough edges and selectors that need an update after
> TIDAL releases a new client. If a theme ever makes TIDAL unusable, press **Ctrl+Shift+T**:
> it resets OpenLuna to the stock TIDAL look.

The Theme Studio of the [OpenLuna](https://github.com/FlazeIGuess/TidaLuna) client, as a
plugin for stock [TidaLuna](https://github.com/Inrixia/TidaLuna). Design TIDAL visually,
import community CSS themes and adapt them to the current client, or describe a look and
let an AI model build it - without switching to a modified client.

Requires **TidaLuna 1.21.9-beta or newer** (it uses the Settings tab and Shortcut APIs).

## What it does

- **Themer tab** - OpenLuna takes over the Themes tab in Luna Settings and splits it in two:
  **Themes** (theme library, imports, and the CSS themes installed through TidaLuna) and
  **Custom Design** (live preview, every appearance control, raw CSS, the floating editor).
  Disabling the plugin brings TidaLuna's original Themes tab back.
- **Theme library** - five built-in presets (TIDAL Default, Midnight Glass, OLED Pure Black,
  Nord Frost, Warm Vinyl), your own themes and imported ones. Duplicate, export as
  `.openluna-theme.json`, delete, or **layer** a theme's CSS on top of the active one.
  Editing a preset forks it into an editable copy automatically.
- **Appearance controls** - accent, canvas, surface and text colors, frosted glass blur and
  opacity, corner radius, text scale, app font, tracklist density, sidebar width, cover art
  style (rounded, square, vinyl), transparent titlebar, compact player bar, zen sidebar,
  reduced motion, and switches to hide upgrade banners, Feed, Explore, Uploads, Podcasts and
  tracklist thumbnails.
- **Ambient backdrop and cover accent** - a blurred backdrop of the playing cover, and an
  accent color sampled from it.
- **CSS auto-adapter** - import any `.css` theme (Neptune, Spicetify, Catppuccin, custom
  CSS) by URL, file or paste. OpenLuna reads its palette into theme tokens and rewrites old
  hashed TIDAL class names to selectors that survive client updates. URL themes can be
  reloaded.
- **Floating editor dock** - **Ctrl+Shift+E** opens a dock beside TIDAL's pages, so you
  edit while you browse. It lives in a Shadow DOM, so no theme can break it.
- **Visual inspector** - pick any element on the page and style it without CSS: colors and
  gradients, glass, typography, spacing, size, borders, shadows, visibility, filters, hover
  motion and badges, for rest, hover, active and playing states. Choose whether a rule hits
  all similar elements, one section, one page or exactly that element.
- **Custom UI blocks** - badges, banners, a clock, a listening pill, text notes, dividers and
  spacers mounted into TIDAL's sidebar, header or player. Text only: no HTML, no scripts.
- **AI theme designer** - describe a change ("deep OLED black with neon cyan glass") and get
  a live preview to compare, apply or reject. Works with OpenAI and OpenAI-compatible APIs,
  Anthropic Claude, Google Gemini, OpenRouter, Groq, Together, and local Ollama, LM Studio or
  vLLM.
- **Undo, redo and snapshots** - every edit can be undone, and you can save checkpoints.
- **Share** - copy a theme as standalone CSS or as a share code (`openluna-theme:v3:...`).

## The AI designer and your API keys

The AI designer runs its requests in TIDAL's main process. The first time you open the
dock's **AI** tab, TidaLuna asks whether OpenLuna's native code may run there; nothing in
that code runs before you agree, and if you never use the AI tab you are never asked.

- API keys are encrypted with your operating system's key store (Electron `safeStorage`)
  and never reach the page: the settings only ever show a masked hint.
- A key is bound to the address it was saved for. Changing a provider's base URL to
  another site drops the key instead of sending it there.
- Requests are capped at one at a time and ten a minute.
- The AI only sees your theme's settings, its element rules and custom blocks and, if you
  picked one, the element you picked - no track titles, playlists or account data.

## Coming from the OpenLuna client

On first start the plugin takes over the Theme Studio library the OpenLuna client left in
the same TIDAL profile, and AI providers saved by the client keep working.

CSS themes installed through TidaLuna keep working and stay listed under **Themer → Themes**.
To adapt and edit one in OpenLuna, import its URL there and turn off the TidaLuna copy.

## Shortcuts

Both can be rebound in Luna Settings.

| Keys           | Action                                         |
| -------------- | ---------------------------------------------- |
| `Ctrl+Shift+E` | Open or close the floating editor dock         |
| `Ctrl+Shift+T` | Reset OpenLuna to the stock TIDAL look (panic) |
