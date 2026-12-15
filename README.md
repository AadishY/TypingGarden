# Type Garden

An interactive botanical typography studio where every keystroke grows living vines, leaves, curling tendrils, and hand-crafted blooms directly from the contours of your letters—wrapped in a crisp **frosted-glass** interface.

![Type Garden Opening Loading Animation](docs/screenshots/loading.png)

---

## Highlights

- **12 Unified Botanical & Doodle Flower Collections**
  - Browse all 12 flower styles in one unified drawer: *Rose*, *Sakura* (5-petal notched cherry blossom with golden stamens), *Tulip* (layered silk chalice), *Silk Poppy*, *Cosmos*, *Peony*, *Lotus*, *Camellia*, *Dahlia*, *Ink Rose*, *Sketch Daisy*, and *Wild Mix* (curated blend of all 11 species).
- **33 Refined Color Themes**
  - Balanced dark velvet, botanical forest, neon twilight, and bright editorial paper palettes with pre-mixed chromatic ambient lighting. Access the full gallery via the expandable up-arrow palette drawer.
- **14 Curated Fonts & 8 Letter Finishes**
  - Expand the **Typeface** selector arrow in *Tune* or *Poster* to switch between 14 Google Fonts (*Cormorant*, *Playfair*, *Bodoni*, *Instrument*, *Fraunces*, *DM Serif*, *Cinzel*, *Italiana*, *Abril*, *Lora*, *Prata*, *Pinyon*, *Syne*, and *Space*) plus *Italic* toggle.
  - 8 canvas-rendered letter finishes: **Solid**, **Depth**, **Outline**, **Tinted**, **Chrome**, **Prism**, **Emboss**, and **Glow**.
- **Fluid Responsive Typography**
  - Starts bold and generous in both *Type* and *Speed* modes, smoothly resizing downward in real time as sentences grow longer so every word stays framed cleanly on desktop and mobile.
- **Anatomically Aware Growth & Balanced Blooms**
  - Every character samples real glyph contours and balances upward crowns, bottom-to-top wrapping vines, and flanking stems in both back and front layers—framing the typography while preventing stacked collisions.
  - Choreographed elastic growth: curvy stems and veined leaves extend first with a luminous sap pulse, followed by a spring-pop bloom unfurl, subtle ripple halo, and micro-pollen burst.
- **Silky Zero-Shake Withering**
  - Pressing `Backspace` or clearing triggers a smooth wind-exhale wilt: petals warm and curl downward while letters dissolve into gentle rising mist echoes and drifting embers.
- **Speed Typing Mode**
  - Live random quote API integration (with automatic prefetching and curated offline fallback), multi-line blooming sentence progression, real-time WPM and accuracy bar, and celebratory completion bloom wave.
- **Living Interactions, Sheer Glass UI & Mobile Ergonomics**
  - Move the pointer to bend stems toward light, click to summon a stained-glass Monarch butterfly, double-tap anywhere to stamp petite blooms, press `Space` to shear stems cleanly, and enjoy bold custom botanical cursors inside an airy translucent frosted-glass interface crafted for both desktop and mobile screens.
- **Poster & Loop Export Studio**
  - Compose deterministic `1080 × 1080` square animated posters across 9 seamless motion presets (*Breathe*, *Grow & wither*, *Typed*, *Gust*, *Reach*, *Scatter*, *Visitor*, *Petal drift*, *Sunbeam*).
  - Export crisp **PNG**, scalable multi-species **SVG**, smooth **20fps Animated GIF**, **WebM / MP4 Video Loop**, or a zero-chrome **Embeddable HTML Widget** (text, blooms, ambient glow, and pointer interaction only) ready to drop into any site.

---

## Theme & Studio Showcase

### Rose Noir · Velvet Roses & Atmospheric Glow
![Rose Noir Theme](docs/screenshots/theme-rose-noir.png)

### Evergreen · Sakura Blossoms & Depth Typography
![Evergreen Theme with Sakura and Depth](docs/screenshots/theme-evergreen.png)

### Paper · Warm Editorial Ivory & Tulips
![Paper Light Theme with Tulips](docs/screenshots/theme-paper.png)

### Poster Studio · 1080 × 1080 Loop Composer & Exporter
![Poster Studio View](docs/screenshots/poster-studio.png)

---

## Keyboard & Touch Controls

| Action | Desktop | Mobile / Touch |
| :--- | :--- | :--- |
| Grow letters & blooms | Type any character | Tap canvas or **Tap to type** |
| Stamp petite bloom | Double-click canvas | Double-tap canvas |
| Summon butterfly | Single-click canvas | Single-tap canvas |
| Shear stems cleanly | `Space` | Scissors button |
| Wither last letter | `Backspace` | Delete button |
| Clear garden | `Enter` | Trash button |
| Next sentence (*Speed*) | `Enter` | **Next sentence** button |

---

## Tech Stack & Performance

- **React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + Motion**
- **HTML5 Canvas 2D Engine** with pre-cached radial glow sprites, `WeakMap` palette color-mix caching, DPR clamping, zero `mix-blend-mode` paint stalls, and mobile-adaptive curve tessellation.
- **Pure-TypeScript GIF89a Encoder** (`src/engine/gifEncoder.ts`) with frame-delta compression and **MediaRecorder** off-screen compositor flush for reliable video loops.

---

## Development

```bash
git clone https://github.com/AadishY/TypingGarden.git
cd TypingGarden
npm install
npm run dev      # Start local dev server on port 3000
npm run lint     # TypeScript type-check
npm run build    # Production build
npx tsx --test src/engine/gardenLogic.test.ts  # Run engine unit tests
```

---

## Deployment

- **Vercel**: Auto-configured via `vercel.json` (`npm install`, `npm run build`, output `dist`, Node `>=20.19`).
- **Cloudflare Pages**: Set **Framework preset** to **Vite**, **Build command** to `npm run build`, and **Build output directory** to `dist` (do not deploy the unbuilt repo root or `/src/main.tsx` will be served as `application/octet-stream`).

---

## Credits

Original concept and inspiration created by **[Akshat Agarwal](https://type-garden.vercel.app/)**.
