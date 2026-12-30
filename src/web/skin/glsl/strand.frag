in vec3 vRest; in vec3 vWorld; in vec3 vNormal; in float vAlong; in vec4 vShadow;
uniform vec3 uHairColor;
out vec4 fragColor;
void main() {
  float grain = vnoise(vRest * vec3(1900.0, 900.0, 1900.0));
  vec3 N = normalize(normalize(vNormal) + (hash33(floor(vRest * 1400.0)) - 0.5) * 0.9);
  vec3 V = normalize(uCam - vWorld), L = uSunDir;
  float sh = shadowAt(vShadow, max(dot(N, L), 0.0));
  vec3 col = linear(uHairColor) * (0.6 + 0.8 * grain);
  float depth = 0.45 + 0.55 * smoothstep(0.0, 0.5, vAlong);
  float wrap = clamp((dot(N, L) + 0.35) / 1.35, 0.0, 1.0);
  vec3 hdr = col * (uSunColor * wrap * sh + mix(uGround, uSky, N.y * 0.5 + 0.5) + uFill1Color * max(dot(N, uFill1Dir), 0.0) + uFill2Color * max(dot(N, uFill2Dir), 0.0)) * depth;
  hdr += (uSunColor * ggx(N, V, L, 0.45, 0.012) * sh + uFill1Color * ggx(N, V, uFill1Dir, 0.45, 0.012)) * grain * depth;
  fragColor = vec4(finish(hdr), 1.0);
}
