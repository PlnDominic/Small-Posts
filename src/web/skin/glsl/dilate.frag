// Spreads each map past the edges of its UV islands, so filtering never picks up bare texture.
in vec2 vUv;
uniform sampler2D uImage;
uniform sampler2D uCover;
uniform float uTexel;
out vec4 fragColor;
void main() {
  if (texture(uCover, vUv).a > 0.5) { fragColor = texture(uImage, vUv); return; }
  for (int r = 1; r <= 6; r++) for (int k = 0; k < 8; k++) {
    float a = float(k) * 0.7853981;
    vec2 at = vUv + vec2(cos(a), sin(a)) * uTexel * float(r);
    if (texture(uCover, at).a > 0.5) { fragColor = texture(uImage, at); return; }
  }
  fragColor = texture(uImage, vUv);
}
