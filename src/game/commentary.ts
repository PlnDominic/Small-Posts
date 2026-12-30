// The commentator's lines, in Ghanaian Pidgin and in English. Written for this game: no real
// commentator is copied. Pure: it turns what happened into one line, and the web part shows and speaks it.
export type Lang = 'pidgin' | 'english';
export type Moment = 'start' | 'goal' | 'own' | 'save' | 'miss' | 'post' | 'foul' | 'gutter' | 'goalkick' | 'half' | 'dark' | 'full';
export interface Who { name: string; team: string; score: string }

export const LINES: Record<Lang, Record<Moment, string[]>> = {
  pidgin: {
    start: ['Chale, match start!', 'We dey go! Who go take am today?', 'Ball dey roll. Make we see.'],
    goal: ['{name} score am! {score}.', 'Goal oo! {name} put am inside. {score}.', 'Ei {name}! You too much! {score}.', '{team} get one. {name} no dey joke. {score}.'],
    own: ['Herh! {name} put am for im own net! {score}.', 'Chale, own goal! {name}, what you do? {score}.'],
    save: ['Keeper catch am!', 'Keeper say no today!', 'Strong hand! E no go enter.'],
    miss: ['{name} miss am small!', 'Ei! E pass outside!', 'Chale, that one be close!'],
    post: ['E hit the pole!', 'The pole save dem!', 'Iron! Only iron stop am.'],
    foul: ['Foul oo! From behind!', 'Ah, that tackle no correct at all.'],
    gutter: ['Ball enter gutter! Who go fetch am?', 'Gutter again! Wash am before you play.'],
    goalkick: ['Goal kick. Make dem take am.', 'E go behind. Goal kick.'],
    half: ['Half time, {score}. Make una drink water.', 'Break time. {score}.'],
    dark: ['Night dey come. Next goal win am!', 'We no dey see again. Next goal be everything!'],
    full: ['E don finish! {team} win am, {score}.', 'Match over! {team} take am, {score}. Loser go fetch ball.'],
  },
  english: {
    start: ['And we are under way!', 'Kick-off on the park.', 'Here we go.'],
    goal: ['{name} scores! {score}.', 'Goal! {name} finds the net. {score}.', 'Lovely from {name}! {score}.', '{team} strike through {name}. {score}.'],
    own: ['Oh no, {name} has put it in their own net! {score}.', 'An own goal by {name}. {score}.'],
    save: ['Great save!', 'The keeper says no.', 'Strong hands from the keeper.'],
    miss: ['{name} puts it just wide!', 'So close!', 'Inches away from a goal!'],
    post: ['Off the post!', 'The post comes to the rescue!', 'It cannons off the iron.'],
    foul: ['Foul! That was from behind.', 'A clumsy tackle there.'],
    gutter: ['Into the gutter. Somebody has to fetch that.', 'Gutter ball!'],
    goalkick: ['Goal kick.', 'Out of play behind. Goal kick.'],
    half: ['Half time, {score}.', 'That is the break, {score}.'],
    dark: ['Light is fading. Next goal wins!', 'Sudden death now. Next goal takes it.'],
    full: ['Full time! {team} win it, {score}.', 'It is all over. {team} take it, {score}.'],
  },
};

/** These are worth talking over an earlier line for. */
export const BIG: readonly Moment[] = ['goal', 'own', 'half', 'dark', 'full'];

export function line(lang: Lang, moment: Moment, who: Who, pick: number): string {
  const all = LINES[lang][moment];
  return all[Math.floor(pick * all.length) % all.length]!.replace(/\{(name|team|score)\}/g, (_, k: keyof Who) => who[k]);
}

/** Which moment one step of the match held, if any. `was` is the phase before the step. */
export function momentOf(s: { events: string[]; phase: string; kickoff: number; scorer: number; players: { team: number }[] }, was: string): Moment | null {
  const e = s.events;
  if (e.includes('over')) return 'full';
  if (e.includes('goal')) return s.players[s.scorer]!.team === 1 - s.kickoff ? 'goal' : 'own';
  if (s.phase === 'half' && was !== 'half') return 'half';
  if (e.includes('dark')) return 'dark';
  if (e.includes('foul')) return 'foul';
  if (e.includes('save')) return 'save';
  if (e.includes('post')) return 'post';
  if (e.includes('gutter')) return 'gutter';
  if (e.includes('miss')) return 'miss';
  if (s.phase === 'goalkick' && was !== 'goalkick') return 'goalkick';
  return null;
}
