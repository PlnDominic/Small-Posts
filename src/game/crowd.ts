// What the onlookers make of what just happened. Pure: the renderer and the sound both ask it.
import type { State, Team } from './sim';

/** `by` is the side that attacked. */
export interface Buzz { kind: 'goal' | 'near' | 'save' | 'skill'; by: Team }

export function moodOf(s: Pick<State, 'events' | 'kickoff' | 'players' | 'lastPlayer' | 'ball'>): Buzz | null {
  // after a goal the side that let it in restarts, so an own goal still counts the right way
  if (s.events.includes('goal')) return { kind: 'goal', by: (1 - s.kickoff) as Team };
  const by = s.players[s.lastPlayer]?.team ?? 0;
  if (s.events.includes('save')) return { kind: 'save', by };
  if (s.events.includes('post') || s.events.includes('miss')) return { kind: 'near', by };
  if (s.events.includes('skill')) return { kind: 'skill', by: s.ball.owner?.team ?? by };
  return null;
}

/** Most of the touchline is with you (team 0); every third one came with the visitors. */
export const supports = (onlooker: number): Team => (onlooker % 3 === 2 ? 1 : 0);

export function reaction(mood: Buzz, mine: Team): 'cheer' | 'despair' | null {
  if (mood.kind === 'goal') return mine === mood.by ? 'cheer' : 'despair';
  if (mood.kind === 'skill') return mine === mood.by ? 'cheer' : null;
  if (mine === mood.by) return 'despair';
  return mood.kind === 'save' ? 'cheer' : null;
}
