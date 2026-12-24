// Bot interface + built-in deterministic reference bots.
// A bot is a plain object { id, name, tagline, color, bid(state) } where
// state = { orderIndex, ordersLeft, size, ceiling, cost, myCapacity, seat, random }
// (only what the rules let a bot see: order size, ceiling, own remaining capacity).
// bid(state) returns an integer bid, or null to pass. Valid: cost < bid <= ceiling, capacity >= size.
function clampBid(state, target) {
  if (state.myCapacity < state.size) return null;
  const bid = Math.round(target);
  if (bid <= state.cost) return state.cost + 1 <= state.ceiling ? state.cost + 1 : null;
  return bid <= state.ceiling ? bid : null;
}

export function sprintBot() {
  return { id: 'sprint', name: 'Sprint', tagline: 'Bids low, wins volume', color: '#ffcf3f', glyph: '⚡',
    bid: s => clampBid(s, s.cost + 4.2 + (s.size >= 4 ? 0.8 : 0)) };
}
export function margeBot() {
  return { id: 'marge', name: 'Marge', tagline: 'Bids for fat margin', color: '#ff5d8f', glyph: '◆',
    bid: s => (s.ceiling - s.cost < 5 ? null : clampBid(s, s.cost + Math.max(4, (s.ceiling - s.cost) * 0.72))) };
}
export function taktikBotV1() {
  return { id: 'taktik-v1', name: 'Taktik v1', tagline: 'Adapts to capacity & orders left', color: '#3fd2ff', glyph: '◎',
    bid: s => {
      const scarcity = s.myCapacity / Math.max(1, s.ordersLeft); // capacity per remaining order
      const margin = scarcity > 1.1 ? 3 : scarcity > 0.65 ? 4.5 : 6;
      if (s.ceiling - s.cost <= margin && s.ordersLeft > 6) return null;
      return clampBid(s, s.cost + margin + s.size * 0.4);
    } };
}
export function taktikBotV2() {
  return { id: 'taktik-v2', name: 'Taktik v2', tagline: 'v1 + endgame spend-down + size pricing', color: '#2ee6a8', glyph: '◎',
    bid: s => {
      const scarcity = s.myCapacity / Math.max(1, s.ordersLeft);
      let margin = scarcity > 1.25 ? 4.6 : scarcity > 0.8 ? 6 : scarcity > 0.5 ? 7.5 : 9;
      if (s.ordersLeft <= 5 && s.myCapacity >= s.size) margin = 2.2; // spend it or lose it
      if (s.size <= 2) margin -= 1.1; // small orders: cheap capacity, bid to win
      if (s.ceiling - s.cost <= 2 && s.ordersLeft > 8) return null;
      return clampBid(s, s.cost + margin);
    } };
}
export function zufallFixBot() {
  return { id: 'zufall-fix', name: 'Zufall-fix', tagline: 'Seeded pseudo-random bids', color: '#b78bff', glyph: '⚄',
    bid: s => {
      if (s.random < 0.16) return null;
      return clampBid(s, s.cost + 1 + s.random * Math.max(1, s.ceiling - s.cost - 1));
    } };
}
export function sniperBot() {
  return { id: 'sniper', name: 'Sniper', tagline: 'Only small, rich orders', color: '#ff8a3d', glyph: '✛',
    bid: s => (s.size > 3 || s.ceiling - s.cost < 6 ? (s.ordersLeft <= 4 ? clampBid(s, s.cost + 2) : null)
      : clampBid(s, s.cost + 2.2)) };
}
export function guardianBot() {
  return { id: 'guardian', name: 'Guardian', tagline: 'Hoards capacity for late orders', color: '#6ea8ff', glyph: '⛨',
    bid: s => {
      const reserve = s.ordersLeft > 18 ? 14 : s.ordersLeft > 9 ? 8 : 0;
      if (s.myCapacity - s.size < reserve && s.ceiling - s.cost < 9) return null;
      return clampBid(s, s.cost + 6.4 + (s.ordersLeft <= 9 ? -2.4 : 0));
    } };
}
export function sprintBotV2() {
  return { id: 'sprint-v2', name: 'Sprint v2', tagline: 'Volume, but skips thin ceilings', color: '#ffe27a', glyph: '⚡',
    bid: s => (s.ceiling - s.cost < 5 && s.ordersLeft > 7 ? null : clampBid(s, s.cost + 5.4)) };
}
export function margeBotV2() {
  return { id: 'marge-v2', name: 'Marge v2', tagline: 'Margin with a late discount', color: '#ff8fb3', glyph: '◆',
    bid: s => clampBid(s, s.cost + Math.max(2.5, (s.ceiling - s.cost) * (s.ordersLeft <= 8 ? 0.55 : 0.84))) };
}

export const BUILTIN_BOTS = [sprintBot(), margeBot(), taktikBotV2(), zufallFixBot(), sniperBot(), guardianBot()];
export const VERSION_PAIRS = [
  { label: 'Taktik v1 → v2', x: taktikBotV1(), y: taktikBotV2() },
  { label: 'Sprint v1 → v2', x: sprintBot(), y: sprintBotV2() },
  { label: 'Marge v1 → v2', x: margeBot(), y: margeBotV2() },
];
export function botById(id) {
  const all = [...BUILTIN_BOTS, ...VERSION_PAIRS.flatMap(p => [p.x, p.y])];
  return all.find(b => b.id === id) || BUILTIN_BOTS[0];
}
export const BOT_INTERFACE_DOC = `// A bot sees only: order size, price ceiling, its own capacity.
// state = { orderIndex, ordersLeft, size, ceiling, cost, myCapacity, seat, random }
// Return an integer bid (cost < bid <= ceiling) or null to pass.
const myBot = {
  id: 'my-bot', name: 'MyBot',
  bid(state) {
    if (state.myCapacity < state.size) return null;
    return state.cost + 2; // lowest valid bid wins; ties -> Seat A
  }
};`;
