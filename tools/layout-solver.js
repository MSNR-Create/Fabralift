// Fabralift layout solver (test harness, not part of the game).
// Evaluate inside the game page: (solver)({seed, diff, mx, rot, order}) -> {ok, count, time}
// Places a compact factory template around the launch pad, then routes every
// demand (ore/coal -> machine) with drills + belts (+ bridges) by Dijkstra.
(args) => {
  const { seed, diff, mx, order, rot = 0, ox = 0, oy = 0, wr = 3, wo = 2, wc = 4 } = args;
  const F = __fab; F.newRun(seed, diff, false);
  const G = F.G, W = G.w, H = G.h, LIM = F.DIFF[diff].limit; F.DIFF[diff].limit = 0;
  const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
  const hub = !!(ox || oy); // factory block centred on a hub belt at pad+(ox,oy) instead of on the pad
  const px = G.pad.x + ox, py = G.pad.y + oy;
  const key = (x, y) => x + ',' + y;
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const free = (x, y) => inb(x, y) && !G.rock[y][x] && !G.b[key(x, y)];
  const md = d => (mx && (d === 1 || d === 3)) ? 4 - d : d;
  const T = {
    easy: [['GF', 'gear', 0, -1, 2], ['FG', 'furnace', 0, -2, 2], ['C', 'circuit', 0, 1, 0], ['FC', 'furnace', 0, 2, 0], ['FB', 'furnace', -1, 0, 1], ['E1', 'belt', 1, 0, 3]],
    normal: [['GF', 'gear', 0, -1, 2], ['FG', 'furnace', 0, -2, 2], ['FS', 'furnace', -1, 0, 1], ['FP', 'furnace', -2, 0, 1],
      ['C', 'circuit', 0, 1, 0], ['FC', 'furnace', 0, 2, 0], ['E1', 'belt', 1, 0, 3], ['E2', 'belt', 2, 0, 3], ['FB', 'furnace', 2, 1, 0]],
    hard: [['A', 'assembler', 0, -1, 2], ['GF', 'gear', -1, -1, 1], ['F1', 'furnace', -2, -1, 1], ['FS1', 'furnace', 0, -2, 2], ['F2', 'furnace', 0, -3, 2],
      ['C1', 'circuit', 1, -1, 3], ['F3', 'furnace', 2, -1, 3], ['FS2', 'furnace', -1, 0, 1], ['F4', 'furnace', -2, 0, 1],
      ['E1', 'belt', 1, 0, 3], ['E2', 'belt', 2, 0, 3], ['E3', 'belt', 3, 0, 3], ['FB', 'furnace', 2, 1, 0], ['C2', 'circuit', 3, 1, 0], ['F5', 'furnace', 3, 2, 0]]
  }[diff];
  // one coal feed per touching-furnace cluster
  const D = {
    easy: [['FG', 'iron'], ['FC', 'iron'], ['FC', 'copper'], ['FB', 'stone'], ['PAD', 'coal']],
    normal: [['FG', 'coal'], ['FP|FS', 'coal'], ['FC', 'coal'], ['FB', 'coal'], ['PAD', 'coal'],
      ['FG', 'iron'], ['FP', 'iron'], ['FC', 'iron'], ['FC', 'copper'], ['FB', 'stone']],
    hard: [['F1|F4|FS2', 'coal'], ['F2|FS1', 'coal'], ['F3', 'coal'], ['FB', 'coal'], ['F5', 'coal'], ['PAD', 'coal'],
      ['F1', 'iron'], ['F2', 'iron'], ['F3', 'iron'], ['F3', 'copper'], ['F4', 'iron'], ['F5', 'iron'], ['F5', 'copper'], ['FB', 'stone'], ['PAD', 'crystal']]
  }[diff];
  const fail = r => { F.DIFF[diff].limit = LIM; return { ok: false, why: r }; };
  for (const k in G.b) if (G.b[k].t !== 'pad') delete G.b[k];
  const pos = {}; const routeOf = {};
  const HUB = { easy: { dir: 2 }, normal: { dir: 1, flip: ['E1', 'E2'] }, hard: { dir: 2 } }[diff];
  const rotP = (dx, dy, d) => { let ax = mx ? -dx : dx, ay = dy, ad = md(d); for (let r = 0; r < rot; r++) { [ax, ay] = [-ay, ax]; ad = (ad + 1) % 4; } return [px + ax, py + ay, ad]; };
  let exitStart = null, hubDir = 0;
  if (hub) {
    const [hx, hy, hd] = rotP(0, 0, HUB.dir); if (!free(hx, hy)) return fail('hub');
    F.place('belt', hx, hy, hd, true); hubDir = hd;
  }
  for (let [n, t, dx, dy, d] of T) {
    if (hub && HUB.flip && HUB.flip.includes(n)) d = 1;
    let ax = mx ? -dx : dx, ay = dy, ad = md(d);
    for (let r = 0; r < rot; r++) { [ax, ay] = [-ay, ax]; ad = (ad + 1) % 4; }
    const x = px + ax, y = py + ay;
    if (!free(x, y)) return fail('template ' + n);
    F.place(t, x, y, ad, true); pos[n] = { x, y };
  }
  pos.PAD = { x: G.pad.x, y: G.pad.y };
  if (hub) { // route the block's output stream to the pad
    let sx = px, sy = py, sd = hubDir;
    if (HUB.flip) { const last = pos[HUB.flip[HUB.flip.length - 1]]; sx = last.x; sy = last.y; }
    const fx = sx + DX[sd], fy = sy + DY[sd];
    const atPad = (x, y) => x === G.pad.x && y === G.pad.y;
    if (!atPad(fx, fy)) {
      if (!free(fx, fy)) return fail('exit');
      const res0 = {}; for (const n in pos) { if (n === 'PAD') continue; const p = pos[n]; for (let d = 0; d < 4; d++) res0[key(p.x + DX[d], p.y + DY[d])] = 1; }
      const prevE = {}, dist = {}, doneE = {}; prevE[key(fx, fy)] = 'S'; dist[key(fx, fy)] = 0; let goal = null;
      while (!goal) {
        let u = null, ud = 1e9; for (const k in dist) if (!doneE[k] && dist[k] < ud) { ud = dist[k]; u = k; }
        if (!u) break; doneE[u] = 1; const [x, y] = u.split(',').map(Number);
        for (let d = 0; d < 4; d++) { const nx = x + DX[d], ny = y + DY[d]; if (atPad(nx, ny)) { goal = [x, y, d]; break; } }
        if (goal) break;
        for (let d = 0; d < 4; d++) { const nx = x + DX[d], ny = y + DY[d], nk = key(nx, ny); if (!free(nx, ny)) continue;
          const c = ud + 1 + (res0[nk] ? 5 : 0) + (G.res[ny][nx] ? 2 : 0); if (dist[nk] === undefined || c < dist[nk]) { dist[nk] = c; prevE[nk] = [x, y, d]; } }
      }
      if (!goal) return fail('exit');
      let [cx, cy, cd] = goal;
      while (true) { F.place('belt', cx, cy, cd, true); const pr = prevE[key(cx, cy)]; if (pr === 'S') break; [cx, cy, cd] = pr; }
    }
    for (const k in G.b) { const b = G.b[k]; if (b.t === 'belt') routeOf[k] = { tg: 'PAD', kind: 'any' }; }
  }
  const reserved = {};
  for (const n in pos) { const p = pos[n]; for (let d = 0; d < 4; d++) { const x = p.x + DX[d], y = p.y + DY[d]; if (free(x, y)) reserved[key(x, y)] = (reserved[key(x, y)] || 0) + 1; } }
  for (const n of ['E1', 'E2', 'E3']) if (pos[n]) routeOf[key(pos[n].x, pos[n].y)] = { tg: 'PAD', kind: 'any' };
  let dem;
  { let sd = order || 1; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const sh = a => { if (order) for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const isFuel = d => d[1] === 'coal' && d[0] !== 'PAD';
    dem = args.coalLast ? sh(D.filter(d => !isFuel(d))).concat(sh(D.filter(isFuel))) : sh(D.filter(isFuel)).concat(sh(D.filter(d => !isFuel(d)))); }
  const isOre = (x, y) => !!G.res[y][x];
  for (const [tg, ore] of dem) {
    const kind = ore === 'coal' && tg !== 'PAD' ? 'coal' : (tg === 'PAD' ? 'any' : 'ore');
    const sinks = [];
    for (const one of tg.split('|')) {
      const tpos = pos[one]; const tb = G.b[key(tpos.x, tpos.y)];
      const outCell = tb && tb.t !== 'pad' ? key(tpos.x + DX[tb.d], tpos.y + DY[tb.d]) : null;
      for (let d = 0; d < 4; d++) { const x = tpos.x + DX[d], y = tpos.y + DY[d]; if (key(x, y) !== outCell) sinks.push({ x, y, dirInto: (d + 2) % 4 }); }
    }
    for (const k in routeOf) {
      const r = routeOf[k]; if (r.tg !== tg || (r.kind !== kind && r.kind !== 'any')) continue;
      const [ex, ey] = k.split(',').map(Number); const eb = G.b[k];
      for (let d = 0; d < 4; d++) { if (eb && eb.d === d) continue; sinks.push({ x: ex + DX[d], y: ey + DY[d], dirInto: (d + 2) % 4 }); }
    }
    let best = null;
    for (const s of sinks) if (free(s.x, s.y) && isOre(s.x, s.y) && G.res[s.y][s.x].t === ore) { if (!best || best.cost > 1) best = { cost: 1, drill: s, dir: s.dirInto }; }
    const D2 = {}, P2 = {}, done = {};
    for (const s of sinks) if (free(s.x, s.y)) { const k = key(s.x, s.y); const c = isOre(s.x, s.y) ? 3 : 1; if (D2[k] === undefined || D2[k] > c) { D2[k] = c; P2[k] = { dir: s.dirInto }; } }
    while (true) {
      let u = null, ud = 1e9;
      for (const k in D2) if (!done[k] && D2[k] < ud) { ud = D2[k]; u = k; }
      if (!u || ud > 70) break;
      if (best && ud + 1 >= best.cost) break;
      done[u] = 1; const [ux, uy] = u.split(',').map(Number);
      for (let d = 0; d < 4; d++) {
        const vx = ux + DX[d], vy = uy + DY[d]; if (!free(vx, vy)) continue;
        const vk = key(vx, vy); const dirToU = (d + 2) % 4;
        if (isOre(vx, vy) && G.res[vy][vx].t === ore) { const c = ud + 1; if (!best || c < best.cost) best = { cost: c, drillAt: { x: vx, y: vy }, dir: dirToU, end: u }; }
        const c = ud + 1 + (isOre(vx, vy) ? wo : 0) + (reserved[vk] ? wr * reserved[vk] : 0) + (G.res[vy][vx] && G.res[vy][vx].t === 'coal' ? wc : 0);
        if (D2[vk] === undefined || c < D2[vk]) { D2[vk] = c; P2[vk] = { next: u, dir: dirToU }; }
      }
      for (let e = 0; e < 4; e++) { // bridge B=u-2e jumps over u-e, lands on u
        if (P2[u].dir === (e + 2) % 4) continue;
        const bx = ux - 2 * DX[e], by = uy - 2 * DY[e], qx = bx - DX[e], qy = by - DY[e];
        if (!free(bx, by) || !free(qx, qy) || free(ux - DX[e], uy - DY[e])) continue;
        const bk = key(bx, by), qk = key(qx, qy); const c = ud + 2 + (isOre(qx, qy) ? 2 : 0);
        if (isOre(qx, qy) && G.res[qy][qx].t === ore) { if (!best || ud + 2 < best.cost) best = { cost: ud + 2, drillAt: { x: qx, y: qy }, dir: e, end: bk, pre: { next: u, dir: e, bridge: 1 } }; }
        if (D2[qk] === undefined || c < D2[qk]) { D2[qk] = c; P2[qk] = { next: bk, dir: e, viaBridge: { k: bk, next: u, dir: e } }; }
      }
    }
    if (!best) return fail('route ' + tg + ' ' + ore);
    if (best.drill) { F.place('drill', best.drill.x, best.drill.y, best.dir, true); continue; }
    F.place('drill', best.drillAt.x, best.drillAt.y, best.dir, true);
    let k = best.end; let p = best.pre || P2[k];
    while (k) {
      const [x, y] = k.split(',').map(Number);
      if (p.bridge) F.place('bridge', x, y, p.dir, true);
      else { F.place('belt', x, y, p.dir, true); routeOf[k] = { tg, kind }; }
      if (p.viaBridge) { k = p.viaBridge.k; p = { bridge: 1, dir: p.viaBridge.dir, next: p.viaBridge.next }; continue; }
      k = p.next; p = k ? P2[k] : null;
    }
  }
  const count = F.bCount();
  let t = 0; while (!G.done && t < 60 * 60 * 20) { F.step(1 / 60); t++; }
  F.DIFF[diff].limit = LIM;
  return { ok: G.done, count, time: +G.time.toFixed(1) };
}
