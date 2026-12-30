# Small Poles

Ghanaian street football for the phone browser: two small pipe goals with nets, no keeper, no referee. One to five a side against the computer, on a community park, a school park or astro turf, by day or night. Play it with the phone held sideways.

## Run it
Needs Node.js 22.

```
npm install
npm run dev          # local play
npm test             # game rules tests
npm run build        # web build in dist/ (what Vercel runs)
npm run build:single # one HTML file in dist-single/
```

No environment variables.

## Layout
- `src/game/` the simulation and house rules, with no browser code (reusable in React Native)
- `src/web/` 3D street (Three.js, in `three/`), flat fallback, touch and keyboard controls, synthesised sound
- `docs/GAME-DESIGN.md` the design and what comes next

Human base mesh, body shapes and skin weights come from [MakeHuman](https://github.com/makehumancommunity/makehuman) assets, released as CC0.

Player movement (idle, walk, jog, run, kick, cartwheel, backflip, jump) is recorded motion from the CMU Graphics Lab Motion
Capture Database (mocap.cs.cmu.edu), in cgspeed's BVH conversion, free for research and commercial
use; see `scripts/build-motion.mjs`. The database was created with funding from NSF EIA-0196217.

Ball, post and tackle sounds are from [Kenney](https://www.kenney.nl) "Impact Sounds", released CC0.
The crowd, drum and whistle are synthesised in `src/web/audio.ts`.

Developed by: [Ecstasy Technologies](https://www.ecstasytechnologies.com)
