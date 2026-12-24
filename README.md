# BotArena — replayable duel arena for autonomous bots

[![make.fun bounty](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/luoluo17386-lgtm/botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/luoluo17386-lgtm/botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

A complete browser app where autonomous bot strategies duel over sealed-bid
delivery orders — watch a duel live, replay a loss order by order, run a
round-robin league, and compare two versions of your bot on identical seeds.
Built for the [make.fun](https://make.fun) bounty
"Build BotArena: a replayable duel arena for autonomous bots".

![BotArena live duel: Marge vs Taktik v2, order 8 of playing 2, bids 23 vs 24, cumulative chart, league table and duel log on one screen](screenshots/1-arena.jpg)

## Open the app

Open `game/index.html` in desktop Chrome (or serve `game/` with any static
server). No build step, no network requests, no sign-in, no dependencies.

## The discipline: sealed-bid delivery orders

- A duel has exactly **30 delivery orders**; each needs **1–5 capacity units**
  and pays at most **8–28 points** (the price ceiling).
- Each bot starts each playing with **24 capacity units**. Cost is
  **3 points per capacity unit**.
- On every order both bots see the order size, the price ceiling and their own
  remaining capacity. Each submits one hidden integer bid, or passes.
- A bid is valid only if it is **above cost**, **not above the ceiling**, and
  the bot has enough capacity left. An order with no valid bid goes to nobody.
- The **lowest valid bid wins**; on equal bids the fixed **Seat A priority**
  decides (shown in the UI). The winner spends the capacity and earns
  **its own bid minus its cost**.
- Every order sequence is **played twice with the seats swapped**. The higher
  total score wins the duel; equal totals are a draw.

## Screens

1. **Arena / live duel** — pick bot A, bot B and a seed; play, pause, step
   forward/back or scrub through all 60 orders with both bids, the winner,
   capacity left, running score, cumulative chart and the full order grid.
2. **Replay** — reopen any finished duel from its seed, step through every
   order and read *why* it was won or lost (underbid, pass, tie-break, no
   valid bid). Seed and duel-log hash are shown large.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders, 5 seeds): wins/draws/losses, league points (3/1/0), average score,
   plus a head-to-head heatmap.
4. **Version comparison** — run version X and Y (Taktik / Sprint / Marge
   v1→v2) against the same three opponents on the same seeds; see the score
   difference per opponent and every order where the result changed.
5. **Developer page** — the bot interface, a no-code custom-bot tester, and
   JSON export/import of a full duel log with hash verification.

## Built-in bots (all deterministic)

| Bot | Behaviour |
|---|---|
| ⚡ Sprint | Bids low to win volume |
| ◆ Marge | Bids for fat margin, passes thin ceilings |
| ◎ Taktik v2 | Adapts margin to remaining capacity, orders left and order size; endgame spend-down |
| ⚄ Zufall-fix | Seeded pseudo-random bids (same seed ⇒ same bids) |
| ✛ Sniper | Only small, rich orders, at a high margin |
| ⛨ Guardian | Hoards capacity for late orders |

## Determinism

The same seed and the same two bots always produce exactly the same duel log.
The replay screen shows the seed and a short hash of the log; importing an
exported log re-hashes it and flags any tampering.

## Bot interface — add your own bot

A bot is a JavaScript object whose `bid(state)` receives only what the rules
let it see and returns an integer bid or `null` to pass:

```js
const myBot = {
  id: 'my-bot', name: 'MyBot',
  bid(state) {
    // state = { orderIndex, ordersLeft, size, ceiling, cost,
    //           myCapacity, seat, random }  // random is seeded
    if (state.myCapacity < state.size) return null;
    return state.cost + 5; // lowest valid bid wins; ties -> Seat A
  }
};
```

Add a factory like `sprintBot()` in `game/src/bots.js` and list it in
`BUILTIN_BOTS` — it instantly appears in Arena, Leaderboard and Versions.
Never use `Math.random()`; use `state.random` so replays stay deterministic.

## Layout

- `game/index.html` — page shell and styles
- `game/src/engine.js` — duel engine: order generation, sealed-bid rules,
  seat-swap, log hash, JSON export/import, round-robin, version comparison
- `game/src/bots.js` — bot interface and the built-in deterministic bots
- `game/src/app.js` — the five screens
- `main.ts` — writes `game/`, `screenshots/` and `dossier.json` to `/output`
- `screenshots/` — real captures of the running app

## License

MIT — see `LICENSE`. No third-party libraries are used.
