# Sillage

The hero of a perfume discovery store: three fictional scents, each with its own world of colour, light and ingredients. The bottle is live glass that you turn with a finger, and the liquid inside moves with it.

**Live: [mahdisoleymani-dev.github.io/sillage](https://mahdisoleymani-dev.github.io/sillage/)**

<p>
  <img src="docs/amber.webp" width="32%" alt="Oud &amp; Amber: an arched amber bottle in front of a glowing orange disc">
  <img src="docs/salt.webp" width="32%" alt="Salt &amp; Juniper: a round blue bottle among ice, juniper and driftwood">
  <img src="docs/rose.webp" width="32%" alt="Black Rose &amp; Plum: a faceted red bottle between roses and thorns">
</p>

## How it works

- **Glass.** `hero/bottle.js` is plain WebGL with no library. A fragment shader traces light through the bottle's walls and liquid. The surroundings it refracts are renders from Blender.
- **Scene.** Backgrounds, floor props and floating pieces are Blender Cycles renders, cut into layers so each can move on its own when the perfume changes.
- **Motion.** `hero/hero.js` runs the drag, the liquid, the slides and the automatic rotation through the perfumes. It respects the reduced motion setting.

## Two versions, one page

Tracing glass in real time is too much for some phones, so the page picks a version while it loads:

| Phone | What it gets |
|---|---|
| Strong or unknown graphics chip | Live glass, at a resolution that fits a short timing test |
| Known weak chip, or a clearly slow timing | The same bottle as 32 pictures rendered in advance, and a calmer scene |

The choice is remembered for two weeks. To see it, tap the perfume's name five times, or add `?info` to the address. `?q=full`, `?q=mid` and `?q=lite` force a version.

## Run it

There is nothing to install or build; you only need Node 22.2 or newer.

```sh
node serve.mjs
```

Then open <http://localhost:4173>. The addresses it prints also work from a phone on the same Wi-Fi.

| Command | Result |
|---|---|
| `node onefile.mjs` | `sillage-mobile.html`, the whole page in one file |
| `node site.mjs` | `sillage-site.zip`, ready for a web server |

Every push to `main` puts the page live on GitHub Pages (`.github/workflows/pages.yml`).

## Files

```
hero/       the page itself: HTML, CSS, JavaScript and images
blender/    the scene, built entirely by script, and the tools that cut the renders into layers
layers.sh   renders every image layer of one world
```

The render scripts were written for Blender 4.5 on Windows, and `blender/turn.mjs` uses Microsoft Edge. Their paths are set at the top of each script.
