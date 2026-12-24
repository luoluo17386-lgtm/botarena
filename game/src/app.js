// BotArena UI: Arena live duel, Replay stepper, Leaderboard round-robin,
// Version comparison, Developer page (bot interface + duel-log JSON export/import).
import { runDuel, runRoundRobin, compareBotVersions, exportDuelLogJson, importDuelLogJson, hashDuelLog } from './engine.js';
import { BUILTIN_BOTS, VERSION_PAIRS, BOT_INTERFACE_DOC, botById } from './bots.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const params = new URLSearchParams(location.search);
const state = {
  screen: params.get('shot') || 'arena',
  botA: params.get('a') || 'marge', botB: params.get('b') || 'taktik-v2',
  seed: parseInt(params.get('seed') || '20261228', 10),
  cursor: parseInt(params.get('step') || '0', 10), playing: false, timer: null,
  versionPair: 0, imported: null, custom: null,
};
let log = runDuel(botById(state.botA), botById(state.botB), state.seed);
if (!params.get('step')) state.cursor = 37;
const flat = () => log.playings.flatMap(p => p.entries);
const botOptions = sel => BUILTIN_BOTS.map(b => `<option value="${b.id}" ${b.id === sel ? 'selected' : ''}>${b.glyph} ${b.name}</option>`).join('');

function seedHashStrip(big) {
  return `<div class="strip"><div><div class="lbl">SEED</div><div class="big seedv" style="font-size:${big ? 46 : 30}px">${log.seed}</div></div>
  <div><div class="lbl">DUEL-LOG HASH (deterministic)</div><div class="big hash" style="font-size:${big ? 40 : 30}px">#${log.hash}</div></div>
  <div><div class="lbl">MATCHUP</div><div class="big" style="font-size:${big ? 30 : 22}px">${esc(botById(log.botX).name)} vs ${esc(botById(log.botY).name)}</div></div>
  <div style="margin-left:auto" class="small">Same seed + same bots ⇒ identical log &amp; hash.<br>Tie-break: <b>Seat A priority</b> (fixed).</div></div>`;
}
function cumulativeChart(cursor) {
  const es = flat(); let x = 0, y = 0; const ptsX = ['0,110'], ptsY = ['0,110'];
  es.forEach((e, i) => {
    const seatOfX = e.playing === 1 ? 'A' : 'B';
    if (e.winnerSeat === seatOfX) x += e.profit; else if (e.winnerSeat) y += e.profit;
    const px = ((i + 1) / 60 * 560).toFixed(1);
    ptsX.push(px + ',' + (110 - x * 1.15).toFixed(1)); ptsY.push(px + ',' + (110 - y * 1.15).toFixed(1));
  });
  const cx = (Math.max(0, cursor) / 60 * 560).toFixed(1);
  return `<svg viewBox="0 0 560 125" width="100%" height="125" role="img" aria-label="Cumulative score chart">
  ${[0, 25, 50, 75].map(v => `<line x1="0" x2="560" y1="${110 - v * 1.15}" y2="${110 - v * 1.15}" stroke="#2a3577"/><text x="2" y="${106 - v * 1.15}" fill="#93a5e8" font-size="10">${v}</text>`).join('')}
  <line x1="280" x2="280" y1="0" y2="118" stroke="#ffcf3f" stroke-dasharray="4"/><text x="284" y="12" fill="#ffcf3f" font-size="10">seats swap</text>
  <polyline points="${ptsX.join(' ')}" fill="none" stroke="${botById(log.botX).color}" stroke-width="3.5"/>
  <polyline points="${ptsY.join(' ')}" fill="none" stroke="${botById(log.botY).color}" stroke-width="3.5"/>
  <line x1="${cx}" x2="${cx}" y1="0" y2="118" stroke="#fff" stroke-width="2"/>
  <text x="8" y="122" fill="${botById(log.botX).color}" font-size="12" font-weight="bold">${esc(botById(log.botX).name)} ${log.totalX}</text>
  <text x="470" y="122" fill="${botById(log.botY).color}" font-size="12" font-weight="bold">${esc(botById(log.botY).name)} ${log.totalY}</text></svg>`;
}
function botPanel(bot, seat, score, cap, isWinnerSeat, stats) {
  return `<div class="card" style="border-color:${bot.color}">
  <div class="small">SEAT ${seat}${seat === 'A' ? ' · tie priority' : ''} ${isWinnerSeat ? '· 🏆 won this order' : ''}</div>
  <div class="botname" style="color:${bot.color}"><span class="glyph">${bot.glyph}</span> ${esc(bot.name)}</div>
  <div class="small">${esc(bot.tagline)}</div>
  <div class="score" style="color:${bot.color}">${score}<span style="font-size:16px;color:#aebcf5"> pts</span></div>
  <div class="small">Capacity left <b>${cap} / 24</b></div>
  <div class="bar"><i style="width:${cap / 24 * 100}%;background:${bot.color}"></i></div>
  <div class="small" style="margin-top:8px">Orders won so far <b style="font-size:20px;color:${bot.color}">${stats ? stats.wins : 0}</b> · duel profit <b style="font-size:20px;color:${bot.color}">${stats ? stats.profit : 0}</b><br>Capacity spent (duel) <b>${stats.capSpent}</b> · profit / capacity <b>${stats.capSpent ? (stats.profit / stats.capSpent).toFixed(2) : '—'}</b><br>Last bids: <b>${stats.lastBids.map(b=>b??'pass').join(' · ')}</b></div>
  <div class="cells" style="margin-top:6px">${Array.from({ length: 24 }, (_, i) => `<span class="cell" style="width:15px;height:15px;${i < cap ? 'background:' + bot.color + ';color:#111' : ''}"></span>`).join('')}</div></div>`;
}
function orderCells(cursor) {
  return log.playings.map(p => `<div class="small" style="margin:6px 0 3px">Playing ${p.playing} — Seat A: <b>${esc(botById(p.seatA).name)}</b> · Seat B: <b>${esc(botById(p.seatB).name)}</b> (score ${p.score.A}–${p.score.B})</div>
  <div class="cells">${p.entries.map((e, i) => {
    const global = (p.playing - 1) * 30 + i;
    const cls = global > cursor ? '' : e.winnerSeat === 'A' ? 'doneA' : e.winnerSeat === 'B' ? 'doneB' : 'none';
    return `<span class="cell ${cls} ${global === cursor ? 'cur' : ''}" title="Order ${i + 1}: size ${e.order.size}, ceiling ${e.order.ceiling}">${e.order.size}</span>`;
  }).join('')}</div>`).join('');
}
function logTable(cursor, limit) {
  const es = flat(); const start = Math.max(0, Math.min(cursor - 4, 60 - limit));
  const rows = es.slice(start, start + limit).map((e, k) => {
    const g = start + k;
    return `<tr class="${g === cursor ? 'cur' : ''}"><td>P${e.playing} #${e.index + 1}</td><td>${e.order.size}📦</td><td>≤${e.order.ceiling}</td>
    <td>${e.bidA ?? 'pass'}</td><td>${e.bidB ?? 'pass'}</td>
    <td>${e.winnerBot ? esc(botById(e.winnerBot).name) : '— nobody'}</td><td>${e.profit ? '+' + e.profit : '0'}</td>
    <td>${e.capacityAfter.A}/${e.capacityAfter.B}</td><td>${e.scoreAfter.A}–${e.scoreAfter.B}</td></tr>`;
  }).join('');
  return `<table><tr><th>Order</th><th>Size</th><th>Ceiling</th><th>Bid A</th><th>Bid B</th><th>Winner</th><th>Profit</th><th>Cap A/B</th><th>Score A–B</th></tr>${rows}</table>`;
}
function miniLeaderboard() {
  const { rows } = runRoundRobin(BUILTIN_BOTS, [101, 202, 303]);
  return `<div class="card"><h3>🏆 LEAGUE (round-robin, 3 seeds)</h3><table>
  <tr><th>Bot</th><th>W-D-L</th><th>Pts</th><th>Avg</th></tr>
  ${rows.map((r, i) => `<tr><td>${i + 1}. <b style="color:${botById(r.id).color}">${esc(r.name)}</b></td><td>${r.w}-${r.d}-${r.l}</td><td><b>${r.points}</b></td><td>${r.avgScore.toFixed(1)}</td></tr>`).join('')}
  </table><div class="small">3 pts win · 1 draw · full table in Leaderboard tab.</div></div>`;
}

function renderArena(replayMode) {
  const es = flat(); const cursor = Math.max(0, Math.min(59, state.cursor)); state.cursor = cursor;
  const e = es[cursor];
  const botSeatA = botById(e.botA), botSeatB = botById(e.botB);
  const statsFor=(botId)=>{const es2=es.slice(0,cursor+1).filter(x=>x.winnerBot===botId);const mine=es.slice(0,cursor+1);return{wins:es2.length,profit:es2.reduce((a,x)=>a+x.profit,0),capSpent:es2.reduce((a,x)=>a+x.order.size,0),lastBids:mine.slice(-6).map(x=>x.botA===botId?x.bidA:x.bidB)};};
  const totalSoFarX = es.slice(0, cursor + 1).reduce((s, x) => s + (x.winnerBot === log.botX ? x.profit : 0), 0);
  const totalSoFarY = es.slice(0, cursor + 1).reduce((s, x) => s + (x.winnerBot === log.botY ? x.profit : 0), 0);
  $('#app').innerHTML = seedHashStrip(replayMode) + `
  <div class="controls">
    <label>Bot A <select id="selA">${botOptions(state.botA)}</select></label>
    <label>Bot B <select id="selB">${botOptions(state.botB)}</select></label>
    <label>Seed <input id="seedIn" type="number" value="${state.seed}" style="width:130px"></label>
    <button class="btn gold" id="newDuel">▶ New duel</button>
    <button class="btn alt" id="back">⏮ Back</button>
    <button class="btn" id="playPause">${state.playing ? '⏸ Pause' : '▶ Play'}</button>
    <button class="btn alt" id="step">Step ⏭</button>
    <input id="scrub" type="range" min="0" max="59" value="${cursor}" style="flex:1;min-width:140px">
    <span class="pill" style="background:#ffcf3f;color:#191100">Order ${cursor + 1} / 60 · Playing ${e.playing}${e.playing === 2 ? ' (seats swapped)' : ''}</span>
  </div>
  <div class="grid3">
    ${botPanel(botSeatA, 'A', e.scoreAfter.A, e.capacityAfter.A, e.winnerSeat === 'A', statsFor(e.botA))}
    <div>
      <div class="ordercard"><div class="small">📦 DELIVERY ORDER #${e.index + 1} · PLAYING ${e.playing}</div>
        <div class="size">${e.order.size} units</div>
        <div style="font-size:20px;font-weight:900">Ceiling ≤ ${e.order.ceiling} pts · Cost ${e.order.cost} (3/unit) · Max profit ${e.order.ceiling - e.order.cost}</div>
        <div class="bids">
          <div class="bid ${e.winnerSeat === 'A' ? 'win' : ''}"><div class="small">${esc(botSeatA.name)} sealed bid</div><div class="v" style="color:${botSeatA.color}">${e.bidA ?? 'PASS'}</div></div>
          <div class="vs">VS</div>
          <div class="bid ${e.winnerSeat === 'B' ? 'win' : ''}"><div class="small">${esc(botSeatB.name)} sealed bid</div><div class="v" style="color:${botSeatB.color}">${e.bidB ?? 'PASS'}</div></div>
        </div>
        <div class="why">${e.winnerSeat ? '🏆 ' : '∅ '}${esc(e.why)}</div>
        <div class="small" style="margin-top:6px">Duel total so far: <b style="color:${botById(log.botX).color}">${esc(botById(log.botX).name)} ${totalSoFarX}</b> — <b style="color:${botById(log.botY).color}">${totalSoFarY} ${esc(botById(log.botY).name)}</b> · Final ${log.totalX}–${log.totalY} · ${log.winner === 'draw' ? 'DRAW' : esc(botById(log.winner).name) + ' wins the duel'}</div>
      </div>
      <div class="card" style="margin-top:12px"><h3>📈 CUMULATIVE SCORE — BOTH PLAYINGS (60 ORDERS)</h3>${cumulativeChart(cursor)}</div>
    </div>
    ${botPanel(botSeatB, 'B', e.scoreAfter.B, e.capacityAfter.B, e.winnerSeat === 'B', statsFor(e.botB))}
  </div>
  <div class="grid2" style="margin-top:12px">
    <div class="card"><h3>🗂 ALL 30 ORDERS × 2 PLAYINGS (cell = size, gold = Seat A won, pink = Seat B won)</h3>${orderCells(cursor)}</div>
    ${miniLeaderboard()}
  </div>
  <div class="card" style="margin-top:12px"><h3>🧾 DUEL LOG ${replayMode ? '— REPLAY: step through every order, why it was won/lost is shown above' : ''}</h3>${logTable(cursor, 12)}</div>`;
  bindArenaControls();
}
function bindArenaControls() {
  const rerun = () => { state.botA = $('#selA').value; state.botB = $('#selB').value; state.seed = parseInt($('#seedIn').value || '1', 10); log = runDuel(botById(state.botA), botById(state.botB), state.seed); state.cursor = 0; stopPlay(); render(); };
  $('#newDuel').onclick = rerun;
  $('#back').onclick = () => { state.cursor--; render(); };
  $('#step').onclick = () => { state.cursor++; render(); };
  $('#scrub').oninput = ev => { state.cursor = parseInt(ev.target.value, 10); render(); };
  $('#playPause').onclick = () => state.playing ? (stopPlay(), render()) : startPlay();
}
function startPlay() {
  state.playing = true;
  state.timer = setInterval(() => { if (state.cursor >= 59) { stopPlay(); } else state.cursor++; render(); }, 650);
  render();
}
function stopPlay() { state.playing = false; if (state.timer) clearInterval(state.timer); state.timer = null; }

function renderLeaderboard() {
  const seeds = [101, 202, 303, 404, 505];
  const { rows, matrix } = runRoundRobin(BUILTIN_BOTS, seeds);
  const maxPts = Math.max(...rows.map(r => r.points));
  $('#app').innerHTML = `<div class="kpi">
    <div class="card"><div class="n">${BUILTIN_BOTS.length}</div><div class="small">built-in bots</div></div>
    <div class="card"><div class="n">${BUILTIN_BOTS.length * (BUILTIN_BOTS.length - 1) * seeds.length}</div><div class="small">duels (each pair, both seat orders, ${seeds.length} seeds)</div></div>
    <div class="card"><div class="n" style="color:${botById(rows[0].id).color}">${esc(rows[0].name)}</div><div class="small">league leader</div></div>
    <div class="card"><div class="n">${rows[0].points} pts</div><div class="small">3 per win · 1 per draw</div></div></div>
  <div class="grid2">
   <div class="card"><h3>🏆 LEADERBOARD — ROUND-ROBIN, SEEDS ${seeds.join(', ')}</h3>
   <table><tr><th># Bot</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score</th><th></th></tr>
   ${rows.map((r, i) => `<tr><td>${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : (i + 1) + '.'} <b style="color:${botById(r.id).color}">${botById(r.id).glyph} ${esc(r.name)}</b><div class="small">${esc(botById(r.id).tagline)}</div></td>
   <td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td style="font-size:20px"><b>${r.points}</b></td><td>${r.avgScore.toFixed(1)}</td>
   <td style="width:26%"><div class="bar"><i style="width:${r.points / maxPts * 100}%;background:${botById(r.id).color}"></i></div></td></tr>`).join('')}</table></div>
   <div class="card"><h3>⚔️ HEAD-TO-HEAD (avg score diff, row vs column)</h3>
   <table class="heat"><tr><th></th>${BUILTIN_BOTS.map(b => `<th style="color:${b.color}">${esc(b.name)}</th>`).join('')}</tr>
   ${BUILTIN_BOTS.map(a => `<tr><td style="color:${a.color}"><b>${esc(a.name)}</b></td>${BUILTIN_BOTS.map(b => {
     if (a.id === b.id) return '<td style="background:#141b45">—</td>';
     const m = matrix[a.id + '>' + b.id]; const d = m.avgDiff;
     return `<td style="background:${d > 2 ? '#14532d' : d < -2 ? '#5b1530' : '#232d6b'}">${d > 0 ? '+' : ''}${d.toFixed(1)}<div class="small">${m.wins}W ${m.draws}D ${m.losses}L</div></td>`;
   }).join('')}</tr>`).join('')}</table>
   <div class="small" style="margin-top:8px">Every duel = same 30 orders played twice with seats swapped, so Seat-A tie priority cannot skew the league. Re-run any pairing in Arena with the same seed to replay it order by order.</div></div>
  </div>
  <div class="grid3" style="grid-template-columns:repeat(6,1fr);margin-top:12px">
   ${BUILTIN_BOTS.map(b=>`<div class="card" style="border-color:${b.color};text-align:center"><div style="font-size:30px">${b.glyph}</div><b style="color:${b.color}">${esc(b.name)}</b><div class="small">${esc(b.tagline)}</div></div>`).join('')}
  </div>`;
}

function renderVersions() {
  const pair = VERSION_PAIRS[state.versionPair];
  const opponents = BUILTIN_BOTS.filter(b => ![pair.x.id, pair.y.id].includes(b.id) && b.name.split(' ')[0] !== pair.x.name.split(' ')[0]).slice(0, 3);
  const seeds = [101, 202, 303, 404, 505];
  const cmp = compareBotVersions(pair.x, pair.y, opponents, seeds);
  const maxScore = Math.max(...cmp.perOpponent.flatMap(r => [r.xScore, r.yScore]));
  $('#app').innerHTML = `<div class="controls"><label>Version pair
    <select id="pairSel">${VERSION_PAIRS.map((p, i) => `<option value="${i}" ${i === state.versionPair ? 'selected' : ''}>${p.label}</option>`).join('')}</select></label>
    <span class="pill" style="background:#2ee6a8;color:#04240f">Same 3 opponents · same seeds ${seeds.join(', ')} · identical order sequences</span>
    <span class="pill" style="background:${cmp.totalDiff >= 0 ? '#ffcf3f' : '#ff5d8f'};color:#191100">${esc(pair.y.name)} total diff ${cmp.totalDiff >= 0 ? '+' : ''}${cmp.totalDiff} pts vs ${esc(pair.x.name)}</span></div>
  <div class="grid3" style="grid-template-columns:1fr 1fr 1fr">
   ${cmp.perOpponent.map(r => `<div class="card"><h3>VS ${esc(r.opponent.name.toUpperCase())} ${r.opponent.glyph}</h3>
     <div class="small">${esc(pair.x.name)}</div><div class="bar"><i style="width:${r.xScore / maxScore * 100}%;background:#8b96c9"></i></div>
     <div style="font-size:26px;font-weight:900">${r.xScore} <span class="small">pts · ${r.xWins} duel wins</span></div>
     <div class="small">${esc(pair.y.name)}</div><div class="bar"><i style="width:${r.yScore / maxScore * 100}%;background:${pair.y.color}"></i></div>
     <div style="font-size:26px;font-weight:900;color:${pair.y.color}">${r.yScore} <span class="small">pts · ${r.yWins} duel wins</span></div>
     <div class="pill" style="background:${r.diff >= 0 ? '#14532d' : '#5b1530'}">${r.diff >= 0 ? '▲ +' : '▼ '}${r.diff} pts · ${r.changedOrders.length} orders changed</div></div>`).join('')}
  </div>
  <div class="grid2" style="margin-top:12px">
   <div class="card"><h3>🔀 ORDERS WHERE THE RESULT CHANGED (${cmp.changed.length})</h3>
   <table><tr><th>Seed</th><th>Order</th><th>Size/Ceil</th><th>Opponent</th><th>${esc(pair.x.name)} bid</th><th>${esc(pair.y.name)} bid</th><th>Flip</th></tr>
   ${[...cmp.changed].sort((a,b)=>(b.xWon!==b.yWon)-(a.xWon!==a.yWon)).slice(0, 14).map(c => `<tr><td>${c.seed}</td><td>P${c.playing} #${c.index + 1}</td><td>${c.size}📦 ≤${c.ceiling}</td><td>${esc(botById(c.opp).name)}</td>
   <td>${c.xBid ?? 'pass'} ${c.xWon ? '🏆' : ''}</td><td>${c.yBid ?? 'pass'} ${c.yWon ? '🏆' : ''}</td><td>${c.xWon !== c.yWon ? (c.yWon ? 'gained ✅' : 'lost ❌') : 'bid only'}</td></tr>`).join('')}</table></div>
   <div class="card"><h3>🛠 DEVELOPER — BOT INTERFACE + LOG JSON</h3>
   <pre style="font-size:11.5px;margin:0">${esc(BOT_INTERFACE_DOC)}</pre>
   <div class="small" style="margin-top:6px">Full export/import on the Developer tab. Current duel hash <b class="hash">#${log.hash}</b> · seed <b class="seedv">${log.seed}</b></div></div>
  </div>`;
  $('#pairSel').onchange = e => { state.versionPair = parseInt(e.target.value, 10); render(); };
}

function renderDeveloper() {
  $('#app').innerHTML = `<div class="grid2">
   <div class="card"><h3>🛠 BOT INTERFACE — WRITE YOUR OWN BOT</h3><pre>${esc(BOT_INTERFACE_DOC)}</pre>
   <div class="small">Add a bot: drop a factory like <code>sprintBot()</code> into <code>game/src/bots.js</code> and add it to <code>BUILTIN_BOTS</code> — it instantly appears in Arena, Leaderboard and Version comparison. Bots must be deterministic: use <code>state.random</code> (seeded), never <code>Math.random()</code>.</div>
   <h3 style="margin-top:14px">🎛 TRY A CUSTOM BOT (no code)</h3>
   <div class="controls"><label>Margin over cost <input id="custMargin" type="number" value="3" min="1" max="15" style="width:70px"></label>
   <label>Pass if ceiling−cost &lt; <input id="custPass" type="number" value="4" min="0" max="20" style="width:70px"></label>
   <button class="btn gold" id="custGo">Duel vs Taktik v2</button></div><div id="custOut" class="small"></div></div>
   <div class="card"><h3>🧾 DUEL LOG — JSON EXPORT / IMPORT</h3>
   ${seedHashStrip(false)}
   <textarea id="logJson">${esc(exportDuelLogJson(log))}</textarea>
   <div class="controls" style="margin-top:8px"><button class="btn alt" id="dlLog">⬇ Download log JSON</button>
   <button class="btn" id="impLog">⬆ Import pasted log &amp; verify hash</button></div>
   <div id="impOut" class="small">Import re-hashes the log: a tampered or re-run log will not match its stored hash.</div></div></div>`;
  $('#dlLog').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([exportDuelLogJson(log)], { type: 'application/json' }));
    a.download = 'botarena-seed' + log.seed + '-' + log.hash + '.json'; a.click(); URL.revokeObjectURL(a.href);
  };
  $('#impLog').onclick = () => {
    try {
      const imported = importDuelLogJson($('#logJson').value);
      log = imported; state.seed = imported.seed; state.cursor = 0;
      $('#impOut').innerHTML = imported.hashVerified
        ? '✅ Hash verified: <b class="hash">#' + imported.hash + '</b> — this log is exactly reproducible from seed ' + imported.seed + '. Open Replay to step through it.'
        : '⚠️ Hash mismatch: stored #' + imported.hash + ' vs recomputed #' + imported.recomputedHash + ' — log was altered.';
    } catch (err) { $('#impOut').textContent = '❌ ' + err.message; }
  };
  $('#custGo').onclick = () => {
    const margin = parseInt($('#custMargin').value, 10), passBelow = parseInt($('#custPass').value, 10);
    const custom = { id: 'custom', name: 'Custom', tagline: 'margin ' + margin, color: '#ffffff', glyph: '★',
      bid: s => (s.myCapacity < s.size || s.ceiling - s.cost < passBelow || s.cost + margin > s.ceiling ? null : s.cost + margin) };
    const seeds = [101, 202, 303, 404, 505];
    let wins = 0, mine = 0, theirs = 0;
    seeds.forEach(seed => { const l = runDuel(custom, botById('taktik-v2'), seed); mine += l.totalX; theirs += l.totalY; if (l.winner === 'custom') wins++; });
    $('#custOut').innerHTML = `Custom (margin ${margin}, pass &lt; ${passBelow}) vs Taktik v2 over ${seeds.length} seeds: <b>${mine}–${theirs} pts, ${wins}/${seeds.length} duel wins</b>. Tune and re-run — same seeds, so differences are pure strategy.`;
  };
}

const SCREENS = [['arena', '⚔️ Arena'], ['replay', '⏪ Replay'], ['leaderboard', '🏆 Leaderboard'], ['versions', '🔀 Versions'], ['developer', '🛠 Developer']];
function render() {
  $('#tabs').innerHTML = SCREENS.map(([id, label]) => `<button data-s="${id}" class="${state.screen === id ? 'on' : ''}">${label}</button>`).join('');
  document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => { stopPlay(); state.screen = b.dataset.s; render(); });
  if (state.screen === 'arena') renderArena(false);
  else if (state.screen === 'replay') renderArena(true);
  else if (state.screen === 'leaderboard') renderLeaderboard();
  else if (state.screen === 'versions') renderVersions();
  else renderDeveloper();
}
render();
window.__botarena = { runDuel, hashDuelLog, getLog: () => log };
