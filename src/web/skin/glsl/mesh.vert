in vec3 position;
in vec3 normal;
in vec2 uv;
in float ao;
in vec4 m0;
in vec4 m1;
in vec4 m2;
in vec4 m3;
uniform mat4 uViewProj;
uniform mat4 uLightViewProj;
uniform vec4 uPlace;      // x, y, z offset and yaw
uniform float uPart;      // 0 body, 1 eyes, 2 lashes, 3 hair shell
uniform float uBake;      // 1: unwrap into texture space
uniform float uShell;     // 0..1 up a hair shell
uniform vec4 uHair;       // scalp length, beard, mustache, goatee (metres)
uniform float uFade;
uniform vec3 uEyeL;
out vec3 vRest; out vec3 vWorld; out vec3 vNormal; out vec2 vUv; out float vAo;
out vec4 vM0; out vec4 vM1; out vec4 vM2; out vec4 vM3; out vec4 vShadow; out float vLen;
void main() {
  vec3 p = position, n = normalize(normal);
  float len = 0.0;
  if (uPart > 2.5) {
    float sides = mix(1.0, smoothstep(uEyeL.y - 0.01, uEyeL.y + 0.085, position.y), uFade);
    len = max(max(m1.w * uHair.x * sides, m2.x * uHair.y), max(m2.y * uHair.z * 0.55, m2.z * uHair.w));
    len = max(len, m1.z * 0.0007);
    p += n * (0.0004 + len * uShell);
    p.y -= len * uShell * uShell * 0.18;
  } else if (uPart < 0.5) {
    float cloth = smoothstep(0.42, 0.58, m3.x) * 0.007 + smoothstep(0.42, 0.58, m3.y) * 0.011 + smoothstep(0.42, 0.58, m3.z) * 0.002 + smoothstep(0.42, 0.58, m3.w) * 0.013;
    p += n * cloth;
  }
  float c = cos(uPlace.w), s = sin(uPlace.w);
  mat3 turn = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
  vec3 w = turn * p + uPlace.xyz;
  vRest = position; vWorld = w; vNormal = turn * n; vUv = uv; vAo = ao; vM0 = m0; vM1 = m1; vM2 = m2; vM3 = m3; vLen = len;
  vShadow = uLightViewProj * vec4(w, 1.0);
  gl_Position = uBake > 0.5 ? vec4(uv * 2.0 - 1.0, 0.0, 1.0) : uViewProj * vec4(w, 1.0);
}
