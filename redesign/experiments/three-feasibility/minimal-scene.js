/** Synthetic WebGL boot used only to measure a tree-shaken Three.js bundle. */
import {
  Scene, PerspectiveCamera, WebGLRenderer, Mesh, BoxGeometry, MeshStandardMaterial,
  AmbientLight, DirectionalLight, Color,
} from './pack/package/build/three.module.js';

export function boot(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  const scene = new Scene();
  scene.background = new Color(0x101f2b);
  const camera = new PerspectiveCamera(40, 1, 0.1, 100);
  camera.position.set(2, 2, 3);
  scene.add(new AmbientLight(0xffffff, 0.6));
  const key = new DirectionalLight(0xffffff, 1);
  key.position.set(3, 4, 2);
  scene.add(key);
  const mesh = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ color: 0x126963 }));
  scene.add(mesh);
  renderer.render(scene, camera);
  return { renderer, scene, camera, mesh };
}

export function dispose(ctx) {
  ctx.mesh.geometry.dispose();
  ctx.mesh.material.dispose();
  ctx.renderer.dispose();
  ctx.renderer.forceContextLoss();
}
