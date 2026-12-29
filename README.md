# Small Poles

Ghanaian street football for the phone browser: two tiny goals, no keeper, no referee. One to five a side against the computer, on a community park, a school park or astro turf, by day or night. Play it with the phone held sideways.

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

Developed by: [Ecstasy Technologies](https://www.ecstasytechnologies.com)
