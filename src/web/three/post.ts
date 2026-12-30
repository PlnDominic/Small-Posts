// Soft focus when asked for, bloom on lit things, then tone mapping, then the colour grade.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';

const grade = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, 1.05);                       // richer colour
      c = (c - 0.5) * 1.07 + 0.5;                      // a little contrast
      c *= mix(vec3(0.97, 0.99, 1.04), vec3(1.02, 1.0, 0.97), smoothstep(0.1, 0.8, l)); // cool shadows, warm light
      c *= 1.0 - 0.18 * smoothstep(0.35, 0.85, distance(vUv, vec2(0.5)));               // vignette
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export function createPost(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }); // used on the top step only
  const composer = new EffectComposer(renderer, target);
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.4, 0.92);
  composer.addPass(new RenderPass(scene, camera));
  // depth of field: replays, celebrations and the squad screen only, never while you play
  const lens = new BokehPass(scene, camera, { focus: 8, aperture: 0.004, maxblur: 0.008 });
  lens.enabled = false;
  // The lens measures distance by drawing the scene again. Haze and dust turn to face the camera
  // only in their own shaders, so in that drawing they stood edge-on and left a line of bright
  // specks down the picture: they sit it out.
  const soften = lens.render.bind(lens);
  lens.render = (...args: Parameters<typeof soften>) => {
    const hidden: THREE.Object3D[] = [];
    scene.traverseVisible((o) => { if (o instanceof THREE.Sprite || o instanceof THREE.Points || o.name === 'Footfall dust' || o.name === 'Contact occlusion') hidden.push(o); });
    hidden.forEach((o) => (o.visible = false));
    soften(...args);
    hidden.forEach((o) => (o.visible = true));
  };
  composer.addPass(lens);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  composer.addPass(new ShaderPass(grade));
  return {
    bloom,
    size(w: number, h: number, ratio: number) { composer.setPixelRatio(ratio); composer.setSize(w, h); },
    /** Keep what is this many metres away sharp and soften the rest, or pass null to switch off. */
    focus(distance: number | null) {
      lens.enabled = distance !== null;
      if (distance === null) return;
      const u = lens.uniforms as Record<string, THREE.IUniform>;
      u.focus.value = distance; u.aspect.value = camera.aspect;
    },
    render: () => composer.render(),
  };
}
