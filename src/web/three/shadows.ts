// Cascaded shadow maps: one tight, sharp map for what is near the camera and a wider one for the
// rest of the street, in place of one map stretched over everything. Only the higher settings.
import * as THREE from 'three';
import { CSM } from 'three/examples/jsm/csm/CSM.js';

type Hook = THREE.Material['onBeforeCompile'];
interface Kept { hook: Hook; key: () => string }

export function cascades(scene: THREE.Scene, camera: THREE.PerspectiveCamera, sun: THREE.DirectionalLight) {
  let csm: CSM | null = null;
  const done = new Map<THREE.Material, Kept>();

  /** Teach every lit material in the scene to read the cascades, keeping its own shader changes. */
  function adopt() {
    if (!csm) return;
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      for (const m of [o.material].flat() as THREE.Material[]) {
        if (!(m instanceof THREE.MeshStandardMaterial) || done.has(m)) continue;
        const hook = m.onBeforeCompile, key = m.customProgramCacheKey;
        done.set(m, { hook, key });
        csm!.setupMaterial(m);
        const mine = m.onBeforeCompile, own = key.call(m);
        m.onBeforeCompile = (shader, renderer) => { hook.call(m, shader, renderer); mine.call(m, shader, renderer); };
        m.customProgramCacheKey = () => `${own}|cascades`;
        m.needsUpdate = true;
      }
    });
  }

  function set(on: boolean) {
    if (on === !!csm) return;
    if (on) {
      csm = new CSM({ camera, parent: scene, cascades: 2, maxFar: 55, mode: 'practical', shadowMapSize: 2048, lightDirection: sun.position.clone().normalize().negate(), lightMargin: 40, shadowBias: -0.0004 });
      csm.fade = true;
      for (const l of csm.lights) { l.shadow.radius = 1.6; l.shadow.normalBias = 0.025; }
      sun.visible = false;
      csm.updateFrustums();
      adopt();
    } else {
      csm!.remove();
      for (const l of csm!.lights) l.shadow.dispose();
      csm = null;
      for (const [m, { hook, key }] of done) {
        m.onBeforeCompile = hook; m.customProgramCacheKey = key;
        delete m.defines?.USE_CSM; delete m.defines?.CSM_CASCADES; delete m.defines?.CSM_FADE;
        m.needsUpdate = true;
      }
      done.clear();
      sun.visible = true;
    }
  }

  return {
    set, adopt,
    on: () => !!csm,
    /** The lens changed: the slices of the view have to be worked out again. */
    reshape: () => csm?.updateFrustums(),
    /** The cascades are the sun: they take its colour, strength and direction each frame. */
    update() {
      if (!csm) return;
      csm.lightDirection.copy(sun.position).normalize().negate();
      for (const l of csm.lights) { l.color.copy(sun.color); l.intensity = sun.intensity; }
      camera.updateMatrixWorld();
      csm.update();
    },
  };
}
