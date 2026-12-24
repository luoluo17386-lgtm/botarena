// BotArena duel engine: sealed-bid delivery orders, deterministic replay, log hash + JSON export/import.
// Rules (exact): 30 orders, size 1-5, ceiling 8-28, each bot 24 capacity per playing,
// cost 3/unit, bid integer > cost and <= ceiling with enough capacity, lowest valid bid wins,
// equal bids -> Seat A priority (fixed, shown in UI), winner spends capacity and earns bid - cost.
// The same order sequence is played twice with seats swapped; higher total score wins, equal = draw.
export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const TIE_PRIORITY_SEAT = 'A';

export function seededRng(seed) {
  let a = (seed >>> 0) || 1;
  return function nextRandom() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateOrderSequence(seed) {
  const rng = seededRng(seed * 2654435761);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(rng() * 5);
    const ceiling = 8 + Math.floor(rng() * 21); // 8-28; a large order with a low ceiling may leave no bid above cost
    orders.push({ index: i, size, ceiling, cost: size * COST_PER_UNIT });
  }
  return orders;
}

export function isValidBid(bid, order, capacityLeft) {
  return Number.isInteger(bid) && bid > order.cost && bid <= order.ceiling && capacityLeft >= order.size;
}

export function explainOrderOutcome(entry) {
  const { order, bidA, bidB, winnerSeat } = entry;
  if (!winnerSeat) return 'No valid bid above cost ' + order.cost + ' within ceiling ' + order.ceiling + ' — order goes to nobody.';
  const winBid = winnerSeat === 'A' ? bidA : bidB;
  const loseBid = winnerSeat === 'A' ? bidB : bidA;
  if (loseBid == null) return 'Seat ' + winnerSeat + ' bid ' + winBid + ', rival passed/invalid — wins, profit +' + (winBid - order.cost) + '.';
  if (winBid === loseBid) return 'Equal bids ' + winBid + ' — fixed Seat A priority decides. Profit +' + (winBid - order.cost) + '.';
  return 'Seat ' + winnerSeat + ' underbid ' + winBid + ' vs ' + loseBid + ' (lowest valid bid wins) — profit +' + (winBid - order.cost) + ', capacity -' + order.size + '.';
}

function playSequence(botSeatA, botSeatB, orders, seed, playing) {
  const cap = { A: START_CAPACITY, B: START_CAPACITY };
  const score = { A: 0, B: 0 };
  const entries = [];
  orders.forEach((order, i) => {
    const rngA = seededRng(seed * 1000003 + playing * 10007 + i * 101 + 11);
    const rngB = seededRng(seed * 1000003 + playing * 10007 + i * 101 + 77);
    const stateA = { orderIndex: i, ordersLeft: ORDERS_PER_DUEL - i, size: order.size, ceiling: order.ceiling, cost: order.cost, myCapacity: cap.A, seat: 'A', random: rngA() };
    const stateB = { orderIndex: i, ordersLeft: ORDERS_PER_DUEL - i, size: order.size, ceiling: order.ceiling, cost: order.cost, myCapacity: cap.B, seat: 'B', random: rngB() };
    let rawA = null, rawB = null;
    try { rawA = botSeatA.bid(stateA); } catch (e) { rawA = null; }
    try { rawB = botSeatB.bid(stateB); } catch (e) { rawB = null; }
    const bidA = isValidBid(rawA, order, cap.A) ? rawA : null;
    const bidB = isValidBid(rawB, order, cap.B) ? rawB : null;
    let winnerSeat = null;
    if (bidA != null && bidB != null) winnerSeat = bidA <= bidB ? 'A' : 'B'; // tie -> Seat A priority
    else if (bidA != null) winnerSeat = 'A';
    else if (bidB != null) winnerSeat = 'B';
    let profit = 0;
    if (winnerSeat) {
      const winBid = winnerSeat === 'A' ? bidA : bidB;
      profit = winBid - order.cost;
      cap[winnerSeat] -= order.size;
      score[winnerSeat] += profit;
    }
    const entry = {
      playing, index: i, order: { size: order.size, ceiling: order.ceiling, cost: order.cost },
      botA: botSeatA.id, botB: botSeatB.id, bidA, bidB, rawBidA: rawA, rawBidB: rawB,
      winnerSeat, winnerBot: winnerSeat === 'A' ? botSeatA.id : winnerSeat === 'B' ? botSeatB.id : null,
      profit, capacityAfter: { A: cap.A, B: cap.B }, scoreAfter: { A: score.A, B: score.B },
    };
    entry.why = explainOrderOutcome(entry);
    entries.push(entry);
  });
  return { entries, score, capacityLeft: cap };
}

export function runDuel(botX, botY, seed) {
  const orders = generateOrderSequence(seed);
  const first = playSequence(botX, botY, orders, seed, 1);   // X in Seat A
  const second = playSequence(botY, botX, orders, seed, 2);  // seats swapped, same sequence
  const totalX = first.score.A + second.score.B;
  const totalY = first.score.B + second.score.A;
  const log = {
    game: 'BotArena', version: 1, seed, botX: botX.id, botY: botY.id,
    tiePrioritySeat: TIE_PRIORITY_SEAT, orders,
    playings: [
      { playing: 1, seatA: botX.id, seatB: botY.id, entries: first.entries, score: first.score },
      { playing: 2, seatA: botY.id, seatB: botX.id, entries: second.entries, score: second.score },
    ],
    totalX, totalY,
    winner: totalX > totalY ? botX.id : totalY > totalX ? botY.id : 'draw',
  };
  log.hash = hashDuelLog(log);
  return log;
}

export function hashDuelLog(log) {
  const canonical = JSON.stringify([log.seed, log.botX, log.botY,
    log.playings.map(p => p.entries.map(e => [e.order.size, e.order.ceiling, e.bidA, e.bidB, e.winnerSeat, e.profit]))]);
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < canonical.length; i++) {
    const c = canonical.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return ('0000000' + h1.toString(16)).slice(-8) + ('0000000' + h2.toString(16)).slice(-8);
}

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLogJson(text) {
  const log = JSON.parse(text);
  if (log.game !== 'BotArena' || !Array.isArray(log.playings) || log.playings.length !== 2) {
    throw new Error('Not a BotArena duel log (needs game:"BotArena" and two playings).');
  }
  const recomputed = hashDuelLog(log);
  log.hashVerified = recomputed === log.hash;
  log.recomputedHash = recomputed;
  return log;
}

export function runRoundRobin(bots, seeds) {
  const table = {};
  bots.forEach(b => { table[b.id] = { id: b.id, name: b.name, w: 0, d: 0, l: 0, points: 0, scoreSum: 0, duels: 0 }; });
  const matrix = {};
  for (let i = 0; i < bots.length; i++) for (let j = 0; j < bots.length; j++) {
    if (i === j) continue;
    const a = bots[i], b = bots[j];
    let wins = 0, draws = 0, losses = 0, diff = 0;
    seeds.forEach(seed => {
      const log = runDuel(a, b, seed);
      diff += log.totalX - log.totalY;
      if (log.winner === a.id) wins++; else if (log.winner === 'draw') draws++; else losses++;
      table[a.id].scoreSum += log.totalX; table[a.id].duels++;
    });
    matrix[a.id + '>' + b.id] = { wins, draws, losses, avgDiff: diff / seeds.length };
    table[a.id].w += wins; table[a.id].d += draws; table[a.id].l += losses;
    table[a.id].points += wins * 3 + draws;
  }
  const rows = Object.values(table).map(r => ({ ...r, avgScore: r.scoreSum / Math.max(1, r.duels) }))
    .sort((x, y) => y.points - x.points || y.avgScore - x.avgScore);
  return { rows, matrix };
}

export function compareBotVersions(botX, botY, opponents, seeds) {
  const perOpponent = opponents.map(opp => {
    let xScore = 0, yScore = 0, xWins = 0, yWins = 0, draws = 0;
    const changedOrders = [];
    seeds.forEach(seed => {
      const lx = runDuel(botX, opp, seed);
      const ly = runDuel(botY, opp, seed);
      xScore += lx.totalX; yScore += ly.totalX;
      if (lx.winner === botX.id) xWins++; else if (lx.winner === 'draw') draws++;
      if (ly.winner === botY.id) yWins++;
      lx.playings.forEach((p, pi) => p.entries.forEach((ex, ei) => {
        const ey = ly.playings[pi].entries[ei];
        // Compare from the versioned bot's seat: playing1 seat A, playing2 seat B.
        const seat = pi === 0 ? 'A' : 'B';
        const xWon = ex.winnerSeat === seat, yWon = ey.winnerSeat === seat;
        const xBid = seat === 'A' ? ex.bidA : ex.bidB, yBid = seat === 'A' ? ey.bidA : ey.bidB;
        if (xWon !== yWon || xBid !== yBid) {
          changedOrders.push({ seed, playing: pi + 1, index: ei, size: ex.order.size, ceiling: ex.order.ceiling, xBid, yBid, xWon, yWon, opp: opp.id });
        }
      }));
    });
    return { opponent: opp, xScore, yScore, diff: yScore - xScore, xWins, yWins, draws, changedOrders };
  });
  return { perOpponent, totalDiff: perOpponent.reduce((s, r) => s + r.diff, 0), changed: perOpponent.flatMap(r => r.changedOrders) };
}
