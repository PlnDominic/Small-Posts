uniform vec3 uCam;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSky;
uniform vec3 uGround;
uniform vec3 uFill1Dir; uniform vec3 uFill1Color;
uniform vec3 uFill2Dir; uniform vec3 uFill2Color;
uniform float uExposure;
uniform sampler2D uShadowMap;
uniform float uShadowTexel;
uniform float uShadows;
uniform float uHigh;

float shadowAt(vec4 s, float ndl) {
  if (uShadows < 0.5) return 1.0;
  vec3 c = s.xyz / s.w * 0.5 + 0.5;
  if (c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0) return 1.0;
  float bias = 0.0006 + 0.0022 * (1.0 - ndl), lit = 0.0;
  for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++)
    lit += step(c.z - bias, texture(uShadowMap, c.xy + vec2(float(x), float(y)) * uShadowTexel * 1.4).r);
  return lit / 25.0;
}
float ggx(vec3 N, vec3 V, vec3 L, float rough, float f0) {
  vec3 H = normalize(V + L);
  float nh = max(dot(N, H), 0.0), nv = max(dot(N, V), 0.02), nl = max(dot(N, L), 0.0), vh = max(dot(V, H), 0.0);
  float a = rough * rough, a2 = a * a;
  float d = a2 / (3.14159 * pow(nh * nh * (a2 - 1.0) + 1.0, 2.0));
  float k = a * 0.5;
  float g = (nl / (nl * (1.0 - k) + k)) * (nv / (nv * (1.0 - k) + k));
  float f = f0 + (1.0 - f0) * pow(1.0 - vh, 5.0);
  return d * g * f / (4.0 * nv + 0.001);
}
vec3 finish(vec3 hdr) {
  // Khronos neutral tone mapping: keeps brown skin the colour it was painted
  vec3 c = hdr * uExposure;
  float low = min(c.r, min(c.g, c.b));
  c -= low < 0.08 ? low - 6.25 * low * low : 0.04;
  float peak = max(c.r, max(c.g, c.b));
  if (peak > 0.76) {
    float fresh = 1.0 - 0.0576 / (peak - 0.52);
    c *= fresh / peak;
    c = mix(c, vec3(fresh), 1.0 - 1.0 / (0.15 * (peak - fresh) + 1.0));
  }
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}
vec3 linear(vec3 srgb) { return pow(srgb, vec3(2.2)); }
