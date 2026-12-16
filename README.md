<h1 align="center"><img src="assets/title.webp" width="420" alt="Wheel of Shit"></h1>

AI takes the notes. Who’s running the meeting? **Let the Wheel of Shit decide!**

Open `index.html` in a browser. The game runs locally with plain HTML, CSS and JavaScript. No installation or build step is required.

## Play

1. Paste one name per line into **Shit list**. If you copied a Teams meeting roster, use **Clean Teams paste** and check the result. **Undo** restores the previous text.
2. Hit **Pump** to fill the leaky tank. Each stroke adds 4–6 litres. The fuller the tank, the faster it drains. The last litre drains at a constant rate in 1.9 seconds.
3. Hit **Spin**. More water makes the roll spin faster and longer, up to 10 seconds. An empty tank works too.

Each nonempty line gets one equal chance. Duplicate lines count separately. Winners stay on the list and can win again. The browser remembers the list and theme locally when storage is available. The game never sends names to a server.

Each page load picks a random setting. Use the round buttons in the top right to switch between **1 · Sewer** and **2 · Bathroom**, even mid-spin. The sun and moon button controls light and dark mode separately.

Umami counts page opens and clicks on **Spin** and **Spin again**. These events contain no participant names or draw results. The game works even when the tracker is blocked.

## Keyboard

| Key | Action |
| --- | --- |
| Space | Pump once |
| Enter | Spin |
| Alt + ↑ / ↓ | Move the current line or selected lines in the editor |

Space and Enter work as usual while you edit names.

## Project

The site consists of `index.html`, `style.css`, `script.js` and `assets/`. For GitHub Pages, publish the repository root. Game assets use relative paths. The optional Umami script loads from an external host.

[Game mechanics (in Polish)](SPEC.md) covers the draw, water model and editor limits. With Node.js available, run the optional checks from the repository root with `node tests/wheel.test.cjs`. They use only built-in modules.

[MIT license](LICENSE)
