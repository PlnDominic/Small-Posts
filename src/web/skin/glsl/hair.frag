// Short hair as stacked shells: each shell keeps only the strands that reach that high.
in vec3 vRest; in vec3 vWorld; in vec3 vNormal; in vec4 vM1; in vec4 vM2; in vec4 vShadow; in float vAo; in float vLen;
uniform float uShell;
uniform vec4 uHair;
uniform vec3 uCurl;        // coil size, waves, density
uniform vec3 uHairColor;
uniform float uNoBrow;     // 1 when the brows are painted instead
out vec4 fragColor;
void main() {
  float scalp = vM1.w * step(0.00001, uHair.x), brow = vM1.z * (1.0 - uNoBrow);
  float face = max(vM2.x * step(0.00001, uHair.y), max(vM2.y * step(0.00001, uHair.z), vM2.z * step(0.00001, uHair.w)));
  float cover = max(scalp, max(face * 0.75, brow * 0.9));
  if (cover < 0.12 || vLen <= 0.0) discard;
  // coils: the strand wanders sideways as it rises
  vec3 p = vRest;
  float lift = uShell * vLen;
  p += 0.0016 * uCurl.x * vec3(sin(lift * 1500.0 + p.y * 700.0), cos(lift * 1300.0 + p.z * 600.0), sin(lift * 1700.0 + p.x * 800.0));
  float fine = scalp >= max(face, brow) ? uCurl.z : 1500.0;
  vec3 cell = floor(p * fine);
  float here = hash13(cell);
  float clump = vnoise(vRest * 140.0);
  float reach = cover * (0.45 + 0.55 * hash13(cell + 31.0)) * (0.75 + 0.5 * clump);
  // beards and brows are thinner than the scalp, and every edge breaks up
  float onFace = step(scalp, max(face, brow));
  float longest = max(uHair.y, max(uHair.z, uHair.w));
  float lipHair = vM2.y * step(0.00001, uHair.z);
  float fineHair = max(step(face, brow), step(max(vM2.x, vM2.z), lipHair)); // brows and moustache: short, fine, skin showing through
  float thin = mix(0.9, mix(clamp(0.4 + longest * 60.0, 0.0, 0.85), 0.5, fineHair), onFace);
  float edge = cover + (vnoise(vRest * 420.0) - 0.5) * 0.18 + (vnoise(vRest * 1300.0) - 0.5) * 0.12;
  if (here > smoothstep(0.05, 0.8, edge) * thin || uShell > reach * 1.35) discard;
  vec3 N = normalize(vNormal), V = normalize(uCam - vWorld), L = uSunDir;
  float wave = 1.0 + uCurl.y * 0.9 * sin(length(vRest.xz - vec2(0.0, -0.02)) * 620.0 + vnoise(vRest * 60.0) * 3.0);
  vec3 col = linear(uHairColor) * (0.75 + 0.5 * hash13(cell + 5.0)) * wave;
  float depth = 0.35 + 0.65 * uShell;
  float sh = shadowAt(vShadow, max(dot(N, L), 0.0));
  float wrap = clamp((dot(N, L) + 0.35) / 1.35, 0.0, 1.0);
  vec3 hdr = col * (uSunColor * wrap * sh + mix(uGround, uSky, N.y * 0.5 + 0.5) * vAo + uFill1Color * max(dot(N, uFill1Dir), 0.0) + uFill2Color * max(dot(N, uFill2Dir), 0.0)) * depth;
  hdr += (uSunColor * ggx(N, V, L, 0.5, 0.012) * sh + uFill1Color * ggx(N, V, uFill1Dir, 0.5, 0.012)) * depth * wave * 0.6;
  // drawn see-through toward its edges, so a hairline fades and does not break into dots
  fragColor = vec4(finish(hdr), smoothstep(0.05, 0.75, edge) * mix(1.0, mix(0.82, 0.55, fineHair), onFace));
}
