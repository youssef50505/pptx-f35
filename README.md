<div align="center">

# F-35 Lightning II — Interactive 3D Briefing

**An eight-slide briefing on the F-35 where the aircraft stays on screen the whole time and the camera moves to the part each slide is talking about.**

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
![HTML](https://img.shields.io/badge/HTML5-e34f26)
![CSS](https://img.shields.io/badge/CSS3-1572b6)
![JavaScript](https://img.shields.io/badge/JavaScript-vanilla-f7df1e)

<img src="docs/screenshots/slide-1.png" alt="Slide one: F-35 Lightning II title over a rotating 3D model of the aircraft" width="860">

</div>

## What is this?

A presentation skills project with an aviation subject. Instead of a slide with a photo of a jet, the deck loads a real 3D model of the F-35A (a `.glb` file) and keeps it in the scene; the text slides sit on top of it, and each slide tells the model where to look.

Slides: what the F-35 is, the three variants (A, B, C), performance and capabilities, stealth, the sensor suite ("a flying supercomputer"), F-35 against F-22 and F-16, and a closing summary.

## What you can learn from it

- **Putting a 3D model inside a normal web page.** `<model-viewer>` handles the heavy part: it parses the GLB, lights it with a neutral environment and gives you orbit control with a handful of attributes. You do not need a WebGL renderer of your own to ship this.
- **A presentation as a state machine.** `script.js` keeps one `current` index and one `total`. Moving forward means: hide the old slide, show the new one, move the camera, update the counter and the progress bar, and ignore clicks for 650 ms so a double click cannot skip a slide. That debounce is the part people forget.
- **Loading states that do not look broken.** The model is about 30 MB, so the page opens on a loading overlay and waits for the model viewer's `load` event before it reveals the slides. A slow first paint is handled instead of hidden.
- **The subject itself.** The three variants differ in ways that matter (STOVL for the B, carrier gear and a bigger wing for the C), and the comparison slide keeps the numbers side by side instead of in paragraphs.

## Tech

- HTML5, CSS3 (ambient orbs, grid, glass panels), vanilla JavaScript
- [`<model-viewer>`](https://modelviewer.dev/) 3.1.1 from a CDN for the 3D scene
- `f-35a_lightning_ii.glb`, a 30 MB model in the repository

## Run it

The model must be served over HTTP; opening `index.html` from the file system will leave the viewer empty because the browser blocks the `.glb` request.

```bash
git clone https://github.com/youssef50505/pptx-f35.git
cd pptx-f35
python3 -m http.server 8000
# open http://localhost:8000
```

On Windows you can double-click `run_presentation.bat`, which starts the same server and opens the browser.

Navigation: the arrow buttons, or the `←` / `→` keys. The model rotates on its own; drag it to look around.

## Project layout

```
index.html                 the eight slides and the model-viewer element
style.css                  layout, slide transitions, ambient background
script.js                  slide engine: navigation, camera moves, loading state
f-35a_lightning_ii.glb     the 3D model
run_presentation.bat       Windows helper: local server + browser
docs/screenshots/          the screenshot above
```

## Author

Youssef Hassan

## License

MIT. See [LICENSE](LICENSE).
