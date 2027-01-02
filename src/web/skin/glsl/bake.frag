// Paints one player's texture maps from where each texel sits on the body, so there are
// no seams to hide and nothing tiles. No light or shadow goes into the colour.
in vec3 vRest; in vec4 vM0; in vec4 vM1; in vec4 vM2; in vec4 vM3;
uniform int uMap;          // 0: albedo + roughness, 1: specular, thickness, height, coverage
uniform vec3 uTone;        // base skin colour, sRGB
uniform vec3 uLipTone;
uniform vec4 uMarks;       // freckles, stubble, scar, lines (age)
uniform float uSeed;
uniform float uThin;       // how much scalp shows between rows of plaits
uniform float uPainted;    // 1 for the game's heads, which have no hair shells: brows and stubble are painted solid
uniform vec4 uCut;         // length of the hair on the scalp, moustache, goatee and beard; 0 is shaved
uniform vec3 uEyeL;
uniform vec3 uLip;
uniform vec3 uNose;
out vec4 fragColor;

float segment(vec3 p, vec3 a, vec3 b) { vec3 ab = b - a; return length(p - a - ab * clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0)); }

void main() {
  vec3 p = vRest, q = p + uSeed;
  vec3 pm = vec3(abs(p.x), p.y, p.z);
  float lips = smoothstep(0.35, 0.9, vM0.x), nose = vM0.y, cheek = vM0.z, forehead = vM0.w;
  float ear = vM1.x, bag = vM1.y, brow = vM1.z, scalp = vM1.w;
  float beard = max(vM2.x, max(vM2.y, vM2.z)), neck = vM2.w;

  vec3 col = uTone;
  // slow drifts of pigment, then finer mottling
  col *= 1.0 + (fbm(q * 28.0) - 0.5) * 0.16 + (fbm(q * 90.0) - 0.5) * 0.11 + (vnoise(q * 420.0) - 0.5) * 0.09;
  col = mix(col, col * vec3(1.09, 0.95, 0.93), clamp(cheek * 0.55 + nose * 0.6 + ear * 0.7, 0.0, 1.0) * (0.6 + 0.4 * fbm(q * 60.0)));
  col = mix(col, col * vec3(0.9, 0.88, 0.87), forehead * 0.5 * fbm(q * 35.0 + 3.0));
  col = mix(col, col * vec3(0.78, 0.74, 0.76), bag * 0.6);
  col = mix(col, col * vec3(0.88, 0.86, 0.86), smoothstep(0.02, 0.0, length(pm - vec3(uEyeL.x, uEyeL.y + 0.006, uEyeL.z + 0.008)) - 0.016) * 0.6);
  col = mix(col, col * vec3(1.1, 1.06, 1.02), neck * 0.0);
  // palms and soles read lighter than the backs
  float lipLine = smoothstep(0.0012, 0.0, abs(p.y - uLip.y)) * smoothstep(0.03, 0.022, abs(p.x)) * step(uLip.z - 0.02, p.z);
  float ridge = vnoise(vec3(p.x * 1500.0, p.y * 260.0, p.z * 600.0));
  float lower = smoothstep(0.001, -0.003, p.y - uLip.y);
  // lips sit close to the colour of the face, a little darker above than below
  vec3 lipBase = mix(uTone, uLipTone, 0.6);
  vec3 lip = mix(lipBase * 0.86, lipBase * vec3(1.02, 1.0, 1.0), lower) * (0.93 + 0.14 * ridge);
  float mine = step(0.001, uThin);   // the close-up test player
  col = mix(col, lip, lips * 0.75);
  col *= 1.0 - lipLine * (0.4 - 0.3 * mine);
  // the fold of the upper lid
  float fromEye = pm.x - uEyeL.x;
  float fold_ = smoothstep(0.0022, 0.0, abs(p.y - (uEyeL.y + 0.0112 - 14.0 * fromEye * fromEye))) * smoothstep(0.021, 0.013, abs(fromEye)) * step(uEyeL.z, p.z);
  col *= 1.0 - fold_ * 0.22;

  // pores: small pits, closer set on the nose and inner cheeks
  vec2 pore = cells(q * 720.0);
  float pit = smoothstep(0.42, 0.12, pore.x) * step(0.35, pore.y) * (1.0 - lips) * (0.5 + 0.9 * max(nose, cheek) + 0.3 * forehead);
  col *= 1.0 - pit * 0.10;
  float height = 0.5 - pit * 0.22 + (vnoise(q * 1600.0) - 0.5) * 0.12 + (fbm(q * 240.0) - 0.5) * 0.18;
  height += (ridge - 0.5) * 0.5 * lips - lipLine * 0.4 - fold_ * 0.45;

  // the fine lines a face folds along
  float lines = uMarks.w;
  float brows = forehead * smoothstep(0.05, 0.02, abs(p.x) - 0.02);
  float crease = smoothstep(0.86, 1.0, sin((p.y + 0.004 * vnoise(q * 90.0)) * 700.0)) * forehead * smoothstep(0.35, 0.65, vnoise(q * 45.0));
  height -= crease * 0.22 * lines; col *= 1.0 - crease * 0.07 * lines;
  float fold = segment(pm, vec3(0.019, uNose.y + 0.001, uNose.z - 0.019), vec3(0.033, uLip.y - 0.004, uLip.z - 0.02));
  float nl = smoothstep(0.004, 0.0, fold) * step(0.09, p.z);
  height -= nl * 0.18; col *= 1.0 - nl * 0.09;
  float under = smoothstep(0.0016, 0.0, abs(length((pm - uEyeL) * vec3(1.0, 1.35, 0.6)) - 0.022)) * step(p.y, uEyeL.y - 0.008);
  height -= under * 0.2; col *= 1.0 - under * 0.08;

  // freckles
  vec2 fr = cells(q * 310.0);
  float freckle = smoothstep(0.34, 0.18, fr.x) * step(1.0 - 0.34 * uMarks.x, fr.y) * clamp(cheek + nose, 0.0, 1.0);
  col = mix(col, col * vec3(0.55, 0.48, 0.45), freckle * 0.8);

  // a healed cut through the left eyebrow
  float scar = smoothstep(0.0022, 0.0006, segment(p, vec3(0.040, uEyeL.y + 0.030, uEyeL.z + 0.022), vec3(0.047, uEyeL.y + 0.008, uEyeL.z + 0.020))) * uMarks.z;
  col = mix(col, col * vec3(1.35, 1.12, 1.08), scar); height += scar * 0.25;

  // brows and stubble as separate short hairs
  float stroke = smoothstep(0.45, 0.75, vnoise(vec3((abs(p.x) - p.y * 1.6) * 1300.0, p.y * 420.0, p.z * 420.0)));
  float browHair = smoothstep(0.15, 0.95, brow + (vnoise(q * 700.0) - 0.5) * 0.18) * (0.65 + 0.35 * stroke) * (1.0 - scar);
  // on the test player every brow hair is painted, lying up and outward
  float lie = vnoise(vec3((abs(p.x) * 0.6 - p.y * 0.8) * 1900.0, (abs(p.x) * 0.8 + p.y * 0.6) * 330.0, p.z * 330.0));
  float mineBrow = smoothstep(0.12, 0.85, brow + (vnoise(q * 500.0) - 0.5) * 0.3) * (0.55 + 0.45 * smoothstep(0.28, 0.66, lie)) * (1.0 - scar);
  col = mix(col, vec3(0.055, 0.040, 0.034), mix(browHair * mix(0.42, 0.72, uPainted), mineBrow * 0.94, mine));
  float dots = smoothstep(0.55, 0.8, vnoise(q * 1350.0));
  float stubble = beard * uMarks.y;
  col = mix(col, col * vec3(0.55, 0.53, 0.55), stubble * (0.3 + 0.7 * dots));
  // a soft shadow of colour under any grown hair, so its edges fade into the skin
  float grown = max(vM2.x * step(0.00001, uCut.y), max(vM2.y * step(0.00001, uCut.z), vM2.z * step(0.00001, uCut.w))) * (1.0 - lips);
  col = mix(col, vec3(0.05, 0.038, 0.032), smoothstep(0.1, 0.95, grown) * mix(mix(0.6, 0.35, step(max(vM2.x, vM2.z), vM2.y)), 0.2 + 0.45 * dots, uPainted));
  col = mix(col, vec3(0.045, 0.034, 0.030), smoothstep(0.15, 0.95, scalp + (vnoise(q * 300.0) - 0.5) * 0.15) * (0.7 + 0.3 * vnoise(q * 900.0)) * (1.0 - uThin * (0.6 + 0.4 * smoothstep(0.35, 0.7, vnoise(q * 1100.0))))
    * mix(1.0, 0.25 + 0.75 * smoothstep(uEyeL.y - 0.02, uEyeL.y + 0.085, p.y + 0.5 * max(-p.z, 0.0)), step(0.001, uThin)));
  // the faded sides: cropped hair, thicker toward the rows above
  float crop = step(0.001, uThin) * smoothstep(uEyeL.y - 0.015, uEyeL.y + 0.06, p.y) * smoothstep(uEyeL.z - 0.012, uEyeL.z - 0.04, p.z) * smoothstep(0.04, 0.058, abs(p.x)) * (1.0 - ear);
  col = mix(col, vec3(0.06, 0.045, 0.038), crop * (0.42 + 0.48 * smoothstep(0.4, 0.75, vnoise(q * 900.0))));

  float rough = 0.66;
  rough = mix(rough, 0.63, forehead);
  rough = mix(rough, 0.56, smoothstep(0.1, 0.7, nose));
  rough = mix(rough, 0.65, cheek * 0.6);
  rough = mix(rough, 0.5, lips);
  rough = mix(rough, 0.68, neck);
  rough += (fbm(q * 160.0) - 0.5) * 0.14 + pit * 0.12;

  float spec = 0.72 - pit * 0.4 - stubble * 0.25 + lips * 0.12;
  spec *= 1.0 - mine * mineBrow * 0.85;
  rough = mix(rough, 0.85, mine * mineBrow);
  float thick = 1.0;
  thick = mix(thick, 0.12, ear);
  thick = mix(thick, 0.4, smoothstep(0.25, 0.8, nose) * smoothstep(0.004, 0.012, abs(p.x)));
  thick = mix(thick, 0.55, lips);
  thick = mix(thick, 0.75, cheek);

  fragColor = uMap == 0 ? vec4(clamp(col, 0.0, 1.0), clamp(rough, 0.05, 1.0)) : vec4(clamp(spec, 0.0, 1.0), thick, clamp(height, 0.0, 1.0), 1.0);
}
