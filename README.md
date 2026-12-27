# Leadlight

**The tale of the queen in the window.** A 3D puzzle game about coloured light, for the browser.

![The Queen in a sapphire gown between three stained-glass windows, violet, cyan and red, their light lying in coloured shapes on the mosaic floor](img/hero-windows.jpg)

Each morning the Queen steps out of her stained-glass window. She can walk only in light of her own colour, and she has to be home before the sun sets. The sun moves, so the coloured light moves across the floor with it, and the way home opens and closes.

What you see on the floor is what she can stand on. White circles are always safe. On the signs every colour has its own pattern, and a setting draws those patterns on the light itself, so you can play without telling colours apart.

![The Queen standing on the sill of her own window, in front of the empty place she left in the glass](img/hero-queen.jpg)

## Play

Open `play.html` in a browser. There is nothing to install or build, and it also runs straight from the disk. It needs WebGL, and an internet connection for Three.js and the typefaces.

`index.html` is the website of the game. Phones are sent to `phone.html`, which turns the game to landscape even when the phone is held upright.

| Key | What it does |
| --- | --- |
| W A S D or arrows | Walk |
| Q E or drag | Turn the view, or her head |
| Space | Take the colour of a kiln |
| C | Next view |
| V | Through her eyes, and back |
| R | Begin the day again |
| Esc | Menu |

On a phone the game starts from behind her: the left thumb walks, the right thumb looks. A small window on the screen shows the way home.

There are seven hours to play, from Lauds to Vigils, and an extra one at night.

## Inside

Plain JavaScript and GLSL, with [Three.js](https://threejs.org) r128 as the only library.

| Folder | What is in it |
| --- | --- |
| `js/game` | Rules, levels, and a solver that checks every level can be won |
| `js/render` | The hall, the glass, the light and the Queen |
| `js/story` | The tale and the title scene |
| `js/audio` | The music, played by the program itself |
| `js/ui` | Controls, on-screen signs and the phone page |
| `js/bench` | A page for trying another lady; the game itself never loads it |
| `tools` | Turn the Queen's 3D model into the file the game loads |

## Trying another lady

Open `play.html?new-lady` and drop a GLB file on the page. She appears in the hall at once, close up, from the side, walking, and in her own window. The bench lists what the file has and what it lacks, and the Queen stays in the game until the code is changed. The file is read in the browser and sent nowhere.

She will need:

- one GLB with its pictures inside, no Draco or Meshopt compression, 4 MB and 60,000 triangles or less
- a skeleton with hips, spine, neck, head, arms, legs and feet; Mixamo, Unreal, VRM and Character Creator names are understood
- a walk that loops on the spot, and a standing clip; a curtsy is welcome
- a material of its own for the gown, because the gown takes the colour of the glass

For her face, eye bones let her look about and shapes called `eyeBlinkLeft` and `eyeBlinkRight` let her blink. Bones in the skirt, sleeves and braids let them trail behind her.

## The Queen's own file

The Queen began as such a model, `lady1.glb`. Her face was designed anew, her pictures painted again, and the whole of her brought from 8.7 MB down to 2.9. The first Queen and a girl made of glass are still there, under Settings.

| Tool | What it does |
| --- | --- |
| `design-lady-face.cjs` | Designs the face with [ICT-FaceKit](https://github.com/ICT-VGL/ICT-FaceKit) and carries it over to her head, the same on both sides |
| `lady-pictures.mjs`, `lady-paint.js` | Paint her skin, eyes, brows and lips, and shrink all her pictures |
| `pack-lady.cjs`, `lady-shape.js` | Put the new shape on, thin out the triangles, and write the file the game loads |

```bash
node tools/design-lady-face.cjs path/to/ICT-FaceKit path/to/lady1.glb tools/lady-face.json      # only to change her face
node tools/lady-pictures.mjs path/to/lady1.glb path/to/pictures      # needs Chromium: run it in the Playwright image
PICTURES_FROM=path/to/pictures SLIM_WITH=path/to/meshoptimizer node tools/pack-lady.cjs path/to/lady1.glb js/assets/lady.glb.js
```

Give the last one a name that ends in `.glb` to get a plain file for the bench. Models live in `models/`, which stays out of the repository.

## Credits

Developed by [Vittorio Perassi](https://github.com/vitthorio) and [Carlo Perassi](https://github.com/carlok).

Typefaces: Grenze Gotisch by Omnibus-Type and Almendra by Ana Sanfelippo, both under the SIL Open Font License. Three.js is under the MIT licence. The Queen's face was designed with ICT-FaceKit by the USC Institute for Creative Technologies, also under the MIT licence ([its text](tools/ICT-FaceKit-LICENSE.txt)), and her model was thinned out with [meshoptimizer](https://github.com/zeux/meshoptimizer), under the same.
