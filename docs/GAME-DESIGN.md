# Small Posts: game design (first version)

**The game in one line:** neighbourhood street football with two tiny goals, played on a phone in short, loud matches.

## Who it is for
People in Ghana (and Ghanaians abroad) who grew up playing small posts, and anyone who likes quick arcade football.

## House rules picked for now
All of them live in `src/game/rules.ts`, so each can be changed in one line.

| Rule | Default |
| --- | --- |
| Players | 3 a side |
| Win | First to 3 |
| Time | Until dark (2 min 30 s of play). Level at dark: next goal wins |
| Keeper | None. Defenders cannot camp between their own stones |
| Referee, offside, fouls | None |
| Ball | Stays on the ground |
| Gutter | Ball in the gutter: the other side kicks it back in |
| Walls | Ball bounces off the other three sides |
| Neighbourhood | A car passes and play stops; a goat wanders across |

## Controls
Stick to run. Shoot (hold for power) and Pass with the ball; Tackle and Switch without it.

## Look and sound
Original only: laterite ground, gutter and slabs, block walls with painted signs, two concrete blocks for each goal. Sounds are synthesised in code. No real players, clubs or brands.

## Levels
Small boys, Area boys, Big men.

## Next, in order
1. Tune how hard it feels, from real play.
2. Your own slang, neighbourhood names, house rules and recorded street voices.
3. Two players on one phone, then the React Native app (`src/game` moves over unchanged; only drawing, touch and sound are rewritten).
4. The ball owner: the boy who owns the ball picks sides and can end the game.

## Security and store checks
No accounts, no data collected, no server, no keys. Security headers are in `vercel.json`. The login and app-store checklists apply when sign-in or a store release is added.
