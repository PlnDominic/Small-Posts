in vec3 position;
in vec3 normal;
in float along;
uniform mat4 uViewProj;
uniform mat4 uLightViewProj;
uniform vec4 uPlace;
out vec3 vRest; out vec3 vWorld; out vec3 vNormal; out float vAlong; out vec4 vShadow;
void main() {
  float c = cos(uPlace.w), s = sin(uPlace.w);
  mat3 turn = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
  vec3 w = turn * position + uPlace.xyz;
  vRest = position; vWorld = w; vNormal = turn * normal; vAlong = along;
  vShadow = uLightViewProj * vec4(w, 1.0);
  gl_Position = uViewProj * vec4(w, 1.0);
}
