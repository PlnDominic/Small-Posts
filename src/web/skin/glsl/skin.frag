in vec3 vRest; in vec3 vWorld; in vec3 vNormal; in vec2 vUv; in float vAo;
in vec4 vM0; in vec4 vM1; in vec4 vM2; in vec4 vM3; in vec4 vShadow;
uniform float uPart;
uniform sampler2D uAlbedo;
uniform sampler2D uData;
uniform vec4 uSss;        // radius, intensity, transmission, specular
uniform vec3 uSssColor;
uniform float uThickness;
uniform float uSweat;     // 0 dry .. 1 exhausted
uniform float uTime;
uniform vec3 uKit1; uniform vec3 uKit2; uniform vec3 uKit3; uniform vec3 uKit4;
uniform vec3 uEyeL; uniform vec3 uEyeR; uniform vec3 uIris;
uniform float uStyle;     // 0: plain kit, 1: sleeveless with blended colours and a number
uniform float uNumber;
uniform float uNumberY;
uniform float uGloss;     // oil on the skin
uniform vec3 uTri1; uniform vec3 uTri2; // the two colours of the triangles on the vest
out vec4 fragColor;

/* tilt a normal by the slope of a height seen across neighbouring pixels */
vec3 bump(vec3 N, float h, float amount) {
  vec3 dx = dFdx(vWorld), dy = dFdy(vWorld);
  vec3 r1 = cross(dy, N), r2 = cross(N, dx);
  float det = dot(dx, r1);
  vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * N - grad * amount);
}

/* beads of water: returns how much of this point is inside one, and its bulge */
vec2 beads(vec3 p, float scale, float share) {
  vec3 q = p * scale;
  vec3 i = floor(q), f = fract(q);
  vec2 best = vec2(0.0);
  for (int x = 0; x <= 1; x++) for (int y = 0; y <= 1; y++) for (int z = 0; z <= 1; z++) {
    vec3 g = i + vec3(float(x), float(y), float(z)) - step(f, vec3(0.5));
    vec3 o = hash33(g);
    if (hash13(g + 17.0) > share) continue;
    float r = 0.16 + 0.24 * o.x;
    vec3 d = q - (g + 0.25 + o * 0.5); d.y *= 0.82;
    float k = length(d) / r;
    if (k < 1.0) best = vec2(1.0, sqrt(1.0 - k * k) * r);
  }
  return best;
}

/* a rounded digit built of seven bars: distance to the nearest lit one */
float digit(vec2 p, int n) {
  int lit[10] = int[10](63, 6, 91, 79, 102, 109, 125, 7, 127, 111);
  float d = 1.0;
  for (int i = 0; i < 7; i++) {
    if ((lit[n] & (1 << i)) == 0) continue;
    vec2 c = i == 0 ? vec2(0.0, 1.0) : i == 1 ? vec2(1.0, 0.5) : i == 2 ? vec2(1.0, -0.5) : i == 3 ? vec2(0.0, -1.0) : i == 4 ? vec2(-1.0, -0.5) : i == 5 ? vec2(-1.0, 0.5) : vec2(0.0);
    vec2 h = i == 0 || i == 3 || i == 6 ? vec2(1.0, 0.0) : vec2(0.0, 0.5);
    vec2 a = (p / vec2(0.026, 0.044)) - c;
    d = min(d, length((a - clamp(a, -h, h)) * vec2(0.026, 0.044)));
  }
  return d;
}

void main() {
  vec3 V = normalize(uCam - vWorld);
  vec3 Ng = normalize(vNormal);
  if (dot(Ng, V) < -0.2) Ng = -Ng;
  vec3 L = uSunDir;
  float ao = mix(1.0, vAo, 0.92);

  if (uPart > 1.5) {                       // lashes
    if (uStyle > 0.5) {                    // the test player: separate curved hairs on the upper lid only
      if (vRest.y < uEyeL.y - 0.0004 || fract((abs(vRest.x) + vRest.y * 0.45) * 1250.0 + hash13(floor(vRest * 700.0)) * 0.3) > 0.74) discard;
      fragColor = vec4(finish(vec3(0.004, 0.003, 0.003) * (uSky + uSunColor * 0.3)), 1.0); return;
    }
    if (hash13(floor(vRest * 2600.0)) > (vRest.y > uEyeL.y ? 0.2 : 0.04)) discard;
    fragColor = vec4(finish(vec3(0.006, 0.005, 0.005) * (uSky + uSunColor * 0.3)), 1.0); return;
  }
  if (uPart > 0.5) {                       // eyes
    vec3 c = vRest.x > 0.0 ? uEyeL : uEyeR;
    vec3 d = normalize(vRest - c);
    float a = acos(clamp(d.z, -1.0, 1.0));
    float ang = atan(d.y, d.x);
    vec3 white = linear(vec3(0.74, 0.68, 0.64));
    white = mix(white, linear(vec3(0.6, 0.4, 0.34)), smoothstep(0.55, 1.1, a) * 0.7 + smoothstep(0.7, 1.0, vnoise(vRest * 1400.0)) * 0.15);
    vec3 iris = linear(uIris) * (0.6 + 0.9 * vnoise(vec3(ang * 14.0, a * 9.0, 1.0)));
    iris = mix(iris, iris * 0.25, smoothstep(0.36, 0.46, a));
    iris = mix(vec3(0.002), iris, smoothstep(0.14, 0.19, a));
    vec3 col = mix(iris, white, smoothstep(0.43, 0.50, a));
    float glint = 0.0;
    float deep = 0.45;
    if (uStyle > 0.5) {
      // a dimmer white, a wider iris with a dark rim and fibres, the lid's shadow and one catch of light
      white = linear(vec3(0.62, 0.53, 0.50));
      white = mix(white, linear(vec3(0.42, 0.28, 0.24)), smoothstep(0.5, 1.0, a) * 0.8 + smoothstep(0.65, 1.0, vnoise(vRest * 1700.0)) * 0.18);
      vec3 brown = linear(uIris) * (0.55 + 1.1 * vnoise(vec3(ang * 22.0, a * 5.0, 2.0)) + 0.5 * smoothstep(0.0, -1.6, sin(ang)) * smoothstep(0.17, 0.3, a));
      brown = mix(brown, brown * 0.18, smoothstep(0.37, 0.47, a));
      brown = mix(vec3(0.001), brown, smoothstep(0.15, 0.19, a));
      col = mix(brown, white, smoothstep(0.45, 0.53, a));
      deep = 0.2;
    }
    vec3 N = normalize(Ng + d * 0.8);
    float lid = mix(deep, 1.0, smoothstep(0.0075, -0.0015, vRest.y - c.y)) * ao;
    if (uStyle > 0.5) glint = pow(max(dot(reflect(-V, N), normalize(vec3(-0.28, 0.3, 0.91))), 0.0), 900.0) * 2.2;
    float sh = shadowAt(vShadow, max(dot(N, L), 0.0));
    vec3 hdr = col * (uSunColor * max(dot(N, L), 0.0) * sh * 0.8 + mix(uGround, uSky, N.y * 0.5 + 0.5) + uFill1Color * max(dot(N, uFill1Dir), 0.0) + uFill2Color * max(dot(N, uFill2Dir), 0.0)) * lid;
    hdr += (uSunColor * ggx(N, V, L, 0.08, 0.02) * sh + uFill1Color * ggx(N, V, uFill1Dir, 0.1, 0.02) + uSky * 0.05 * smoothstep(0.1, 0.7, reflect(-V, N).y)) * lid;
    fragColor = vec4(finish(hdr + glint * mix(0.5, 1.0, lid)), 1.0); return;
  }

  // ---- cloth ----
  float jersey = step(0.5, vM3.x), shorts = step(0.5, vM3.y), sock = step(0.5, vM3.z), boot = step(0.5, vM3.w);
  float cloth = max(max(jersey, shorts), max(sock, boot));
  if (cloth > 0.5) {
    vec3 col = boot > 0.5 ? uKit4 : shorts > 0.5 ? uKit2 : jersey > 0.5 ? uKit1 : uKit3;
    col = linear(col);
    if (uStyle > 0.5 && jersey > 0.5) {
      // a printed mosaic of small triangles, thick at the hem and thinning upward, with no band or stripe
      vec2 g = vec2(vRest.x + 0.35 * vRest.z, vRest.y) / vec2(0.034, 0.030);
      g.x += 0.5 * floor(g.y);
      vec2 tri = floor(g), in_ = fract(g);
      float id = hash13(vec3(tri, step(in_.x, in_.y)));
      float low = smoothstep(1.40, 1.04, vRest.y);
      if (id < low * low * 0.9) col = linear(hash13(vec3(tri.yx, 5.0 + step(in_.x, in_.y))) < 0.68 ? uTri1 : uTri2);
      vec2 at = vec2(vRest.x, vRest.y - uNumberY);
      float d = digit(at, int(uNumber));
      float front = smoothstep(0.15, 0.4, normalize(vNormal).z);
      col = mix(col, linear(uKit2), front * smoothstep(0.0125, 0.0118, d));
      col = mix(col, linear(vec3(0.94, 0.92, 0.87)), front * smoothstep(0.0095, 0.0088, d));
    }
    float weave = vnoise(vRest * 900.0);
    col *= 0.9 + 0.2 * weave;
    // the neck and sleeve edges, stitched in the second colour
    col = mix(col, linear(uKit2), jersey * step(vM3.x, 0.62));
    // the little holes of match cloth
    float holes = 0.0;
    if (uStyle > 0.5 && jersey + shorts > 0.5) {
      vec2 g = vec2(vRest.x + vRest.z, vRest.y) * 300.0;
      g.x += step(0.5, fract(g.y * 0.5)) * 0.5;
      float size = fwidth(g.x) + fwidth(g.y);
      holes = smoothstep(0.34, 0.16, length(fract(g) - 0.5)) * (1.0 - smoothstep(0.35, 0.9, size));
      col *= 1.0 - holes * 0.45;
    }
    float damp = smoothstep(0.35, 0.9, uSweat) * jersey * smoothstep(0.45, 0.65, fbm(vRest * 9.0) + 0.3 * smoothstep(0.06, 0.0, abs(vRest.x)) + 0.25 * smoothstep(1.25, 1.45, vRest.y));
    col *= 1.0 - damp * 0.35;
    vec3 N = boot > 0.5 ? Ng : bump(Ng, fbm(vRest * 26.0), 0.006);
    float nl = max(dot(N, L), 0.0), sh = shadowAt(vShadow, nl);
    float r = boot > 0.5 ? 0.35 : mix(0.85, 0.6, uStyle);
    vec3 hdr = col * (uSunColor * nl * sh + mix(uGround, uSky, N.y * 0.5 + 0.5) * ao + uFill1Color * max(dot(N, uFill1Dir), 0.0) + uFill2Color * max(dot(N, uFill2Dir), 0.0));
    hdr += uSunColor * ggx(N, V, L, r, 0.03) * sh * 0.5;
    fragColor = vec4(finish(hdr), 1.0); return;
  }

  // ---- skin ----
  vec4 A = texture(uAlbedo, vUv), D = texture(uData, vUv);
  vec3 albedo = linear(A.rgb);
  float rough = A.a, specMask = D.r, thick = D.g * uThickness;
  float forehead = vM0.w, nose = smoothstep(0.1, 0.7, vM0.y), cheek = vM0.z, neck = vM2.w;
  float dist = length(uCam - vWorld);
  float near = uHigh * (1.0 - smoothstep(0.9, 2.2, dist));
  float h = D.b * 0.00055;
  if (near > 0.0) h += near * ((vnoise(vRest * 2300.0) - 0.5) * 0.00009 + (vnoise(vRest * 1100.0 + 9.0) - 0.5) * 0.00012);
  vec3 Nd = bump(Ng, h, 1.0);

  // ---- sweat ----
  float water = 0.0, film = 0.0;
  vec3 Nw = Nd;
  if (uSweat > 0.001 && vM1.w < 0.7) {
    float temple = forehead > 0.01 ? 0.0 : smoothstep(0.05, 0.065, abs(vRest.x)) * step(uEyeL.y - 0.01, vRest.y) * step(vRest.y, uEyeL.y + 0.05);
    float lipTop = smoothstep(0.012, 0.0, abs(vRest.y - uEyeL.y + 0.058)) * step(abs(vRest.x), 0.025) * step(uEyeL.z - 0.02, vRest.z);
    float body = step(vRest.y, 1.45);
    float zone = clamp(forehead * 1.2 + nose * 0.9 + cheek * 0.45 + temple + lipTop + neck * 0.75 + body * 0.35 + 0.12, 0.0, 1.0);
    float patchy = fbm(vRest * 55.0);
    film = zone * smoothstep(0.08, 0.55, uSweat) * smoothstep(0.62 - 0.4 * uSweat, 0.78 - 0.3 * uSweat, patchy + zone * 0.12);
    float share = zone * smoothstep(0.38, 1.0, uSweat) * 0.55;
    if (share > 0.01) {
      vec2 a = beads(vRest, 250.0, share), b = beads(vRest + 3.1, 470.0, share * 1.2);
      water = max(a.x, b.x);
      float bulge = a.y / 250.0 + b.y / 470.0;
      // runs: a few beads break loose and slide, leaving a wet line behind
      vec2 col = floor(vec2(vRest.x, vRest.z) * 150.0);
      float pick = hash13(vec3(col, 4.0));
      if (pick < zone * smoothstep(0.6, 1.0, uSweat) * 0.4) {
        vec2 off = fract(vec2(vRest.x, vRest.z) * 150.0) - 0.5;
        float wob = 0.12 * sin(vRest.y * 700.0 + pick * 90.0);
        float across = smoothstep(0.2, 0.05, abs(off.x + wob));
        float phase = fract(vRest.y * 9.0 + uTime * (0.03 + 0.04 * hash13(vec3(col, 9.0))) + pick * 13.0);
        float tail = smoothstep(0.55, 0.0, phase) * across;
        float head = smoothstep(0.07, 0.0, phase) * across;
        water = max(water, max(tail * 0.6, head)); bulge += (tail * 0.25 + head) * 0.0007; film = max(film, tail);
      }
      if (water > 0.0) Nw = bump(Nd, bulge, 0.9);
    }
    rough = mix(rough, 0.24, film * 0.85);
    albedo *= 1.0 - film * 0.07;
  }

  // the partings between plaits are matt, or a rim light turns them silver
  specMask *= 1.0 - vM1.w * 0.8 * step(0.001, uGloss);
  rough = mix(rough, 0.8, vM1.w * step(0.001, uGloss));
  rough *= 1.0 - uGloss * 0.24;
  specMask *= 1.0 + uGloss * 0.25;

  // ---- light: red travels furthest under the skin, so it sees a softer surface ----
  float sss = uSss.y * uHigh;
  vec3 wrap = vec3(0.42, 0.20, 0.10) * uSss.x * uSss.y;
  vec3 Nr = normalize(mix(Ng, Nd, 0.3)), Ngr = normalize(mix(Ng, Nd, 0.65));
  if (uHigh < 0.5) { Nr = Nd; Ngr = Nd; }
  float nl = dot(Ng, L);
  float sh = shadowAt(vShadow, max(nl, 0.0));
  vec3 lit = vec3(dot(Nr, L), dot(Ngr, L), dot(Nd, L));
  vec3 diff = clamp((lit + wrap) / (1.0 + wrap), 0.0, 1.0);
  vec3 shc = mix(vec3(sh), pow(vec3(sh), vec3(0.72, 1.0, 1.15)), sss);
  vec3 band = uSssColor * smoothstep(-0.2, 0.12, nl) * smoothstep(0.5, 0.12, nl) * 0.06 * sss;
  vec3 direct = uSunColor * (diff + band) * shc;
  direct += uFill1Color * clamp((vec3(dot(Nr, uFill1Dir), dot(Ngr, uFill1Dir), dot(Nd, uFill1Dir)) + wrap) / (1.0 + wrap), 0.0, 1.0);
  direct += uFill2Color * clamp((vec3(dot(Nr, uFill2Dir), dot(Ngr, uFill2Dir), dot(Nd, uFill2Dir)) + wrap) / (1.0 + wrap), 0.0, 1.0);
  vec3 amb = mix(uGround, uSky, Nd.y * 0.5 + 0.5) * mix(vec3(ao), pow(vec3(ao), vec3(0.75, 1.0, 1.1)), sss);
  vec3 hdr = albedo * (direct * mix(1.0, ao, 0.35) + amb);

  // light coming through thin parts
  float back = pow(clamp(dot(V, -normalize(L + Ng * 0.3)), 0.0, 1.0), 3.0) * 0.8 + clamp(-nl, 0.0, 1.0) * 0.25;
  hdr += uSssColor * sqrt(albedo) * uSunColor * back * (1.0 - clamp(thick, 0.0, 1.0)) * uSss.z * uHigh * 0.55;

  // two lobes of shine: a broad one from the skin, a tight one from its oil
  float f0 = 0.028 * specMask * uSss.w;
  vec3 spec = uSunColor * sh * mix(ggx(Nd, V, L, rough, f0), ggx(Nd, V, L, rough * 0.62, f0), 0.2);
  spec += uFill1Color * ggx(Nd, V, uFill1Dir, rough, f0) + uFill2Color * ggx(Nd, V, uFill2Dir, rough, f0);
  float fres = pow(1.0 - clamp(dot(Nd, V), 0.0, 1.0), 4.0);
  spec += mix(uGround, uSky, reflect(-V, Nd).y * 0.5 + 0.5) * (0.012 + 0.09 * fres) * specMask * (1.0 - rough) * ao * ao;
  spec *= 1.0 - smoothstep(0.05, 0.6, vM1.w) * 0.9 * step(0.001, uGloss);
  hdr += spec * mix(1.0, ao, 0.6);

  if (water > 0.0) {                       // water sits on top: small, sharp glints, no coat
    vec3 ws = uSunColor * sh * ggx(Nw, V, L, 0.07, 0.02) + uFill1Color * ggx(Nw, V, uFill1Dir, 0.09, 0.02) + uFill2Color * ggx(Nw, V, uFill2Dir, 0.09, 0.02);
    ws += mix(uGround, uSky, reflect(-V, Nw).y * 0.5 + 0.5) * (0.04 + 0.5 * pow(1.0 - clamp(dot(Nw, V), 0.0, 1.0), 4.0));
    float caustic = clamp(dot(Nw - Nd, -L) * 2.0, 0.0, 1.0);
    hdr += water * (min(ws, vec3(2.5)) * ao + albedo * uSunColor * sh * caustic * 0.5);
    hdr *= 1.0 - water * 0.08;
  }
  fragColor = vec4(finish(hdr), 1.0);
}
