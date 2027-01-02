# Skin and face system (stage 1)

Original players in a test scene: `/skin.html` on the web build. No real person's face, photo
or likeness is used, and nothing comes from NBA 2K.

## Pieces
- `scripts/build-skin.mjs <makehuman clone>`: head and body shapes (MakeHuman, CC0), five faces from
  its shape targets, smoothed once (Catmull-Clark), twists and locks, baked occlusion. Writes `public/skin/`.
- `src/web/skin/glsl/`: the shaders. `bake.frag` paints each player's maps on the device
  (albedo + roughness; specular, thickness, height). `skin.frag` does bumped normals, softened red
  light under the skin, light through ears and nose, two lobes of shine, sweat film, drops and runs.
  `hair.frag` is shell hair; `strand.*` draws twists and locks.
- `src/web/skin/scene.json`: players, seven lights plus side and shade, scatter settings, quality levels.
- `src/web/skin/viewer.ts`: the page. `render.py` draws the same shaders offline for review pictures
  (Python with moderngl, numpy and pillow; software OpenGL).

## Quality levels
| Level | Mesh | Maps | Hair shells | Shadows | Scatter and micro detail |
|---|---|---|---|---|---|
| High | smoothed | 2048 | 36 | 2048 | yes |
| Medium | smoothed | 1024 | 14 | 1024 | yes |
| Low | base | 512 | 6 | none | no |

## Not yet
Blinking and expressions (stage 3), use in matches (stage 2), eyelids and lips still look stylised,
hairlines are hard edged, no photographic texture detail. MakeHuman's CC0 skin photographs are on a
host this build machine cannot reach; dropping them in would be the next step up.

## Scanning a real person (needs a person and written consent first)
About 60 sharp photos around the head (three heights) in flat light, plus front, both profiles and
three-quarter references with a neutral face; written consent stating use in a public game and the
right to withdraw. Then photogrammetry, retopology onto this mesh so the UVs match, texture
projection, and baking of normal, occlusion, height and colour with lighting removed.

## Face pass (30th December 2026)

- Mouths: MakeHuman's shapes move a lip only a few millimetres, so `lipHeight` in `scripts/build-skin.mjs` presses the lips to a natural height, per player. Lip colour sits closer to the face.
- Eyes opened, with a painted lid crease; foreheads and heads shortened; each player has his own amounts (`FIT`).
- Hair: edges are drawn see-through instead of breaking into dots, brows and moustaches are solid and meet in the middle.
- Dry skin is less shiny, so sweat makes the difference.
- Boots over every foot, in the test scene (`boots`) and in the game's figures (`scripts/build-people.mjs`).
- Still short of photo real: the same limits as above apply. Compare with `review/skin/faces-before-after.jpg` in the project folder.

## In the game (30th December 2026)

- `public/faces/`: one head per face (coarse mesh above the collar, eyes, beard with see-through edges) and its 1024px colour map, about 1.2 MB in all. Built by `scripts/build-skin.mjs` and `src/web/skin/render.py` (job `{"game": [ids]}`).
- `src/web/three/faces.ts` fetches them after a match starts or when the squad is opened, never at first load, and shows them in replays, celebrations and the squad screen (High, or Auto while the phone keeps up). Normal play keeps the light heads.
- The player's chosen face picks the head, the chosen skin tone tints it, and the chosen hairstyle stays.
- These heads use the game's ordinary lighting, not the test scene's skin shader. The single-file copy has no head files and keeps the light heads.

## Expressions

Each game head carries four shapes made from MakeHuman's CC0 expression units (`EXPRESSIONS` in
`scripts/build-skin.mjs`): blink, shout, grin and dismay, with teeth, tongue and a dark throat for the
open mouth. In replays and on the squad screen the players blink. After the goal (and its replay) the
camera goes to the scorer, who does one of four celebrations (arms up, cartwheel, backflip, jumps;
the last three recorded, CMU takes 49_07, 88_01 and 49_02), whose side shouts and grins while the other side looks down.

## Close-up test player (2nd January 2027)

`/skin.html` opens on a sixth player, made to see how near a phone can get to a console close-up:
heavier muscle, cornrows (`cornrows` in `scripts/build-skin.mjs`), moustache and goatee, match
sweat, and a sleeveless mesh kit with a number (its own kit weights, `sleeveless`). Original face,
no real person. It is on this page only: no head is built for the game from it.

It also opens from team selection in the game (`src/web/closeup.ts`: My squad and Pick your six),
for looking at only; he is not one of the squad and the single-file build leaves him out.

Cost on Medium quality is roughly 470,000 triangles for one still picture (mesh, shadow pass,
hair shells, plaits), drawn only when something changes. That suits a still close-up such as team
selection. It is far too heavy to animate for every player in a match.

## Nii's look for everyone (2nd January 2027)

**In matches and on the squad screen** every player is built from Nii's shape and skin instead of the
older light heads. `scripts/athlete.mjs` (run by `scripts/build-skin.mjs`) writes
`src/web/three/athlete/figure.json`: the sleeveless figure, a far level of detail, the seventeen
faces and the four expressions. `render.py` (job `{"athlete": true}`) paints `skin.jpg`.
`src/web/three/athlete.ts` loads them after the match starts and grows the hair. The `public/faces`
heads above are no longer loaded by the game.

**Up close** works for anyone in the squad ("See ... up close" in My squad and Pick your six). It is
the same renderer and the same figure as Nii, with the player's own face (`public/skin/faces.*`,
the differences from Nii's head), skin tone, hair, beard, number and kit colours. Their eyebrows and
hair are drawn by rule, not strand by strand as Nii's cornrows are.
