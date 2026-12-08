# F-35 Lightning II — Interactive Briefing

[![CI](https://github.com/youssef50505/pptx-f35/actions/workflows/ci.yml/badge.svg)](https://github.com/youssef50505/pptx-f35/actions/workflows/ci.yml)

An eight-slide presentation about the F-35 Lightning II with a real 3D model behind the deck. The camera moves to a different orbit on every slide, and the whole thing runs as a static site.

## Screenshots

![The title slide over the 3D model](docs/screenshots/home.png)

*Desktop at 1350x900: the title slide over the F-35 model, with the slide counter at 01 / 08.*

![The same slide on a phone](docs/screenshots/mobile.png)

*Phone at 390x844: the copy moves to the bottom of the slide over a dark scrim, the model keeps the upper half, and the counter stays on one line.*

![Slide 1: the title over the 3D model](docs/screenshots/slide-1.png)

*Slide 1: the title over the 3D model.*

![Slide 3: the three variants, with the model behind the cards](docs/screenshots/slide-3.png)

*Slide 3: the three variants, with the model behind the cards.*

### Capturing these images

The model is a 29 MB GLB. A capture taken when the document is merely ready
catches the LOADING 3D MODEL overlay at 94 percent, so wait for the page itself
to finish:

- `document.querySelector('model-viewer').loaded === true`
- and then `getComputedStyle(document.getElementById('loading-overlay')).opacity === '0'`

A headless Chrome run needs a 60 second timeout for the model to parse, and
`offsetParent` is null for that fixed overlay, so it is not a usable visibility
test.

## The deck

1. Title
2. What the F-35 is, with mission capabilities and a program timeline
3. The three variants: F-35A (CTOL), F-35B (STOVL), F-35C (carrier)
4. Specifications, and the legacy aircraft it replaces
5. Stealth and low observability
6. Avionics: AESA radar, DAS, helmet display, sensor fusion
7. F-35 vs F-22 vs F-16
8. Conclusion, with the software-sustainment debate stated as a debate

Navigate with the arrow keys, Space, Home/End, the on-screen buttons, or a swipe. The HUD shows the slide counter and progress.

## The 3D model

`f-35a_lightning_ii.glb` is **30,674,732 bytes (29.3 MiB)** on disk. Gzipped it goes over the wire at **23,023,633 bytes (22.0 MiB)**, so the transfer is a real download, not an instant one.

Instead of hiding that behind a spinner, the loading overlay reports the actual bytes that arrived (`100% · 29.3 MB of 29.3 MB`), fed by model-viewer's `progress` event and the size stamped on the element at build time. If the model fails, the overlay says so and gets out of the way, because the slides work without it.

Both servers compress it: `server.mjs` streams it through gzip above 1 MiB so a cold request never blocks the event loop, and `nginx.conf` lists `model/gltf-binary` in `gzip_types`.

## No CDN

model-viewer used to load from `ajax.googleapis.com` with no integrity hash, and the font from Google Fonts. Now:

- `@google/model-viewer@3.1.1` is a pinned devDependency, bundled into `dist/assets/model-viewer.js` by esbuild
- Inter is self-hosted as a variable woff2 with `@font-face` and a local `unicode-range`

The page makes no request to a third party at runtime. The build fails if a remote `src` or `href` reappears.

## Running it

```bash
npm install     # once, for the build tools
npm run serve   # builds dist/ and serves it on http://localhost:8080
```

## Production

```bash
npm ci
npm run build          # writes dist/
PORT=8080 npm start    # serves dist/ with gzip, ETag and /healthz
curl -s localhost:8080/healthz   # {"status":"ok","uptime":1}
```

Current build:

| File | Before | After | Gzip |
|---|---|---|---|
| `assets/style.css` | 21,874 | 14,320 | 3,359 |
| `assets/app.js` | 6,427 | 2,407 | 1,081 |
| `assets/model-viewer.js` | 861,238 | 820,123 | 238,342 |
| `index.html` | 14,956 | 14,974 | 4,027 |
| `f-35a_lightning_ii.glb` | 30,674,732 | 30,674,732 | 23,023,633 |
| **Total on the wire** | | | **23,270,442 (22.2 MiB)** |

### Docker

```bash
docker build -t f35-briefing .
docker run --rm -p 8080:8080 f35-briefing
```

Multi-stage: `node:22-alpine` builds, `nginx:1.27-alpine` serves, with a `HEALTHCHECK` on `/healthz`.

### Settings

| Variable | Default | Use |
|---|---|---|
| `PORT` | `8080` | Listen port (also the nginx port in the image) |
| `HOST` | `0.0.0.0` | Bind address |

Copy `.env.example` to `.env`. It lists variable names only, no values.

## Tests

```bash
npm test
```

15 tests over the build and the server: eight slides with eight camera orbits, no third-party URLs left in the page, model-viewer bundled from the pinned 3.1.1, the GLB size matching what the page promises to download, the progress UI wired to real bytes and to the error path, the self-hosted font covering weights 300-900, minified CSS and JS, and a server that answers `/healthz`, revalidates with `If-None-Match`, serves the model as `model/gltf-binary` with immutable caching, gzips it on request, and rejects unknown paths and non-read methods.

## Structure

```
index.html                     the deck
style.css                      design tokens, glass panels, slide transitions
script.js                      navigation, camera orbits, loading progress
f-35a_lightning_ii.glb         the model
fonts/                         self-hosted Inter + fonts.css
build.mjs                      bundle + minify + copy + checks
server.mjs                     production static server (streaming gzip)
nginx.conf                     nginx config for the image
tests/                         build and server tests
docs/screenshots/              the images above
```

## Editing

Content lives in `index.html`; each `<section class="slide">` carries a `data-orbit` that sets the camera for that slide. After any change:

```bash
npm run build
```

If you replace the GLB, update `data-bytes` on the `<model-viewer>` element (the build fails until it matches the file).

## License

MIT, see [LICENSE](LICENSE).

Author: Youssef Hassan.
