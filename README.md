# Type Garden

An interactive botanical typography studio where every keystroke grows living vines, leaves, curling tendrils, and hand-crafted blooms directly from the contours of your letters—wrapped in a crisp **frosted-glass** interface.

---

## Highlights

- **13 Botanical & Doodle Flower Collections**
  - **10 Botanical**: *Rose*, *Sakura* (5-petal notched cherry blossom with golden stamens), *Tulip* (layered silk chalice), *Silk Poppy*, *Cosmos*, *Peony*, *Lotus*, *Camellia*, *Dahlia*, and *Wild Mix* (curated blend of all 12 species).
  - **3 Doodle Sketch**: *Ink Rose*, *Sketch Daisy*, and *Line Tulip*—expressive hand-drawn ink blooms with sketchy contours and botanical penwork.
- **33 Refined Color Themes**
  - Balanced dark velvet, botanical forest, neon twilight, and bright editorial paper palettes with pre-mixed chromatic ambient lighting. Access the full gallery via the expandable up-arrow palette drawer.
- **14 Curated Fonts & 8 Letter Finishes**
  - Expand the **Typeface** selector arrow in *Tune* or *Poster* to switch between 14 Google Fonts (*Playfair*, *Fraunces*, *Cormorant*, *Bodoni*, *DM Serif*, *Abril*, *Instrument*, *Cinzel*, *Italiana*, *Prata*, *Lora*, *Syne*, *Space*, and *Pinyon* script) plus *Italic* toggle.
  - 8 canvas-rendered letter finishes: **Solid**, **Depth**, **Outline**, **Tinted**, **Chrome**, **Prism**, **Emboss**, and **Glow**.
- **Anatomically Aware Growth & De-Crowded Blooms**
  - Every character samples real glyph contours and balances upward crowns, bottom-to-top wrapping vines, and flanking stems in both back and front layers—framing the typography while preventing stacked collisions.
  - Choreographed two-stage growth: continuous curvy vines extend first with a luminous sap pulse, followed by a spring-pop bloom unfurl and micro-pollen burst.
- **Silky Zero-Shake Withering**
  - Pressing `Backspace` or clearing triggers a smooth wind-exhale wilt: petals warm and curl downward while letters dissolve into gentle rising mist echoes and drifting embers.
- **Speed Typing Mode**
  - Live random quote API integration (with automatic prefetching and curated offline fallback), multi-line blooming sentence progression, real-time WPM and accuracy bar, and celebratory completion bloom wave.
- **Living Interactions & Custom Cursors**
  - Move the pointer to bend stems toward light, click to summon a stained-glass Monarch butterfly, double-tap anywhere to stamp petite blooms, press `Space` to shear stems cleanly, and enjoy bold custom botanical cursors.
- **Poster & Loop Export Studio**
  - Compose deterministic `1080 × 1080` square animated posters across 9 seamless motion presets (*Breathe*, *Grow & wither*, *Typed*, *Gust*, *Reach*, *Scatter*, *Visitor*, *Petal drift*, *Sunbeam*).
  - Export crisp **PNG**, scalable **SVG**, smooth **20fps Animated GIF**, **WebM / MP4 Video Loop**, or a zero-chrome **Embeddable HTML Widget** ready to drop into any website.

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
npm install
npm run dev      # Start local dev server on port 3000
npm run lint     # TypeScript type-check
npm run build    # Production build
npx tsx --test src/engine/gardenLogic.test.ts  # Run engine unit tests
```
