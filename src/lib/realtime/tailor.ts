/**
 * A phone shows the top of the board and its own row, so it is not sent everyone's.
 * With 1,000 players the full board is over 100 KB per phone at every reveal.
 */
const BOARD_ROWS = 10;

type Entry = { participantId: string };
type State = { leaderboard: Entry[] };

// Every player on an instance gets the same broadcast object: serialize its common part once.
const cache = new WeakMap<State, { head: string; top: string[]; rows: Map<string, Entry> }>();

export function playerFrame(state: State, participantId: string): string {
  let shared = cache.get(state);
  if (!shared) {
    const { leaderboard, ...rest } = state;
    shared = {
      head: JSON.stringify(rest).slice(0, -1),
      top: leaderboard.slice(0, BOARD_ROWS).map((e) => JSON.stringify(e)),
      rows: new Map(leaderboard.map((e) => [e.participantId, e])),
    };
    cache.set(state, shared);
  }
  const mine = shared.rows.get(participantId);
  const inTop = state.leaderboard.slice(0, BOARD_ROWS).some((e) => e.participantId === participantId);
  const board = mine && !inTop ? [...shared.top, JSON.stringify(mine)] : shared.top;
  return `${shared.head}${shared.head === "{" ? "" : ","}"leaderboard":[${board.join(",")}]}`;
}
