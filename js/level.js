/* ============ 剑影江湖 · Roguelike 关卡生成器 ============ */
(function (NS) {
  'use strict';

  /* 场景主题（国潮重彩配色） */
  NS.THEMES = [
    {
      id: 'tavern', name: '客栈', decor: 'lantern',
      sky: ['#2a1013', '#7d2a18', '#e0762f'], far: '#3d1517', mid: '#5b2119', near: '#7a2f1e',
      solid: '#2b1415', solidTop: '#e8b44a', edge: '#ffd97a',
      plat: '#8e1b22', platTop: '#e8b44a', spike: '#7fae5a', fog: 'rgba(224,118,47,.10)', glow: '#ffcf7a'
    },
    {
      id: 'bamboo', name: '竹林', decor: 'bamboo',
      sky: ['#0d1a14', '#1f4433', '#7fae5a'], far: '#123024', mid: '#1b4432', near: '#26583e',
      solid: '#16241d', solidTop: '#9fd07a', edge: '#d8f0b4',
      plat: '#3d6b3f', platTop: '#a8d97a', spike: '#c9d94a', fog: 'rgba(127,174,90,.10)', glow: '#d9f5a8'
    },
    {
      id: 'roof', name: '屋脊', decor: 'roof',
      sky: ['#0a1526', '#1c3a5e', '#6d8fb5'], far: '#0e2033', mid: '#16314c', near: '#1f4463',
      solid: '#18202e', solidTop: '#8fb6d8', edge: '#d5e8f7',
      plat: '#2e7c9b', platTop: '#8fd0ea', spike: '#9ec7e0', fog: 'rgba(109,143,181,.10)', glow: '#cfeaff'
    },
    {
      id: 'cliff', name: '悬崖', decor: 'cloud',
      sky: ['#1b0d1e', '#7a2f4a', '#f0a05a'], far: '#33162c', mid: '#4d2038', near: '#6b2c3f',
      solid: '#241520', solidTop: '#f0c07a', edge: '#ffe6bd',
      plat: '#8e1b22', platTop: '#ffd08a', spike: '#b06a8a', fog: 'rgba(240,160,90,.10)', glow: '#ffd9a8'
    },
    {
      id: 'tomb', name: '地宫', decor: 'torch',
      sky: ['#070d14', '#123244', '#2e7c9b'], far: '#0a1a24', mid: '#103042', near: '#17455c',
      solid: '#101c24', solidTop: '#6fb6cf', edge: '#bfe6f5',
      plat: '#1f5f78', platTop: '#7fd0e8', spike: '#8fb0c0', fog: 'rgba(46,124,155,.12)', glow: '#a8e4f5'
    },
    {
      id: 'market', name: '夜市', decor: 'lantern',
      sky: ['#170a1c', '#5c1636', '#e0562f'], far: '#26102a', mid: '#3d1732', near: '#55213a',
      solid: '#1d1119', solidTop: '#ffc36b', edge: '#ffe2ab',
      plat: '#a3342f', platTop: '#ffd98a', spike: '#e0a05a', fog: 'rgba(224,86,47,.12)', glow: '#ffd0a0'
    }
  ];

  /* 瓦片字符：
     .空 #实体 =单向平台 ^竹刺 o铜钱 B宝箱 C灯笼(存档) F传送门 P出生
     E喽啰 <飞镖器(向左) X火油 R落石 L滚木
  */
  NS.HAZARDS = '^<XRL';

  NS.generate = function (seed, layer) {
    const rng = NS.makeRng(seed * 7919 + layer * 104729);
    const H = 18;
    const W = 104 + Math.min(56, layer * 6);
    const g = [];
    for (let y = 0; y < H; y++) g.push(new Array(W).fill('.'));
    const diff = NS.clamp((layer - 1) / 7, 0, 1);

    const set = (x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < H) g[y][x] = c; };
    const get = (x, y) => (x >= 0 && x < W && y >= 0 && y < H ? g[y][x] : '.');
    const ground = (x0, x1, yy) => {
      for (let x = x0; x <= x1; x++) for (let k = yy; k < H; k++) set(x, k, '#');
    };

    let x = 2, y = 12, preferDown = 0, lastFeat = '', lastCheck = 0;

    /* ---- 起点 ---- */
    ground(0, 9, y);
    set(4, y - 1, 'P');
    x = 10;

    /* ---- 地形片段 ---- */
    const fFlat = () => {
      const len = 5 + Math.floor(rng() * 5);
      ground(x, x + len - 1, y);
      for (let i = 1; i < len - 1; i++) if (rng() < .45 && get(x + i, y - 1) === '.') set(x + i, y - 1, 'o');
      if (rng() < .28 + diff * .35) set(x + 2 + Math.floor(rng() * (len - 3)), y - 1, 'E');
      x += len;
    };

    const fGap = () => {
      const w = 2 + Math.floor(rng() * (1 + Math.round(diff * 2)));
      for (let i = 0; i < w; i++) {
        const t = (i + .5) / w;
        set(x + i, y - 1 - Math.round(Math.sin(t * Math.PI) * 2), 'o');
      }
      x += w;
    };

    const fStepUp = () => { const h = 1 + Math.floor(rng() * 2); y = Math.max(5, y - h); ground(x, x + 3, y); x += 3; };
    const fStepDown = () => { const h = 1 + Math.floor(rng() * 3); y = Math.min(15, y + h); ground(x, x + 3, y); x += 3; };

    const fPlatformHop = () => {
      const len = 8 + Math.floor(rng() * 5);
      ground(x, x + len - 1, y);
      let px = x + 1;
      while (px < x + len - 3) {
        const w = 3 + Math.floor(rng() * 2);
        for (let i = 0; i < w; i++) set(px + i, y - 3, '=');
        for (let i = 0; i < w; i++) if (rng() < .5) set(px + i, y - 4, 'o');
        px += w + 2 + Math.floor(rng() * 2);
      }
      x += len;
    };

    const fSpikes = () => {
      const len = 6 + Math.floor(rng() * 4);
      ground(x, x + len - 1, y);
      let run = 0;
      for (let i = 1; i < len - 1; i++) {
        if (rng() < .5 && run < 2) { set(x + i, y - 1, '^'); run++; }
        else { run = 0; if (rng() < .45) set(x + i, y - 1, 'o'); }
      }
      if (rng() < .75) {                       // 上方安全路线
        const px = x + 2;
        for (let i = 0; i < 4; i++) set(px + i, y - 4, '=');
        set(px + 1, y - 5, 'o'); set(px + 2, y - 5, 'o');
      }
      x += len;
    };

    const fFork = () => {                      // 岔路：上路藏宝，下路凶险
      const len = 11 + Math.floor(rng() * 6);
      ground(x, x + len - 1, y);
      let px = x + 1;
      while (px < x + len - 5) {
        const w = 3 + Math.floor(rng() * 2);
        for (let i = 0; i < w; i++) set(px + i, y - 4, '=');
        if (rng() < .55) set(px + (w >> 1), y - 5, 'o');
        px += w + 2;
      }
      const bx = x + len - 4;
      for (let i = 0; i < 3; i++) set(bx + i, y - 4, '=');
      set(bx + 1, y - 5, 'B');
      for (let i = 3; i < len - 5; i += 4) if (rng() < .45 + diff * .3) set(x + i, y - 1, rng() < .5 ? 'X' : '^');
      x += len;
    };

    const fShaft = () => {                     // 竖井：飞檐走壁向上，顶有宝箱
      const top = Math.max(5, y - 6);
      const w0 = x + 1, w1 = x + 5;
      ground(x, x + 6, y);
      for (let yy = top; yy <= y - 2; yy++) { set(w0, yy, '#'); set(w1, yy, '#'); }
      for (let i = w0; i <= w1; i++) set(i, top - 1, '=');
      set(x + 3, top - 2, 'B');
      for (let yy = y - 3; yy > top; yy -= 2) set(x + 2 + (yy % 2), yy, 'o');
      y = top - 1;
      x += 7;
      preferDown = 2;
    };

    const fVent = () => {
      const len = 8 + Math.floor(rng() * 4);
      ground(x, x + len - 1, y);
      const n = 1 + Math.floor(rng() * 2 + diff * 2);
      let last = -9;
      for (let k = 0; k < n; k++) {
        const px = x + 2 + Math.floor(rng() * (len - 4));
        if (px - last < 3) continue;
        set(px, y - 1, 'X');
        last = px;
      }
      x += len;
    };

    const fShooter = () => {
      const len = 9 + Math.floor(rng() * 4);
      ground(x, x + len - 1, y);
      const wx = x + len - 3;
      for (let yy = y - 2; yy <= y - 1; yy++) set(wx, yy, '#');
      set(wx, y - 3, '<');
      for (let i = 1; i < len - 4; i++) if (rng() < .35) set(x + i, y - 1, 'o');
      x += len;
    };

    const fRoller = () => {
      const len = 10 + Math.floor(rng() * 4);
      ground(x, x + len - 1, y);
      set(x + 2, y - 1, 'L');
      x += len;
    };

    const fRocks = () => {
      const len = 10 + Math.floor(rng() * 4);
      ground(x, x + len - 1, y);
      const n = 1 + Math.floor(rng() * 2);
      for (let k = 0; k < n; k++) set(x + 3 + k * 5, y - 1, 'R');
      for (let i = 1; i < len - 1; i += 3) if (rng() < .4) set(x + i, y - 1, 'o');
      x += len;
    };

    const fCheck = () => { ground(x, x + 4, y); set(x + 2, y - 1, 'C'); lastCheck = x; x += 4; };

    const FEATS = [
      { w: 3.0, fn: fFlat, id: 'flat' },
      { w: 1.8 + diff, fn: fGap, id: 'gap' },
      { w: 2.0, fn: fStepUp, id: 'up' },
      { w: 2.0, fn: fStepDown, id: 'down' },
      { w: 2.0, fn: fPlatformHop, id: 'hop' },
      { w: 1.0 + diff * 1.6, fn: fSpikes, id: 'spike' },
      { w: 1.2 + diff * .9, fn: fFork, id: 'fork' },
      { w: .8 + diff * .7, fn: fShaft, id: 'shaft' },
      { w: .6 + diff * 1.5, fn: fVent, id: 'vent' },
      { w: .4 + diff * 1.2, fn: fShooter, id: 'shoot' },
      { w: .5 + diff * 1.0, fn: fRoller, id: 'roll' },
      { w: .5 + diff * 1.0, fn: fRocks, id: 'rock' }
    ];

    let guard = 0;
    while (x < W - 18 && guard++ < 300) {
      if (x - lastCheck > 36) { fCheck(); continue; }
      if (preferDown > 0) { preferDown--; fStepDown(); lastFeat = 'down'; continue; }
      let total = 0;
      for (const f of FEATS) {
        let w = f.w;
        if (f.id === 'gap' && lastFeat === 'gap') w = 0;
        if (f.id === 'shaft' && y < 9) w = 0;
        if (f.id === 'up' && y <= 6) w = 0;
        if (f.id === 'down' && y >= 14) w *= .4;
        total += w;
      }
      let r = rng() * total, chosen = FEATS[0];
      for (const f of FEATS) {
        let w = f.w;
        if (f.id === 'gap' && lastFeat === 'gap') w = 0;
        if (f.id === 'shaft' && y < 9) w = 0;
        if (f.id === 'up' && y <= 6) w = 0;
        if (f.id === 'down' && y >= 14) w *= .4;
        r -= w;
        if (r <= 0) { chosen = f; break; }
      }
      chosen.fn();
      lastFeat = chosen.id;
    }

    /* ---- 收尾：终点传送门 ---- */
    ground(x, W - 1, y);
    const exX = W - 9;
    set(exX, y - 1, 'F');
    for (let i = exX - 3; i < exX + 3; i++) set(i, y - 3, '=');
    set(exX - 1, y - 4, 'o'); set(exX, y - 4, 'o');

    /* ---- 驿站（客栈）：坐下存档并回满气血 ---- */
    const inns = [];
    for (const frac of [.34, .72]) {
      const ix = Math.floor(W * frac);
      let ty = -1;
      for (let yy = 0; yy < H; yy++) if (g[yy][ix] === '#') { ty = yy; break; }
      if (ty > 1 && g[ty - 1][ix] === '.') { g[ty - 1][ix] = 'I'; inns.push({ x: ix, y: ty - 1 }); }
    }
    /* 保底：若两处都落在坑上，向前扫描直到找到可落脚的地面 */
    if (!inns.length) {
      for (let ix = 14; ix < W - 14; ix++) {
        let ty = -1;
        for (let yy = 0; yy < H; yy++) if (g[yy][ix] === '#') { ty = yy; break; }
        if (ty > 1 && g[ty - 1][ix] === '.') { g[ty - 1][ix] = 'I'; inns.push({ x: ix, y: ty - 1 }); break; }
      }
    }

    /* ---- 敌人布置：地面段放近战，平台上方放飞贼 ---- */
    const spawns = [];
    const r2 = NS.makeRng(seed * 31 + layer * 977);
    const pool = ['dao', 'dao', 'gong', 'fu', 'dun'];
    if (layer >= 2) pool.push('bao', 'fei');
    if (layer >= 3) pool.push('ju', 'ju', 'elite');
    if (layer >= 5) pool.push('elite', 'fu', 'gong');

    for (let cx = 12; cx < W - 14; cx += 7 + Math.floor(r2() * 7)) {
      let ty = -1;
      for (let yy = 0; yy < H; yy++) if (g[yy][cx] === '#' && g[yy - 1] !== undefined && g[yy - 1][cx] === '.') { ty = yy; break; }
      if (ty < 0) continue;
      if (r2() > .72) continue;
      const t = pool[Math.floor(r2() * pool.length)];
      if (t === 'fei') spawns.push({ x: cx, y: ty - 4, type: t });
      else spawns.push({ x: cx, y: ty - 1, type: t });
    }

    const theme = NS.THEMES[(seed + layer) % NS.THEMES.length];
    return { grid: g, W, H, theme, seed, layer, spawns, inns, boss: null };
  };

  /* ---------- BOSS 竞技场 ---------- */
  NS.generateArena = function (seed, layer) {
    const rng = NS.makeRng(seed * 13 + layer * 7919);
    const H = 18, W = 46;
    const g = [];
    for (let y = 0; y < H; y++) g.push(new Array(W).fill('.'));
    const set = (x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < H) g[y][x] = c; };

    const FLOOR = 13;
    for (let x = 0; x < W; x++) for (let y = FLOOR; y < H; y++) set(x, y, '#');
    for (let y = 2; y < H; y++) { set(0, y, '#'); set(1, y, '#'); set(W - 1, y, '#'); set(W - 2, y, '#'); }
    /* 两侧高台 */
    for (let i = 0; i < 6; i++) { set(7 + i, 9, '='); set(W - 13 + i, 9, '='); }
    for (let i = 0; i < 5; i++) set(20 + i, 6, '=');
    /* 中央台阶 */
    for (let i = 0; i < 3; i++) { set(15 + i, 11, '#'); set(28 + i, 11, '#'); }
    /* 装饰灯笼 */
    set(5, FLOOR - 1, 'T'); set(W - 6, FLOOR - 1, 'T');

    const boss = NS.BOSSES.find(b => b.layer === layer) || NS.BOSSES[0];
    const theme = NS.THEMES[(seed + layer) % NS.THEMES.length];
    return {
      grid: g, W, H, theme, seed, layer,
      spawns: [], inns: [], boss,
      spawn: { x: 4, y: FLOOR - 1 },
      exit: { x: W - 8, y: FLOOR - 1 }
    };
  };
})(window.JY);
