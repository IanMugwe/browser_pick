# App icon: brief and image-generation prompt

## The idea

One link comes in and splits into a few clear paths, and you pick one.
The icon should read as "routing a link to the right place" at 16 px in
the menu bar and at 1024 px in the Dock or on the website.

Avoid real browser logos (Chrome, Safari, Firefox, Brave): they are
trademarks, and an icon built from them would look like an official
product of those companies.

## Prompt

Use with any image model (Midjourney, DALL·E, Ideogram, Firefly, etc.):

```text
A macOS app icon for "Browser Pick", a developer utility that lets you choose
which browser and profile opens each link. Rounded-square (squircle) macOS
Big Sur style icon, soft depth, subtle top-left lighting, gentle shadow.
Centered symbol: a single glowing link chain on the left that flows into a
smooth arrow, which branches into three curved paths ending in three small
rounded circles of different colors (electric blue, warm orange, violet),
one circle highlighted with a soft ring as if selected. Background: deep
indigo-to-midnight-blue gradient with a faint grid texture. Clean geometric
vector shapes, minimal, high contrast, no text, no letters, no real browser
logos. Front-facing, flat 2.5D, crisp edges, 1024x1024, centered with
comfortable margins.
```

Negative prompt (if the tool supports one):

```text
text, letters, words, watermark, Chrome logo, Safari compass, Firefox fox,
Brave lion, photorealistic, clutter, busy background, 3D render of a computer,
thin hairlines, low contrast
```

Variations worth generating:

- **Light version:** "…background: soft white-to-pale-blue gradient…"
- **Menu-bar template:** "a monochrome black glyph on a transparent
  background, only the arrow branching into three dots, 2 px strokes,
  designed to be legible at 16x16". macOS menu-bar icons should be
  single-colour template images.

## Requirements for the final file

- 1024 × 1024 PNG, square, transparent outside the squircle.
- Still recognisable at 32 × 32 (check by shrinking it).
- No text.

## Putting it in the app

Save the chosen image as `app-icon.png` at the repository root, then:

```sh
pnpm --filter @browser-pick/desktop tauri icon ../../app-icon.png
```

This regenerates every size in `apps/desktop/src-tauri/icons/`. Rebuild and
reinstall (`./scripts/install.sh`) to see it in the Dock and Finder.
