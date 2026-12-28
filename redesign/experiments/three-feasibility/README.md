# Three.js feasibility measurement

Disposable research for the redesign. This folder is not product code.

- Library: `three@0.188.0`, packed here only during measurement, then removed. App `package.json` was not changed.
- Bundler: the repo's existing `esbuild` binary, minify + ESM.
- Gzip: Python `gzip.compress` of the minified file. Town Playwright uses `zlib.gzipSync`; remeasure with `apps/web/e2e/town-budget.spec.ts` during implementation.
- Numbers: `measurement.json`.

## Results

| Bundle | Raw | gzip |
| --- | ---: | ---: |
| Full `three.module.js` entry, minified | 760,474 | 192,572 |
| Tree-shaken minimal WebGL scene | 547,691 | 135,773 |
| Minimal scene + OrbitControls | 570,589 | 140,865 |

CSP scan of the minified core: no `eval`, no `new Function`, no `innerHTML`, no `Worker`. `DRACOLoader` builds a blob worker. `GLTFLoader` can call `URL.createObjectURL`. Document CSP currently omits `blob:` from `img-src` and `worker-src`.

`minimal-scene.js` is a synthetic box scene. It is not imported by the app. Re-pack `three@0.188.0` into this folder to reproduce the esbuild measurement.
