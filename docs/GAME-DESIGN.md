# Small Poles: game design (first version)

**The game in one line:** neighbourhood street football with two tiny goals, played on a phone in short, loud matches.

## Who it is for
People in Ghana (and Ghanaians abroad) who grew up playing small poles, and anyone who likes quick arcade football.

## House rules picked for now
All of them live in `src/game/rules.ts`, so each can be changed in one line.

| Rule | Default |
| --- | --- |
| Players | 3 a side |
| Win | First to 3 |
| Time | Until dark (2 min 30 s of play). Level at dark: next goal wins |
| Keeper | None. Defenders cannot camp in their own goal mouth |
| Referee, offside, fouls | None |
| Ball | Stays on the ground |
| Gutter | Ball in the gutter: the other side kicks it back in |
| Walls | Ball bounces off the other three sides |

## Controls
Stick to run. Shoot (hold for power) and Pass with the ball; Tackle and Switch without it.

## Look and sound
3D, camera on the touchline following the ball, you attacking left to right. All art is made in code with Three.js: laterite pitch, gutter, painted walls and signs, houses with rusted roofs, palms, washing lines, onlookers who cheer, a water seller. No real players, clubs or brands. Sounds are synthesised.

People are rigged meshes with true human proportions, built by `scripts/build-people.mjs` from MakeHuman's base mesh, body shapes and skeleton, all released as CC0 (public domain). Their kits are painted in code and their movement is animated in code.

Realism techniques (from the saved "7 prompts" 3D post): instanced clutter, PBR surfaces, puddle reflections, bloom on signs and bulbs at dark, sunbeams (instead of rain shafts) and a colour grade. On slow phones reflections go first, then bloom and sharpness. Without WebGL the game draws flat.

## Levels
Small boys, Area boys, Big men.

## Next, in order
1. Tune how hard it feels, and how it looks and runs, from real play.
2a. Motion-captured animation and textured faces and cloth, to get closer to console-style players.
2. Your own slang, neighbourhood names, house rules and recorded street voices.
3. Two players on one phone, then the React Native app (`src/game` moves over unchanged; the 3D view can follow with expo-gl; drawing, touch and sound are adapted).
4. The ball owner: the boy who owns the ball picks sides and can end the game.

## Security and store checks
No accounts and no keys in the code. Crash reports are the one thing sent to a server (see Crash reports and privacy below). Security headers are in `vercel.json`. The login and app-store checklists apply when sign-in or a store release is added.

## Screens, learnt from a reference video (29 December 2026)

Own look and art; only the layout ideas carry over.

- Score chip top left with target and clock. Camera and pause top right.
- Large stick bottom left. Shoot, Through and Pass bottom right, thumb sized.
- Mini-map bottom centre. Name tag and ring under the player you control.
- Kicker picker on set pieces. Goal replay with a scorer card and Skip.
- Match setup: tabs, rows that show their current value, ball picker, one big Kick off.

## Graphics

Rigged human meshes, procedural noise, normal and roughness maps, baked ambient occlusion,
computed HDR sky, soft shadows, planar reflections, particles, emissive bloom, colour grading
and changing weather with rain. Approximated: subsurface scattering (warm rim light), volumetric
light and fog (beams and haze banks). Phones skip mirror reflections and mesh subdivision.

## Camera and feel (29 December 2026)

- Camera: close behind the controlled player, facing the goal you attack (replaces the side-on view).
  It turns a little toward the ball, and steps back when the ball is behind you. Stick directions
  follow the camera. A Wide option remains in setup.
- Feel, learnt from how current console football plays (our own code): momentum and turn rate,
  sprint with a full push of the stick, dribbling in touches that run further at a sprint, shot
  power lifts the ball, shots aimed just outside the posts curl back, the ball bounces.

## Latest: side-on again, close (29 December 2026)

Camera is back on the touchline, attacking left to right, at close zoom. This replaces the behind view.

## Taken from the Ghana Football Simulator prompt

In: ratings 1 to 99 that change pace, acceleration, shooting, passing, first touch, tackling,
strength, stamina and keeping; different builds; energy that drains with sprinting; optional keeper
who positions, reads shots, dives, holds or parries; lofted and ground passes; deflections off
bodies; free kick for a foul from behind; drums, crowd murmur, shouts; low replay camera.

Left out for now: Unreal Engine, 11-a-side and formations, referee, offside, cards, throw-ins and
corners, career, manager and tournament modes, online play, voiced commentary, motion capture.

## Small Poles brief (29 December 2026): where the build stands

Built as a web game first (portable rules in src/game), not Unity. Camera stays side-on, left to right.
Named Small Poles (the owner chose, 29 December 2026); the repository keeps its old name. No keeper in the traditional game; optional.

| Stage | Done | Partial | Missing |
|---|---|---|---|
| 1 Core | pitch, teams, goals, movement, ball physics, passing, shooting, scoring | | |
| 2 Characters | 7 hairstyles, face shapes, skin tones, builds, numbers, squad editor, falls, stumbles, side steps, running styles | faces are similar; feet placed by posing, not full inverse kinematics | photo-real faces, mocap, aerial control |
| 3 AI and rules | positioning, pressing, shot blocking, 3 levels | fouls (free kick only) | rules presets, team sizes 1 to 5, goal width, penalty distance, kick-in, golden goal options, 4 levels |
| 4 Environment | houses, walls, signs, crowd, weather, sounds | one location | 5 more locations, kiosks, poles and cables, children |
| 5 Modes | quick match | | free play, challenges, tournament, career |
| 6 Mobile | touch controls, lighter graphics on phones | settings saved only for squad | sprint/skill buttons, graphics levels, 30 fps mode |
| 7 Online | | | all |

Next: stage 3.

## Look pass after the first real-phone recording (29 December 2026)

Seen on the phone: one saturated orange ground with seams and pebbles, a third of the screen empty
sky, boxy houses, flat haze, stiff arms, tiny spectators. Changed: pale sandy ground painted per
pixel with grain, red earth on one side and faded chalk lines; low golden sun with long shadows;
higher camera aimed past the player; narrower pitch so the wall, houses, trees and poles stand
close; textured walls and rusty roofs, leafy trees and palms, washing lines, kiosk, motorbikes;
onlookers on the touchline; relaxed arms. All textures are computed in code, so nothing to license.

## Match settings, parks and movement (29 December 2026)

Rules tab: ready-made sets (traditional small poles, small-sided with keeper, or your own), goal
width, keeper, fouls, 15 foot penalty, goal kick, gutter. Match tab: park, time of
day, opponents (four levels), first-to or golden goal, length, 1 to 5 a side. Settings are kept on
the device and checked when read back.

Play fixes: dribbling by the kerb no longer gives a gutter ball; soft balls come back off the kerb;
restarts are quicker and start on a button press; your player meets a loose ball when you are not
steering; teammates offer a clear pass. Players lean as they speed up and brake, sit lower with the
ball, stand on their toes watching it, and turn in wider arcs at full pace.

Not built from the brief yet: half-time, substitutions, handball, dangerous play, referee.

## Five fixes, first three (29 December 2026)

1. Sideways play: landscape layout, a turn-your-phone screen (with "Play upright"), the camera
   pulls back to show the goal near either end, and an arrow points to the goal when off screen.
2. Balance: defenders shepherd, double up and mark. Computer-bot win rates over 150 matches,
   straight runner / passing player: Small boys 97 / 100, Area boys 41 / 82, Big men 8 / 35,
   Legends 2 / 7.
3. Ball: dribbling is touches on a rolling ball that can run away or be stolen; kicks leave the
   boot after a 0.09 s swing.

## Five fixes, last two (29 December 2026)

4. Players: idle, walk, jog, run and kick are CMU motion capture; builds differ; edges smoothed
   (4 samples, resolution never below 1.25). Slide, fall and celebration are still animated in code.
5. Kick, pass, tackle and post are CC0 recordings; crowd and whistle
   are still synthesised (no real recording with a clear free licence was reachable).

Big men softened. Bot win rates over 150 matches (straight runner / passing player):
Small boys 97 / 100, Area boys 41 / 82, Big men 15 / 48, Legends 2 / 7.


## Screens and settings (29 December 2026)

Home, match setup (Match, Rules), settings (Display, Sound, Controls), squad, pause and full time.
The feel follows racing-game menus in the Need for Speed line (slanted tiles, big condensed italic
capitals, one subject shown close behind the menu, stat bars), with no names, art, fonts or sounds
taken from those games. Settings are saved on the device. `#frame=844x390` pins the game to a phone
size for checking layouts on a computer.

Menus come in a dark and a light theme (Settings, Display, Theme: Auto, Dark or Light; Auto follows
the phone). The match HUD stays dark in both, so it reads over the pitch. The flag stripe was removed.

## Goals and kits (29 December 2026)
Goals are small portable pipe frames with string nets (from the owner's photo): uprights, a crossbar,
short top bars, sloping back legs and a ground frame. A goal counts only through the mouth: between the
posts and under the bar (1.5 m). Shots come off posts and bar, the net holds the ball, and neither ball
nor players pass through the frame. Traditional mode still has no keeper.

Twelve invented kits (src/web/kits.ts), none striped,: you choose yours and theirs (or a surprise each match). A kit
that could be taken for yours, by day, at night or as a map dot, is never given to the other side.

## Ball control and tackling (30 December 2026)
The ball still rolls in touches, but the carrier stays with it: a turn brings a quicker touch and a ball
getting behind or wide is drawn back into stride. It is only lost to an opponent. A tackle is a standing
poke when the ball is close and a slide from further out, turned toward the ball; the ball comes loose
where the foot meets it, a press made while busy is kept for 0.2 s, and a miss costs a short recovery.


## Power meter (30 December 2026)
While Shoot, Pass or Through is held the button glows, a ring outside it fills and a bar above the
buttons shows the power as a percentage, the same reading the kick uses (full at 0.6 s). A pass under
25% is the usual short ball; from there it is struck up to 45% harder; from 80% it is lofted (Lob).

## Graphics features and what each setting runs

| Feature | Where | Fast | Auto, phone | Auto, computer | High |
| --- | --- | --- | --- | --- | --- |
| Procedural street (seeded; a rematch keeps it) | `three/street.ts` | yes | yes | yes | yes |
| Curtain wall glass (Astro turf park) | `street.ts` `tower` | yes | yes | yes | yes |
| Cascaded shadows (2 maps of 2048, three.js CSM) | `three/shadows.ts` | no | no | yes | yes |
| Fresnel water; live mirror only on computers | `three/effects.ts` | gloss | gloss | mirror | mirror on computers |
| Rigid bodies: crates, tyres, cans (own solver) | `three/physics.ts`, `props.ts` | yes | yes | yes | yes |
| Voronoi fracture, cut at load: pots and glass | `three/shatter.ts` | yes | yes | yes | yes |
| Depth of field: replays, celebrations, squad | `three/post.ts` | no | while the phone keeps up | while it keeps up | yes |

Loose things stand behind the goal lines and along the camera's side. They only read the ball, so the
match itself is the same with or without them. A shove needs 2.5 m/s, a break 9 m/s.

Measured with the game's own renderer on a software GPU (844x390), before to after, draw calls per frame:
High 525 to 694, High replay 499 to 1338, Fast 341 to 396, phone Auto 349 to 404, phone Auto replay
336 to 770. JavaScript: 568 kB to 586 kB gzipped. No new packages. Not yet measured on a real phone.

## Places

`Place` in Match setup offers the three parks and five towns (`src/web/three/places.ts`). A town has
its own ground, walls, buildings, plants, boards and daylight. Looked at for them: photographs on
Wikimedia Commons of Nima and High Street (Accra), Kejetia (Kumasi) and village houses. No photograph
of Bibiani was found, so it follows written descriptions of a mining and cocoa town in forest hills.
No photograph is copied into the game, and every shop and brand name is made up. The glass towers
now stand in Accra.

## First match lesson

A player's first "Play now" starts with seven things to do, one at a time, in a real match: run,
sprint, pass, lob, shoot, change player, tackle (`src/game/lesson.ts`, which only watches the match
and sets the ball up). The other side stands until it is their turn to hold the ball. It can be
skipped, and replayed from Settings, Controls.

## Crash reports and privacy

If the game breaks on the live site it posts the error, the version, screen size, browser and match
setup to `api/crash.js` (no name, no squad, no address kept), which stores it in the project's
private Vercel Blob store `small-poles` under `crash/`, until a daily clean-up (`api/tidy.js`) removes them at 90 days. Read them in the Vercel
dashboard under Storage. Players can switch this off (Settings, Controls), and `privacy.html` says
all of this. Copies of the game not on `*.vercel.app` send nothing. This replaces the earlier
position that the game collects nothing.

## Half-time and substitutions

With Half-time on (Match setup, Rules) play stops when half the time is gone. You keep the same ends,
so you still go left to right; the other side kicks off and everyone gets some energy back. The squad
is five, so at 1 to 4 a side there is a bench: change players at the break, or from the pause screen
(it happens at the next stop). The computer changes its most tired man at the break.

## Practice

Home, Game modes (`src/game/practice.ts`): free play (two of you, no clock), spot shooting (8 shots,
further and wider, a man in the way from the fifth), beat your man (goals in 60 seconds) and keep
ball (passes in 45 seconds with one chaser). Best scores are kept on the device.

## Community cup

Home, Game modes (`src/game/tournament.ts`): you and seven invented sides, quarter-final, semi-final
and final. Sides get harder round by round around the level you chose; matches without you are
decided by the side's strength. The draw is kept on the device. Leaving a match early leaves it
unplayed.

## The touchline

`src/game/crowd.ts` says what just happened and to whom. Two in three onlookers are with you. A goal
has one side cheering and the other holding its head; a post, a save or a shot just wide has the
attackers' supporters holding theirs. Your goals roar, theirs draw a groan, near misses an "ooh".
The crowd sounds are still made by the computer and follow the crowd switch.

## Commentary

`src/game/commentary.ts` holds original lines in Ghanaian Pidgin and English for kick-off, goals, own
goals, saves, misses, the post, fouls, the gutter, goal kicks, half time, sudden death and full time.
They show under the pitch, and are read aloud if the device has an English voice of its own
(`src/web/voice.ts`; voices that would send text to a server are not used). There is no Pidgin voice,
so Pidgin is read with an English one. Settings, Sound: Pidgin, English or Off, and spoken on or off.

## Playing a friend

Designed to cost nothing and need no account. The host's phone runs the match (`src/game/sim.ts`);
the friend sends controls and receives snapshots twenty times a second (`src/game/online.ts`), turned
round so both see themselves as the home side. The link is WebRTC, phone to phone (`src/web/link.ts`);
`api/room.js` only swaps the two connection offers under a six-letter code, kept in the private Blob
store. Each side has one person; half time, replays and substitutions are off.

Limits: there is no relay (TURN) server, so some mobile networks will not connect. Adding one (for
example Cloudflare Realtime TURN, free for the first 1,000 GB a month, then $0.05 a GB) needs an
account step and is the owner's decision. Vercel's free Blob allowance (2,000 writes a month) covers
about a thousand matches. The host's screen must stay on and in front.

## Dust on the kits

A fall or a slide marks the parts that touched down (`src/web/three/dirt.ts`), in patches the colour of
the ground (very little on turf). It builds up through the match, stays on through replays and a change
of shirt, goes off with a substitute and starts clean in a new match.

## Special moves

No new buttons. Slide up off Shoot for a chip; slide up off Pass for a skill move (forward at a man lifts
the ball over them, any other way cuts past). With the ball in the air nearby, Shoot reads Head or Volley
and Pass reads Nod on; a press up to half a second early still counts. Keys: U chip, I skill. Computer
players use all of them.

## Penalty shootout

Game modes, two tiles. With a keeper: from the spot, you shoot and then you keep (hold the stick up or
down and press Dive). Open goal: no keeper, from far out, where the strike has to be weighted near half
power. Five kicks each, then one each until it is settled.

## League season

Game modes. You and the seven cup sides each meet once, seven matches, three points for a win (no
draws: next goal wins at dark). The table and fixtures are kept on the phone.
