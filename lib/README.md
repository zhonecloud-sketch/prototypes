# Shared browser libraries

Use these local files for apps in the prototypes workspace. Paths in
[catalog.json](catalog.json) start at the workspace root. The examples below
assume an app page at `app/index.html`.

| Library | Use | Path from the workspace root |
| --- | --- | --- |
| Three.js r186 | Scenes, cameras, rendering and math | [three.module.js](three/build/three.module.js) |
| Three.js core | Math and geometry without the renderer | [three.core.js](three/build/three.core.js) |
| Three.js add-ons | Orbit controls, postprocessing, shaders and geometry helpers | [addons](three/addons/) |
| js-yaml 4.1.1 | Read YAML profiles and configuration | [js-yaml.js](js-yaml/js-yaml.js) |

## Run a browser app

1. Run `python3 -m http.server 8000 --bind 127.0.0.1` from the prototypes root.
2. Open a page such as [Koi Pond](http://127.0.0.1:8000/koi_pond2/).
3. For deployment, keep the app and lib folders side by side. Keep the
   [Three.js license](three/LICENSE) and [js-yaml license](js-yaml/LICENSE).

## Three.js

Put the import map before any module that uses Three.js. Keep the trailing
slash on both add-on paths. Use the same module URL for the app and the add-ons.

```html
<script type="importmap">
{
  "imports": {
    "three": "../lib/three/build/three.module.js",
    "three/addons/": "../lib/three/addons/"
  }
}
</script>
<script type="module">
  import * as THREE from 'three';
  import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
  const camera = new THREE.PerspectiveCamera();
  const controls = new OrbitControls(camera, document.body);
</script>
```

For a direct import from `app/js/main.js`, use
`import * as THREE from '../../lib/three/build/three.module.js'`.
Relative imports start at the importing file. Import map URLs start at the
HTML page. Keep the core and module files together.

See [Koi Pond](../koi_pond2/index.html) for the import map and
[wheel physics](../rou/client/wheel-physics.js) for a core-only import.

## YAML

Load the browser script before the code that parses the document.

```html
<script src="../lib/js-yaml/js-yaml.js"></script>
<script>
  const settings = window.jsyaml.load('theme: dusk');
</script>
```

In a CommonJS file at `app/check.cjs`, use
`const yaml = require('../lib/js-yaml/js-yaml.js')`.
See [Profile](../profile2610/index.html) for a browser example.
ATTK keeps the existing YAML filename inside its downloadable archive.

## Check a change

Run `node lib/check.mjs` from the workspace root with Node 24.
The check loads both builds, imports each local add-on, checks the versions
and licenses, and parses a YAML sample. When updating Three.js, use one
release for both builds and all add-ons. Update the catalog and test the
apps that use the changed files.
