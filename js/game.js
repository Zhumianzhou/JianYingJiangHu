/* ============ 剑影江湖 · 战斗引擎：连斩 / 剑气 / 护符 / BOSS / 驿站 ============ */
(function (NS) {
  'use strict';

  const TILE = 40, VW = 960, VH = 540;
  const clamp = NS.clamp, lerp = NS.lerp;
  const MAX_LAYER = 8;

  /* 物理 */
  const GRAVITY = 1900, MAX_FALL = 900;
  const RUN_MAX = 220, ACC_G = 2600, ACC_A = 1800, FRIC_G = 3000, FRIC_A = 700;
  const JUMP_V = -630, DJUMP_V = -560;
  const WALL_SLIDE = 130, WJ_VY = -660, WJ_VX = 320, WJ_LOCK = .16;
  const COYOTE = .1, BUFFER = .12;

  /* ================= 战斗参数总表 ================= */
  /* 统一修正属性：护符 / 肉鸽词条以后只改这里，数值立刻全局生效 */
  const ATK_MOD = {
    speed: 1,        // 攻速：前摇/有效帧/收招一起缩短
    reach: 1,        // 攻击距离倍率
    thirdDmg: 1,     // 第三段伤害倍率（护符「断金」会再乘 2）
    knock: 1,        // 击退倍率
    mpOnHit: 1,      // 命中回内力倍率
    crit: 0,         // 暴击率 0~1
    critMul: 1.6     // 暴击倍率
  };

  /* 每段剑招：
     w 前摇 / a 有效帧 / r 收招 / reach 距离 / dmg 加伤 / lunge 命中帧突进
     knock 击退 / freeze 顿帧 / shake 震屏 / sword 剑长系数 / move 期间移动控制
     pose：三个关键姿态（局部坐标：原点=脚底中心，+x 为角色正面，-y 向上）
       idle 平常持剑 / cock 起手收剑 / hit 命中末梢 */
  const SLASH = {
    h: [
      /* 一段·快斩：后下方收剑 → 前上方快斩 */
      {
        w: .040, a: .085, r: .100, reach: 52, dmg: 1, lunge: 0, knock: 150,
        freeze: .045, shake: 2.5, sword: .92, move: .65,
        pose: {
          idle: { fx: 7, fy: -19, ang: -0.55, lean: 0, crouch: 0, cape: 0 },
          cock: { fx: -8, fy: -12, ang: 2.50, lean: -0.10, crouch: 3, cape: -2 },
          hit: { fx: 18, fy: -30, ang: -0.95, lean: 0.14, crouch: -1, cape: 3 }
        }
      },
      /* 二段·回斩：接着上一刀的落点，从另一侧回摆 */
      {
        w: .045, a: .090, r: .120, reach: 56, dmg: 1, lunge: 0, knock: 175,
        freeze: .050, shake: 2.8, sword: .92, move: .65,
        pose: {
          idle: { fx: 7, fy: -19, ang: -0.55, lean: 0, crouch: 0, cape: 0 },
          cock: { fx: 16, fy: -31, ang: -0.90, lean: 0.13, crouch: -1, cape: 3 },
          hit: { fx: -6, fy: -13, ang: 2.35, lean: -0.13, crouch: 4, cape: -4 }
        }
      },
      /* 三段·重斩：举剑压低重心 → 跨步下砍 */
      {
        w: .100, a: .120, r: .200, reach: 72, dmg: 2, lunge: 210, knock: 320,
        freeze: .095, shake: 6.5, sword: .78, move: .35,
        pose: {
          idle: { fx: 7, fy: -19, ang: -0.55, lean: 0, crouch: 0, cape: 0 },
          cock: { fx: -9, fy: -38, ang: -2.25, lean: -0.18, crouch: 8, cape: -5 },
          hit: { fx: 22, fy: -14, ang: 0.38, lean: 0.17, crouch: 3, cape: 5 }
        }
      }
    ],
    /* 上斩：剑先压在体侧，再由下向上挑起，剑尖真正越过头顶 */
    up: {
      w: .030, a: .075, r: .090, reach: 58, dmg: 1, lunge: 0, knock: 110,
      freeze: .045, shake: 2.2, sword: .95, move: .85,
      pose: {
        idle: { fx: 7, fy: -19, ang: -0.55, lean: 0, crouch: 0, cape: 0 },
        cock: { fx: -2, fy: -8, ang: 1.95, lean: -0.08, crouch: 4, cape: -2 },
        hit: { fx: 6, fy: -42, ang: -1.62, lean: 0.10, crouch: -3, cape: 3 }
      }
    },
    /* 下劈：空中先举剑过顶，再向正下方贯下，剑尖明确落在脚下 */
    down: {
      w: .060, a: .095, r: .150, reach: 56, dmg: 1, lunge: 0, knock: 90,
      freeze: .070, shake: 3.5, sword: 1.05, move: .55,
      pose: {
        idle: { fx: 7, fy: -19, ang: -0.55, lean: 0, crouch: 0, cape: 0 },
        cock: { fx: 3, fy: -40, ang: -1.45, lean: -0.06, crouch: -2, cape: -1 },
        hit: { fx: 4, fy: -10, ang: 1.60, lean: 0.08, crouch: 2, cape: 2 }
      }
    }
  };
  const COMBO_WINDOW = .42;
  /* 下劈踩怪反弹：约普通跳跃 75% 的高度（700 × √0.75 ≈ 606） */
  const POGO_V = -600;
  /* 出招方向提示：默认关闭，仅在开发时把 DEV_ATK_LABEL 改成 true 才显示 */
  const DEV_ATK_LABEL = false;
  const ATK_LABEL_T = .15;

  /* ---------- 状态 ---------- */
  const G = {
    state: 'menu',            // menu | intro | play | inn | choose | result | pause
    layer: 1, seed: 1,
    hp: 5, mp: 0, potion: 2,
    coins: 0, kills: 0,
    combo: 0, comboT: 0, maxCombo: 0,
    time: 0, score: 0,
    base: { atk: 1, maxHp: 5, maxMp: 3, potion: 2 },
    shopLv: { atk: 0, hp: 0, mp: 0, pot: 0 },
    owned: [], equipped: [],
    stats: null,
    shade: null,              // {layer, x, y, coins}
    innPoint: null,           // {layer, x, y}
    boss: null, battle: false,
    introT: 0, shake: 0, t: 0, hitstop: 0, flash: 0,
    freeze: 0,            // 顿帧：游戏逻辑近乎停住，特效继续
    warp: 1, warpT: 0,    // 全局时间缩放（击杀/处决慢动作）
    exec: 0, execT: 0,    // BOSS 处决演出
    hurtFlash: 0, rot: 0,
    layerNoHit: true
  };

  const player = {
    x: 0, y: 0, w: 24, h: 34, vx: 0, vy: 0,
    onGround: false, facing: 1, coyote: 0, buffer: 0,
    canDouble: true, jumpsLeft: 1,
    wall: 0, wallLock: 0, sliding: false,
    inv: 0, hover: 0, anim: 0, squash: 1, wallCombo: 0, trail: [],
    atk: null,                // {step, t, phase, hit:Set}
    atkNext: 0, queueT: 0,
    charge: 0, charging: false,
    shield: 0, shieldT: 0,
    drink: 0
  };

  let grid = [], gridW = 0, gridH = 0, theme = NS.THEMES[0];
  let coins = [], chests = [], enemies = [], inns = [], checkpoints = [], portal = null;
  let vents = [], shooters = [], darts = [], rocks = [], logs = [];
  let shots = [], drops = [], particles = [], texts = [], boss = null, shadeEnt = null;
  let rings = [], flashes = [];      // 冲击环 / 命中白闪
  let spawn = { x: 0, y: 0 }, respawn = { x: 0, y: 0 }, arena = false;
  let camX = 0, camY = 0;

  const cvs = document.getElementById('game');
  const ctx = cvs.getContext('2d');
  function fit() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cvs.width = VW * dpr; cvs.height = VH * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  fit();
  window.addEventListener('resize', fit);

  /* ---------- 输入 ---------- */
  /* 空格是唯一的跳跃键；
     W / ↑ 只作「上斩方向键」，不跳跃、不写跳跃缓冲；
     S / ↓ 只作「下斩方向键」（同时保留原地下平台用途） */
  const input = { left: false, right: false, jump: false, jumpQueued: false, down: false, up: false };
  const KEYMAP = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    Space: 'jump',
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down'
  };
  window.addEventListener('keydown', e => {
    const k = KEYMAP[e.code];
    if (k) { e.preventDefault(); if (k === 'jump' && !input.jump) input.jumpQueued = true; input[k] = true; }
    if (e.code === 'KeyP' || e.code === 'Escape') { e.preventDefault(); NS.api.togglePause(); }
    if (e.code === 'KeyR') { e.preventDefault(); NS.api.retryLayer(); }
    if (e.code === 'KeyQ') { e.preventDefault(); drink(); }
    if (e.code === 'KeyE') { e.preventDefault(); tryInn(); }
    if (e.code === 'Enter' && G.state === 'menu') NS.api.start();
  });
  window.addEventListener('keyup', e => {
    const k = KEYMAP[e.code];
    if (k) { e.preventDefault(); input[k] = false; }
  });
  window.addEventListener('blur', () => {
    input.left = input.right = input.jump = input.down = input.up = false;
    if (G.state === 'play') NS.api.togglePause();
  });

  /* 鼠标：左键只负责「触发攻击」，方向完全由角色朝向与按键决定；右键蓄力剑气 */
  cvs.addEventListener('contextmenu', e => e.preventDefault());
  cvs.addEventListener('pointerdown', e => {
    NS.Audio.init();
    if (e.pointerType !== 'mouse' || e.button === 0) swing();
    else if (e.button === 2) { player.charging = true; player.charge = 0; }
  });
  window.addEventListener('mouseup', e => {
    if (e.button === 2 && player.charging) { player.charging = false; releaseQi(); }
  });

  /* ---------- 地形 ---------- */
  const tile = (cx, cy) => (cx < 0 || cx >= gridW || cy < 0 || cy >= gridH ? (cy >= gridH ? '.' : '#') : grid[cy][cx]);
  const isSolid = (cx, cy) => tile(cx, cy) === '#';
  const isOneWay = (cx, cy) => tile(cx, cy) === '=';
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const emit = (n, d) => { if (NS.on) NS.on(n, d); };

  /* ---------- 护符 / 属性 ---------- */
  function recalc() {
    const s = {
      atk: G.base.atk, maxHp: G.base.maxHp, maxMp: G.base.maxMp, potion: G.base.potion,
      def: 0, leech: 0, pierce: 0, combo3: false, coinMul: 1, revive: 0,
      speed: 1, shieldRegen: false, qiDmg: 1, qiCost: 1, tripleJump: false,
      /* 战斗修正（预留：护符 / 肉鸽词条可直接改这些字段） */
      atkSpeed: 1, reachMul: 1, thirdDmg: 1, knockMul: 1, mpOnHit: 1, crit: 0, critMul: 1.6
    };
    for (const id of G.equipped) {
      const c = NS.CHARMS.find(x => x.id === id);
      if (c) c.apply(s);
    }
    G.stats = s;
    G.hp = Math.min(G.hp, s.maxHp);
    G.mp = Math.min(G.mp, s.maxMp);
    G.potion = Math.min(G.potion, s.potion);
    if (G.equipped.length >= 5) unlock('charm5');
  }
  const st = () => G.stats;

  /* 当前生效的攻击修正：所有剑招都从这里取值，便于统一 buff */
  function atkMods() {
    const s = st() || {};
    return {
      speed: s.atkSpeed > 0 ? s.atkSpeed : ATK_MOD.speed,
      reach: s.reachMul > 0 ? s.reachMul : ATK_MOD.reach,
      thirdDmg: (s.combo3 ? 2 : 1) * (s.thirdDmg || ATK_MOD.thirdDmg),
      knock: s.knockMul > 0 ? s.knockMul : ATK_MOD.knock,
      mpOnHit: s.mpOnHit > 0 ? s.mpOnHit : ATK_MOD.mpOnHit,
      crit: s.crit || 0,
      critMul: s.critMul || ATK_MOD.critMul
    };
  }

  /* ---------- 关卡装载 ---------- */
  function loadLayer(n, fresh) {
    const lv = NS.isBossLayer(n) ? NS.generateArena(G.seed, n) : NS.generate(G.seed, n);
    grid = lv.grid; gridW = lv.W; gridH = lv.H; theme = lv.theme;
    coins = []; chests = []; enemies = []; inns = []; checkpoints = [];
    vents = []; shooters = []; darts = []; rocks = []; logs = [];
    shots = []; drops = []; particles = []; texts = []; boss = null; shadeEnt = null;
    rings = []; flashes = [];
    portal = null; arena = !!lv.boss;
    G.freeze = 0; G.warp = 1; G.warpT = 0; G.exec = 0; G.hurtFlash = 0; G.rot = 0;
    G.boss = lv.boss; G.battle = false;

    for (let y = 0; y < gridH; y++) {
      for (let x = 0; x < gridW; x++) {
        const c = grid[y][x];
        const px = x * TILE, py = y * TILE;
        switch (c) {
          case 'o': coins.push({ x: px + TILE / 2, y: py + TILE / 2, got: false, ph: Math.random() * 6.28 }); break;
          case 'B': chests.push({ x: px + 3, y: py + 12, w: TILE - 6, h: TILE - 14, open: false, ph: 0 }); break;
          case 'I': inns.push({ x: px + TILE / 2, y: py + TILE - 4, glow: 0 }); break;
          case 'C': checkpoints.push({ x: px + TILE / 2, y: py, lit: false }); break;
          case 'F': portal = { x: px + TILE / 2, y: py, ph: 0 }; break;
          case 'P': spawn = { x: px + TILE / 2 - player.w / 2, y: py + TILE - player.h }; break;
          case 'X': vents.push({ x: px, y: py, t: Math.random() * 2.4, on: false }); break;
          case '<': shooters.push({ x: px, y: py, t: Math.random() * 1.6, dir: -1 }); break;
          case 'R': rocks.push({ x: px, y: py, state: 'idle', rock: null, cd: 0, hp: 2, maxHp: 2 }); break;
          case 'L': {
            let x0 = x, x1 = x;
            while (x0 > 0 && isSolid(x0 - 1, y + 1)) x0--;
            while (x1 < gridW - 1 && isSolid(x1 + 1, y + 1)) x1++;
            logs.push({
              x0: x0 * TILE, x1: (x1 + 1) * TILE, home: px,
              x: px, y: (y + 1) * TILE, vx: -110, w: 44, h: 26,
              hp: 3, maxHp: 3, flash: 0, broken: false, respawn: 0, kind: 'log'
            });
            break;
          }
        }
        if ('oBCEFPRXL<I'.indexOf(c) >= 0) grid[y][x] = '.';
      }
    }

    /* BOSS 关：出生点、BOSS、关门屏障、击败后才出现传送门 */
    if (arena) {
      spawn = { x: lv.spawn.x * TILE, y: lv.spawn.y * TILE + TILE - player.h };
      const b = lv.boss;
      boss = {
        def: b, name: b.name, x: (lv.W - 12) * TILE, y: (13 - Math.ceil(b.h / TILE)) * TILE,
        w: b.w, h: b.h, hp: b.hp, maxHp: b.hp, vx: 0, vy: 0, dir: -1,
        phase: 1, state: 'idle', t: 1.2, move: null, flash: 0, dying: false, deadT: 0, anim: 0
      };
    } else {
      for (const s of lv.spawns) spawnEnemy(s.type, s.x * TILE + 4, s.y * TILE + TILE - 32);
      if (!portal) {
        // 兜底：终点在最后一列地面上方
        for (let y = 0; y < gridH; y++) if (isSolid(gridW - 3, y)) { portal = { x: (gridW - 3) * TILE + TILE / 2, y: y * TILE - TILE, ph: 0 }; break; }
      }
    }

    /* 钱袋（死亡掉落） */
    if (G.shade && G.shade.layer === n) {
      shadeEnt = { x: G.shade.x, y: G.shade.y, coins: G.shade.coins, ph: 0 };
    }

    respawn = (G.innPoint && G.innPoint.layer === n)
      ? { x: G.innPoint.x, y: G.innPoint.y }
      : { x: spawn.x, y: spawn.y };
    if (fresh) { G.hp = st().maxHp; }

    G.layerNoHit = true;
    resetPlayer();
    camX = clamp(player.x - VW / 2, 0, Math.max(0, gridW * TILE - VW));
    camY = clamp(player.y - VH / 2, 0, Math.max(0, gridH * TILE - VH));
  }

  function spawnEnemy(type, x, y) {
    const d = NS.ENEMIES[type];
    if (!d) return;
    enemies.push({
      type, def: d, x, y, w: d.w, h: d.h, hp: d.hp, maxHp: d.hp,
      vx: 0, vy: 0, dir: -1, state: 'idle', t: Math.random() * 1.5,
      flash: 0, hit: 0, anim: Math.random() * 6, home: x, onGround: false, dying: false, deadT: 0
    });
  }

  function resetPlayer() {
    player.x = respawn.x; player.y = respawn.y;
    player.vx = 0; player.vy = 0;
    player.onGround = false; player.atk = null; player.atkNext = 0; player.queueT = 0;
    player.charge = 0; player.charging = false; player.lastStep = -1;
    player.atkLabel = null;
    player.canDouble = true; player.wallLock = 0; player.wallCombo = 0;
    player.trail.length = 0;
    player.jumpsLeft = st() && st().tripleJump ? 2 : 1;
  }

  /* ---------- 移动与碰撞 ---------- */
  function moveX(e, dx) {
    const prevX = e.x;
    e.x += dx;
    const c0 = Math.floor(e.x / TILE), c1 = Math.floor((e.x + e.w - 1) / TILE);
    const r0 = Math.floor(e.y / TILE), r1 = Math.floor((e.y + e.h - 1) / TILE);
    for (let cy = r0; cy <= r1; cy++)
      for (let cx = c0; cx <= c1; cx++)
        if (isSolid(cx, cy)) {
          if (dx > 0) { e.x = cx * TILE - e.w; e.vx = 0; }
          else if (dx < 0) { e.x = (cx + 1) * TILE; e.vx = 0; }
          return true;
        }
    return false;
  }
  function moveY(e, dy, oneWay) {
    const prevBottom = e.y + e.h;
    e.y += dy;
    const c0 = Math.floor(e.x / TILE), c1 = Math.floor((e.x + e.w - 1) / TILE);
    const r0 = Math.floor(e.y / TILE), r1 = Math.floor((e.y + e.h) / TILE);
    for (let cy = r0; cy <= r1; cy++)
      for (let cx = c0; cx <= c1; cx++) {
        const solid = isSolid(cx, cy);
        const pass = isOneWay(cx, cy) && oneWay && dy > 0 && prevBottom <= cy * TILE + 2;
        if (!solid && !pass) continue;
        if (dy > 0) {
          e.y = cy * TILE - e.h; e.vy = 0;
          if (e === player && !player.onGround) {
            player.squash = 1.24;
            burst(player.x + player.w / 2, cy * TILE, 5, 'rgba(255,255,255,.5)', 300, 420);
          }
          if (e === player) player.onGround = true;
        } else if (dy < 0 && solid) { e.y = (cy + 1) * TILE; e.vy = 0; }
        return true;
      }
    return false;
  }
  function wallSide() {
    const p = player;
    const y0 = Math.floor((p.y + 6) / TILE), y1 = Math.floor((p.y + p.h - 8) / TILE);
    const lx = Math.floor((p.x - 3) / TILE), rx = Math.floor((p.x + p.w + 3) / TILE);
    for (let cy = y0; cy <= y1; cy++) {
      if (isSolid(lx, cy)) return -1;
      if (isSolid(rx, cy)) return 1;
    }
    return 0;
  }
  function unstick() {
    const p = player;
    const cx = Math.floor((p.x + p.w / 2) / TILE), cy = Math.floor((p.y + p.h / 2) / TILE);
    if (!isSolid(cx, cy)) return;
    for (let k = 0; k < 10; k++) {
      const y = cy - k;
      if (y < 0) break;
      if (!isSolid(cx, y)) { p.y = y * TILE + TILE - p.h; p.vy = 0; return; }
    }
    for (let k = 1; k < 10; k++) {
      if (cx - k >= 0 && !isSolid(cx - k, cy)) { p.x = (cx - k + 1) * TILE - p.w; p.vx = 0; return; }
      if (cx + k < gridW && !isSolid(cx + k, cy)) { p.x = (cx + k) * TILE; p.vx = 0; return; }
    }
  }

  /* ---------- 粒子 / 飘字 ---------- */
  function burst(x, y, n, color, spd, grav) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, s = spd * (.4 + Math.random() * .8);
      particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - spd * .3,
        life: .3 + Math.random() * .5, max: .8, color, size: 2 + Math.random() * 3, grav: grav || 700
      });
    }
  }
  function goldBurst(x, y, n) { burst(x, y, n, '#f7dd9b', 240, 520); burst(x, y, n >> 1, '#e8b44a', 150, 520); }
  function blood(x, y, n) { burst(x, y, n, '#8e1b22', 260, 760); burst(x, y, n >> 1, '#c8202c', 180, 700); }
  function say(x, y, txt, color) {
    texts.push({ x, y, txt, color: color || '#f7dd9b', life: .8, max: .8 });
  }

  /* ---------- 打击特效：冲击环 / 命中白闪 ---------- */
  function addRing(x, y, color, r1, life, width) {
    rings.push({ x, y, color, r: 4, r1: r1 || 46, life: life || .28, max: life || .28, w: width || 4 });
  }
  function addFlash(x, y, r, life, color) {
    flashes.push({ x, y, r: r || 22, life: life || .1, max: life || .1, color: color || '#ffffff' });
  }
  function updateFx(dt) {
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.life -= dt;
      if (r.life <= 0) { rings.splice(i, 1); continue; }
      const t = 1 - r.life / r.max;
      r.r = 4 + (r.r1 - 4) * (1 - Math.pow(1 - t, 2.2));
    }
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i];
      f.life -= dt;
      if (f.life <= 0) flashes.splice(i, 1);
    }
  }

  /* ---------- 攻击 ---------- */
  /* 出剑方向：W/↑ 按住 → 上斩；仅在空中且按住 S/↓ → 下斩；其余水平斩 */
  function pickAttackDir() {
    if (input.up) return 'up';
    if (!player.onGround && input.down) return 'down';
    return 'h';
  }

  /* ---------- 姿态采样：动作决定一切 ---------- */
  const easeOut = t => 1 - (1 - t) * (1 - t);
  function poseLerp(A, B, t) {
    return {
      fx: A.fx + (B.fx - A.fx) * t,
      fy: A.fy + (B.fy - A.fy) * t,
      ang: A.ang + (B.ang - A.ang) * t,
      lean: A.lean + (B.lean - A.lean) * t,
      crouch: A.crouch + (B.crouch - A.crouch) * t,
      cape: A.cape + (B.cape - A.cape) * t
    };
  }
  /* 有效帧内的姿态：u=0 起手末（收剑到位），u=1 命中末梢 */
  function actPose(a, u) {
    return poseLerp(a.pose.cock, a.pose.hit, Math.pow(clamp(u, 0, 1), .7));
  }
  function attackPose(a) {
    if (a.phase === 'wind') return poseLerp(a.pose.idle, a.pose.cock, easeOut(clamp(a.t / a.w, 0, 1)));
    if (a.phase === 'act') return actPose(a, (a.t - a.w) / a.a);
    return poseLerp(a.pose.hit, a.pose.idle, easeOut(clamp((a.t - a.w - a.a) / a.r, 0, 1)));
  }
  /* 局部姿态 → 世界坐标（握把、剑尖、肩） */
  function poseWorld(p, pose, len) {
    const cx = p.x + p.w / 2, feet = p.y + p.h;
    const gx = cx + pose.fx * p.facing, gy = feet + pose.fy;
    const aw = p.facing > 0 ? pose.ang : Math.PI - pose.ang;
    return {
      gx, gy, aw,
      tx: gx + Math.cos(aw) * len, ty: gy + Math.sin(aw) * len,
      shX: cx + p.facing * 2, shY: feet - p.h * .64 + pose.crouch * .5,
      feet, cx
    };
  }
  /* 目标是否落在本帧扫过的角度区间（局部角，天然不会翻转） */
  function inSweep(localAng, from, to, tol) {
    const lo = Math.min(from, to) - (tol || 0);
    const hi = Math.max(from, to) + (tol || 0);
    return localAng >= lo && localAng <= hi;
  }

  function swing() {
    if (G.state !== 'play' || player.drink > 0) return;
    if (player.atk) {
      const a = player.atk;
      /* 只缓冲一段，窗口从有效帧后半段开始；过早连点直接丢弃 */
      if (a.t >= a.w + a.a * .5) player.atkNext = 1;
      return;
    }
    const kind = pickAttackDir();
    const m = atkMods();
    /* 只有水平斩参与三连段数；上/下斩永远单段 */
    const step = kind === 'h' ? (player.queueT > 0 ? Math.min(2, (player.lastStep || 0) + 1) : 0) : 0;
    const c = kind === 'h' ? SLASH.h[step] : SLASH[kind];
    const dir = player.facing >= 0 ? 1 : -1;
    const k = m.speed > 0 ? 1 / m.speed : 1;               // 攻速：所有帧一起缩放
    /* 全部数值在出招瞬间算好并锁定，命中帧内不再变化 */
    player.atk = {
      kind, step, t: 0, phase: 'wind', hit: new Set(), dir, bounced: false,
      w: c.w * k, a: c.a * k, r: c.r * k,
      reach: c.reach * m.reach, dmg: c.dmg, knock: c.knock * m.knock,
      freeze: c.freeze, shake: c.shake, sword: c.sword, move: c.move,
      pose: c.pose, lunge: c.lunge, prevAng: null
    };
    /* 开发用方向提示：默认关闭 */
    if (DEV_ATK_LABEL) player.atkLabel = { txt: kind === 'up' ? '上斩' : kind === 'down' ? '下劈' : '横斩', life: ATK_LABEL_T };
    if (kind === 'h') {
      player.lastStep = step;
      player.queueT = 0;
    } else {
      /* 上下斩不吃连击窗口：下一记水平斩从第一段重新开始 */
      player.queueT = 0;
      player.lastStep = -1;
    }
    NS.Audio.sfx('whiff');                                    // 起手：轻
  }

  function updateAttack(dt) {
    const p = player;
    if (p.queueT > 0) {
      p.queueT -= dt;
      if (p.queueT <= 0) { p.queueT = 0; p.atkNext = 0; }    // 窗口过期，丢弃缓冲
    }
    if (!p.atk) {
      if (p.atkNext) { p.atkNext = 0; swing(); }
      return;
    }
    const a = p.atk;
    a.t += dt;
    const total = a.w + a.a + a.r;

    if (a.phase === 'wind' && a.t >= a.w) {
      a.phase = 'act';
      /* 第三段：进入命中帧的跨步突进（只在落地时给） */
      if (a.lunge > 0 && p.onGround) p.vx += a.dir * a.lunge;
      NS.Audio.sfx(a.kind === 'h' && a.step === 2 ? 'swingHeavy' : 'swing');
      slashHit(a);
    } else if (a.phase === 'act') {
      slashHit(a);
      if (a.t >= a.w + a.a) { a.phase = 'rec'; }
    } else if (a.phase === 'rec' && a.t >= total) {
      p.atk = null;
      if (a.kind === 'h') {
        p.queueT = COMBO_WINDOW;
        /* 第三段结束则重新起手，否则保留段数以衔接连击 */
        p.lastStep = a.step >= 2 ? -1 : a.step;
      } else {
        p.queueT = 0;
        p.lastStep = -1;                                      // 上下斩不残留段数
      }
      if (p.atkNext) { p.atkNext = 0; swing(); }              // 缓冲的一段无缝接上
    }
  }

  function slashHit(a) {
    const p = player;
    const m = atkMods();
    const pose = attackPose(a);
    const len = a.reach * a.sword;
    const W = poseWorld(p, pose, len);
    /* 判定用局部坐标：以肩为圆心、本帧扫过的角度为扇区、当前剑尖为半径 */
    const shL = { x: 2, y: -p.h * .64 + pose.crouch * .5 };
    /* 剑尖 = 握把 + 剑身，用它算扇形半径 */
    const tipL = {
      x: pose.fx + Math.cos(pose.ang) * len,
      y: pose.fy + Math.sin(pose.ang) * len
    };
    const tipAng = Math.atan2(tipL.y - shL.y, tipL.x - shL.x);
    const reachNow = Math.hypot(tipL.x - shL.x, tipL.y - shL.y) + 6;
    /* 上一帧的剑尖角度 → 本帧扫过的区间；首帧从收剑位算起 */
    const from = a.prevAng === null ? Math.atan2(
      a.pose.cock.fy - shL.y, a.pose.cock.fx - shL.x) : a.prevAng;
    a.prevAng = tipAng;

    const aim = a.kind === 'up' ? -Math.PI / 2
      : a.kind === 'down' ? Math.PI / 2
        : (a.dir > 0 ? 0 : Math.PI);
    const baseDmg = () => {
      let d = st().atk + a.dmg - 1;
      if (a.kind === 'h' && a.step === 2) d *= m.thirdDmg;
      return d;
    };
    /* 方向分区：横斩只在前方、上斩只在头顶、下劈只在脚下 */
    const regionOk = box => {
      const bx = box.x + box.w / 2, by = box.y + box.h / 2;
      const bodyCx = p.x + p.w / 2;
      if (a.kind === 'h') return (bx - bodyCx) * a.dir >= -2;
      if (a.kind === 'up') return by <= p.y + p.h * .34;    // 只吃头顶那一块
      return by >= p.y + p.h * .62;                          // 只吃脚下那一块
    };
    /* 返回命中点（剑弧上的接触位置），不在范围内返回 null */
    const reachPoint = box => {
      if (!regionOk(box)) return null;
      const bx = box.x + box.w / 2, by = box.y + box.h / 2;
      const lx = (bx - (p.x + p.w / 2)) * p.facing, ly = by - (p.y + p.h);
      const d = Math.hypot(lx - shL.x, ly - shL.y);
      const ang = Math.atan2(ly - shL.y, lx - shL.x);
      const er = Math.min(box.w, box.h) * .5 + 8;                    // 碰撞盒半径补偿
      if (d - er > reachNow) return null;
      if (!inSweep(ang, from, tipAng, Math.atan2(er, Math.max(20, d)))) return null;
      /* 接触点落在敌人朝向剑刃的那一侧表面上，而不是敌人中心 */
      const cw = Math.max(10, Math.min(d, reachNow) - er * .6);
      const aw = p.facing > 0 ? ang : Math.PI - ang;
      return { x: W.shX + Math.cos(aw) * cw, y: W.shY + Math.sin(aw) * cw };
    };

    const targets = [];
    for (const e of enemies) if (!e.dying) targets.push(e);
    if (boss && !boss.dying) targets.push(boss);
    for (const e of targets) {
      if (a.hit.has(e)) continue;                       // 同一次挥砍对每个目标只结算一次
      const at = reachPoint(e);
      if (!at) continue;
      a.hit.add(e);
      let dmg = baseDmg();
      if (e === boss) dmg = Math.max(1, Math.round(dmg * .8));
      hurtEnemy(e, dmg, (a.kind === 'h' ? a.dir : p.facing) * a.knock, 'slash', aim, at);
      G.combo++;
      G.comboT = 2.4;
      if (G.combo > G.maxCombo) G.maxCombo = G.combo;
      if (G.combo >= 30) unlock('combo30');
      /* 顿帧/震屏全部来自参数表：第三段最重，空挥则完全没有 */
      G.freeze = Math.max(G.freeze, a.freeze);
      G.shake = Math.max(G.shake, a.shake);
      /* 空中下劈命中敌人 / 精英 / BOSS：命中瞬间反弹（同一剑仅一次） */
      if (a.kind === 'down' && !a.bounced) {
        a.bounced = true;
        pogo(e);
        G.freeze = Math.max(G.freeze, a.freeze + .03);
        G.shake = Math.max(G.shake, a.shake + 2);
        addRing(at.x, at.y, '#ffd97a', 74, .34, 4);
        addFlash(at.x, at.y, 40, .14);
        NS.Audio.sfx('double');
      }
    }
    /* 机关：滚木与落石同样可斩，但不触发下劈反弹 */
    for (const hz of activeHazards()) {
      if (a.hit.has(hz.o)) continue;
      if (!reachPoint(hazardBox(hz.o))) continue;
      a.hit.add(hz.o);
      hurtHazard(hz.o, hz.kind, baseDmg());
    }
  }

  /* 下劈踩怪反弹：约普通跳跃 75% 的高度，并重置二段跳以支持连踩 */
  function pogo(target) {
    const p = player;
    p.vy = POGO_V;
    p.canDouble = true;
    p.jumpsLeft = st().tripleJump ? 2 : 1;
    p.squash = .82;
    const x = p.x + p.w / 2, y = p.y + p.h;
    addRing(x, y, 'rgba(255,255,255,.85)', 46, .24, 3);
    burst(x, y, 8, '#fff1cf', 220, 420);
  }

  /* ---------- 剑气 / 剑阵 ---------- */
  function releaseQi() {
    if (G.state !== 'play') return;
    const s = st();
    const t = player.charge;
    let lvl = t < .35 ? 1 : t < 1.0 ? 2 : 3;
    let cost = lvl === 1 ? 1 : lvl === 2 ? 2 : s.maxMp;
    cost = Math.max(1, cost - (lvl < 3 ? Math.max(0, 1 - s.qiCost) : 0));
    if (G.mp < cost) { say(player.x + player.w / 2, player.y - 10, '内力不足', '#6fb6cf'); NS.Audio.sfx('fizzle'); return; }
    G.mp -= cost;
    G.shake = Math.max(G.shake, lvl * 3);

    /* 剑气沿角色左右朝向发射（本轮不改方向逻辑） */
    const base = player.facing >= 0 ? 0 : Math.PI;
    const hx = player.x + player.w / 2, hy = player.y + player.h * .45;

    if (lvl === 3) {                                  // 剑阵：沿朝向展开扇形剑雨
      const SPREAD = 1.15;                            // 半张角 ≈66°
      for (let i = 0; i < 9; i++) {
        const a = base - SPREAD + i * (SPREAD * 2 / 8);
        shots.push({
          x: hx + Math.cos(a) * 10, y: hy + Math.sin(a) * 10,
          vx: Math.cos(a) * 620, vy: Math.sin(a) * 620,
          w: 34, h: 12, dmg: Math.round((st().atk + 2) * s.qiDmg * 2), friendly: true,
          pierce: 99, life: 1.4, rot: a, big: true
        });
      }
      G.flash = .5; G.shake = 16;
      G.freeze = Math.max(G.freeze, .12);
      addFlash(hx, hy, 70, .18);
      addRing(hx, hy, '#ffd97a', 210, .6, 6);
      addRing(hx, hy, 'rgba(255,255,255,.8)', 140, .45, 3);
      NS.Audio.sfx('ult');
      say(hx, player.y - 26, '万剑归宗', '#ffd97a');
    } else {
      const dmg = Math.round((st().atk + (lvl === 2 ? 2 : 0)) * s.qiDmg);
      const spd = lvl === 1 ? 560 : 660;
      shots.push({
        x: hx + player.facing * 14, y: hy,
        vx: player.facing * spd, vy: 0,
        w: lvl === 1 ? 26 : 44, h: lvl === 1 ? 10 : 16, dmg,
        friendly: true, pierce: (lvl === 1 ? 0 : 1) + s.pierce, life: 1.5,
        rot: base, big: lvl === 2
      });
      NS.Audio.sfx('qi');
    }
    player.charge = 0;
  }

  /* ---------- 伤害结算 ---------- */
  function hurtEnemy(e, dmg, knock, src, aim, at) {
    if (e.dying) return;
    const hasAim = aim !== undefined && aim !== null;
    /* 盾卫：盾面只挡横向来剑；从斜上/头顶劈下可越过盾（剑气亦可破） */
    if (e.type === 'dun' && src === 'slash') {
      const ax = hasAim ? Math.cos(aim) : player.facing;
      const fromFront = (player.x < e.x && e.dir < 0) || (player.x > e.x && e.dir > 0);
      if (fromFront && Math.abs(ax) > .55) {
        e.flash = .12;
        burst(e.x + e.w / 2 + (e.dir * 16), e.y + e.h / 2, 8, '#cfd8e6', 200, 400);
        say(e.x + e.w / 2, e.y - 6, '格挡', '#cfd8e6');
        NS.Audio.sfx('block');
        return;
      }
    }
    /* 暴击：默认 0，留给护符 / 肉鸽词条 */
    let crit = false;
    if (src === 'slash') {
      const m = atkMods();
      if (m.crit > 0 && Math.random() < m.crit) {
        dmg = Math.max(1, Math.round(dmg * m.critMul));
        crit = true;
      }
    }
    e.hp -= dmg;
    e.flash = .14;
    e.hit = .22;
    /* 击退：普通敌人吃满，BOSS 只轻微受力 */
    e.vx = knock * (e === boss ? .22 : 1.15);
    if (e !== boss) {
      const ay = hasAim ? Math.sin(aim) : 0;
      /* 向上挥砍把目标挑飞，横向挥砍保持原来的浮空手感 */
      e.vy = Math.min(e.vy, Math.abs(ay) > .5 ? ay * 90 : -60);
    }
    const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
    /* 命中光效出现在剑刃与敌人接触的位置（无接触点时才退回敌人中心） */
    const fxX = at ? at.x : cx, fxY = at ? at.y : cy;
    addFlash(fxX, fxY, 24, .08);
    addRing(fxX, fxY, dmg >= 4 ? '#ffd97a' : 'rgba(255,241,207,.9)', dmg >= 4 ? 58 : 40, .24, dmg >= 4 ? 5 : 3);
    blood(fxX, fxY, 7);
    burst(fxX, fxY, 6, '#fff1cf', 300, 500);
    for (let i = 0; i < (dmg >= 4 ? 7 : 4); i++) {   // 放射火花（沿接触点向外）
      const a = Math.atan2(fxY - (player.y + player.h / 2), fxX - (player.x + player.w / 2)) + (Math.random() - .5) * 1.5;
      const s = 260 + Math.random() * 220;
      particles.push({ x: fxX, y: fxY, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: .17, max: .17, color: '#ffffff', size: 2 + Math.random() * 2, grav: 200 });
    }
    if (crit) addRing(fxX, fxY, '#ffffff', 88, .32, 5);
    say(fxX + (Math.random() * 8 - 4), fxY - 10, String(dmg), crit ? '#ffffff' : dmg >= 4 ? '#fff1cf' : '#ffd97a');
    /* 音效分层：伤害越高音越沉越响 */
    NS.Audio.sfx(crit || dmg >= 4 ? 'crit' : dmg >= 2 ? 'hit2' : 'hit1');
    /* 近战的顿帧/震屏由剑招参数表统一给出；剑气等远程仍按伤害分档 */
    if (src !== 'slash') {
      G.freeze = Math.max(G.freeze, dmg >= 4 ? .1 : dmg >= 2 ? .075 : .055);
      G.shake = Math.max(G.shake, 3 + dmg * 1.6);
    }
    /* 命中回内力（受「命中回内力」修正影响，至少 1 格） */
    G.mp = Math.min(st().maxMp, G.mp + Math.max(1, Math.round(atkMods().mpOnHit)));
    if (st().leech > 0 && Math.random() < st().leech && G.hp < st().maxHp) {
      G.hp++; say(player.x + player.w / 2, player.y - 18, '+1', '#ff8fa3');
    }
    if (e.hp <= 0) killEnemy(e);
  }

  /* 机关（滚木 / 落石）：可被斩断或劈碎 */
  function activeHazards() {
    const list = [];
    for (const l of logs) if (!l.broken) list.push({ o: l, kind: 'log' });
    for (const r of rocks) if (r.state === 'fall' && r.rock) list.push({ o: r.rock, kind: 'rock' });
    return list;
  }
  function hazardBox(o) {
    return o.kind === 'log'
      ? { x: o.x, y: o.y - o.h, w: o.w, h: o.h }
      : { x: o.x, y: o.y, w: o.w, h: o.h };
  }
  function breakHazard(o, kind) {
    const b = hazardBox(o);
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const col = kind === 'log' ? ['#8a5c33', '#6b4526', '#c9a877'] : ['#8b7a63', '#6b5a48', '#a89a86'];
    burst(cx, cy, 22, col[0], 340, 800);
    burst(cx, cy, 12, col[1], 220, 700);
    burst(cx, cy, 8, col[2], 160, 600);
    addFlash(cx, cy, 34, .13);
    addRing(cx, cy, kind === 'log' ? '#c9a877' : '#a89a86', 70, .32, 3);
    G.shake = Math.max(G.shake, 7);
    G.freeze = Math.max(G.freeze, .08);
    G.coins += Math.round(3 * st().coinMul);
    dropItem(cx, cy, 'coin', 1);
    NS.Audio.sfx(kind === 'log' ? 'wood' : 'stone');
    say(cx, cy - 12, kind === 'log' ? '滚木断裂' : '落石粉碎', '#f7dd9b');
  }
  function hurtHazard(o, kind, dmg) {
    o.hp -= dmg;
    o.flash = .14;
    const b = hazardBox(o);
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    burst(cx, cy, 6, kind === 'log' ? '#c9a877' : '#a89a86', 240, 600);
    addFlash(cx, cy, 22, .08);
    say(cx + (Math.random() * 8 - 4), cy - 8, String(dmg), '#ffd97a');
    NS.Audio.sfx(dmg >= 2 ? 'hit2' : 'hit1');
    G.mp = Math.min(st().maxMp, G.mp + 1);
    G.freeze = Math.max(G.freeze, .05);
    G.shake = Math.max(G.shake, 3 + dmg);
    G.combo++; G.comboT = 2.4;
    if (G.combo > G.maxCombo) G.maxCombo = G.combo;
    if (o.hp <= 0) breakHazard(o, kind);
  }

  function killEnemy(e) {
    if (e === boss) { killBoss(); return; }
    e.dying = true; e.deadT = .5;
    G.kills++;
    if (G.kills === 1) unlock('firstblood');
    if (G.kills >= 50) unlock('slay50');
    const d = e.def;
    const n = d.coin[0] + Math.floor(Math.random() * (d.coin[1] - d.coin[0] + 1));
    for (let i = 0; i < Math.min(6, n); i++) dropItem(e.x + e.w / 2, e.y + 10, 'coin', 1);
    if (Math.random() < .22) dropItem(e.x + e.w / 2, e.y, 'hp', 1);
    if (Math.random() < .38) dropItem(e.x + e.w / 2, e.y, 'mp', 1);
    const kx = e.x + e.w / 2, ky = e.y + e.h / 2;
    blood(kx, ky, 20);
    burst(kx, ky, 14, '#2c2228', 320, 700);
    addFlash(kx, ky, 40, .14);
    addRing(kx, ky, '#ff5d73', 80, .38, 5);
    addRing(kx, ky, 'rgba(255,241,207,.75)', 120, .5, 2);
    G.shake = Math.max(G.shake, 7);
    G.freeze = Math.max(G.freeze, .085);       // 击杀顿帧
    G.warp = .35;                              // 短暂慢放
    G.warpT = .1;
    NS.Audio.sfx('kill');
  }

  /* 处决演出：慢动作 → 连爆 → 白闪 → 「伏诛」 → 掉落护符 */
  function killBoss() {
    boss.dying = true; boss.deadT = 2.4;
    G.exec = 1; G.execT = 1.9;                 // 进入处决序列
    G.warp = .22; G.warpT = 1.1;               // 时间放缓
    G.shake = 20; G.flash = .35; G.freeze = .16;
    const bx = boss.x + boss.w / 2, by = boss.y + boss.h / 2;
    addFlash(bx, by, 90, .2);
    addRing(bx, by, '#ffd97a', 190, .7, 6);
    NS.Audio.sfx('execute');
    say(bx, boss.y - 30, '伏 诛', '#ff5d73');

    for (let i = 0; i < 7; i++) {
      setTimeout(() => {
        if (!boss) return;
        const px = boss.x + Math.random() * boss.w, py = boss.y + Math.random() * boss.h;
        blood(px, py, 14);
        addFlash(px, py, 34, .12);
        addRing(px, py, i % 2 ? '#c8202c' : '#ffd97a', 90 + i * 12, .4, 3);
        G.shake = Math.max(G.shake, 9 + i * 1.6);
        NS.Audio.sfx(i % 2 ? 'hit2' : 'crit');
      }, i * 130);
    }
    setTimeout(() => {
      if (!boss) return;
      const bx2 = boss.x + boss.w / 2, by2 = boss.y + boss.h / 2;
      G.flash = .75; G.shake = 26;
      addRing(bx2, by2, 'rgba(255,255,255,.95)', 320, .8, 8);
      addRing(bx2, by2, '#ff5d73', 220, .6, 5);
      burst(bx2, by2, 46, '#ffd97a', 520, 620);
      blood(bx2, by2, 30);
      NS.Audio.sfx('bossdie');
      for (let i = 0; i < 26; i++) dropItem(boss.x + Math.random() * boss.w, boss.y + Math.random() * boss.h, 'coin', 1);
    }, 1000);

    unlock(boss.def.id === 'tiezhang' ? 'boss1' : boss.def.id === 'guimian' ? 'boss2' : 'boss3');
    G.score += 800;
    setTimeout(() => {
      portal = { x: (gridW - 8) * TILE, y: 12 * TILE, ph: 0 };
      G.battle = false;
      G.exec = 0;
      openCharmPick();
    }, 1900);
  }

  function openCharmPick() {
    const pool = NS.CHARMS.filter(c => G.owned.indexOf(c.id) < 0);
    if (!pool.length) { say(player.x, player.y - 30, '护符已集齐', '#f7dd9b'); return; }
    const picks = [];
    const bag = pool.slice();
    while (picks.length < 3 && bag.length) picks.push(bag.splice(Math.floor(Math.random() * bag.length), 1)[0]);
    G.state = 'choose';
    emit('charm', picks);
  }

  /* ---------- 玩家受伤 / 死亡 ---------- */
  function hurtPlayer(dmg, fromX) {
    if (player.inv > 0 || G.state !== 'play') return;
    const s = st();
    G.layerNoHit = false;
    G.combo = 0;
    if (player.shield > 0) {
      player.shield--;
      player.inv = .8;
      NS.Audio.sfx('shield');
      burst(player.x + player.w / 2, player.y + player.h / 2, 16, '#6fb6cf', 300, 500);
      return;
    }
    let d = Math.max(1, dmg - s.def);
    G.hp -= d;
    player.inv = 1.0;
    const dir = player.x < fromX ? -1 : 1;
    player.vy = -220;
    player.vx = dir * 280;
    /* 受击表现：顿帧 + 红闪 + 震屏 + 冲击环 + 方向性血液 */
    G.shake = 14 + d * 3;
    G.freeze = Math.max(G.freeze, .11 + d * .02);
    G.hurtFlash = .55;
    G.rot = -dir * .012;
    G.flash = .18;
    addRing(player.x + player.w / 2, player.y + h2(), 'rgba(255,93,115,.85)', 70, .3, 4);
    blood(player.x + player.w / 2 - dir * 8, player.y + h2(), 14);
    burst(player.x + player.w / 2, player.y + h2(), 10, '#ff5d73', 280, 600);
    NS.Audio.sfx(d >= 2 ? 'hurt2' : 'hurt');
    if (G.hp <= 0) {
      if (s.revive > 0) {
        s.revive--;
        G.hp = s.maxHp;
        player.inv = 2;
        G.flash = .5;
        say(player.x + player.w / 2, player.y - 20, '回魂！', '#ffd97a');
        NS.Audio.sfx('revive');
      } else die();
    }
  }
  const h2 = () => player.h / 2;

  function die() {
    G.shade = { layer: G.layer, x: player.x, y: Math.max(0, player.y - 20), coins: G.coins };
    G.coins = 0;
    NS.Audio.sfx('die');
    G.state = 'result';
    NS.Audio.stopBgm();
    finish(false);
  }

  function hitStop(t) { G.hitstop = Math.max(G.hitstop, t); }   // 保留兼容（现已改用 G.freeze）

  /* ---------- 掉落物 ---------- */
  function dropItem(x, y, kind, val) {
    drops.push({
      x, y, kind, val,
      vx: (Math.random() - .5) * 160, vy: -160 - Math.random() * 120,
      life: 26, w: 12, h: 12
    });
  }

  /* ---------- 服药 ---------- */
  function drink() {
    if (G.state !== 'play' || G.potion <= 0 || player.drink > 0) return;
    if (G.hp >= st().maxHp) { say(player.x + player.w / 2, player.y - 12, '气血已满', '#c3aa90'); return; }
    G.potion--;
    player.drink = .62;
    NS.Audio.sfx('drink');
  }

  /* ---------- 驿站 ---------- */
  function tryInn() {
    if (G.state !== 'play') return;
    for (const inn of inns) {
      if (Math.abs(player.x + player.w / 2 - inn.x) < 46 && Math.abs(player.y + player.h - inn.y) < 90) {
        sitInn(inn);
        return;
      }
    }
  }
  function sitInn(inn) {
    G.hp = st().maxHp;
    G.innPoint = { layer: G.layer, x: inn.x - player.w / 2, y: inn.y };
    respawn = { x: G.innPoint.x, y: G.innPoint.y };
    player.vx = 0; player.vy = 0;
    NS.Audio.sfx('inn');
    goldBurst(inn.x, inn.y - 20, 14);
    G.state = 'inn';
    emit('inn', { shop: NS.SHOP.map(s => ({ id: s.id, name: s.name, desc: s.desc, lv: G.shopLv[s.id], max: s.max, cost: s.cost(G.shopLv[s.id]) })) });
  }

  /* ---------- 敌人 AI ---------- */
  function updateEnemies(dt) {
    const p = player;
    const pcx = p.x + p.w / 2, pcy = p.y + p.h / 2;
    for (const e of enemies) {
      if (e.dying) { e.deadT -= dt; continue; }
      e.anim += dt * 6;
      if (e.flash > 0) e.flash -= dt;
      if (e.hit > 0) e.hit -= dt;
      const d = e.def;
      const dist = Math.abs(pcx - (e.x + e.w / 2));
      const dy = Math.abs(pcy - (e.y + e.h / 2));

      if (e.hit > 0) {
        /* 受击硬直：暂停 AI，沿击退方向滑行并按指数衰减，让击退看得见 */
        e.vx *= Math.pow(.03, dt);
        const before = e.x;
        if (moveX(e, e.vx * dt)) { e.x = before; e.vx = 0; }
      } else switch (d.ai) {
        case 'walk':
        case 'elite': {
          const sp = d.speed * (d.ai === 'elite' && e.hp < e.maxHp / 2 ? 1.4 : 1);
          if (dist < 240 && e.hit <= 0) { e.dir = pcx < e.x ? -1 : 1; e.vx = e.dir * sp * 1.7; e.state = 'chase'; }
          else { e.vx = e.dir * sp * .6; e.state = 'patrol'; }
          const before = e.x;
          if (moveX(e, e.vx * dt)) e.dir *= -1;
          const fx = e.dir > 0 ? e.x + e.w + 3 : e.x - 3;
          if (!isSolid(Math.floor(fx / TILE), Math.floor((e.y + e.h + 4) / TILE))) { e.dir *= -1; e.x = before; }
          break;
        }
        case 'fly': {
          e.home = e.home || e.y;
          if (dist < 280) {
            const tx = pcx - e.w / 2, ty = pcy - e.h / 2;
            e.x += (tx - e.x) * Math.min(1, dt * 1.3);
            e.y += (ty - e.y) * Math.min(1, dt * 1.1);
            e.dir = pcx < e.x ? -1 : 1;
          } else {
            e.x += Math.cos(e.anim * .5) * 40 * dt;
            e.y = e.home + Math.sin(e.anim * .8) * 26;
          }
          break;
        }
        case 'shield': {
          /* 盾卫转身需要 2 秒：玩家绕到背后后它会先举盾停顿，不会时刻保持正对玩家 */
          if (e.turnT === undefined) { e.turnT = 0; e.turnTo = e.dir; }
          e.turnT = Math.max(0, e.turnT - dt);
          if (e.turnT <= 0 && e.turnTo !== e.dir) e.dir = e.turnTo;
          if (dist < 220 && e.hit <= 0) {
            const want = pcx < e.x ? -1 : 1;
            if (want !== e.dir) {
              /* 背后来人：重新计时 2 秒再转身，期间原地举盾 */
              if (want !== e.turnTo) { e.turnTo = want; e.turnT = 2; }
              e.vx *= .8;
            } else {
              e.turnT = 0; e.turnTo = e.dir;
              e.vx = e.dir * d.speed;
            }
          } else e.vx *= .85;
          const before = e.x;
          if (moveX(e, e.vx * dt)) e.dir *= -1;
          if (Math.abs(e.vx) > 1) {
            const fx = e.dir > 0 ? e.x + e.w + 3 : e.x - 3;
            if (!isSolid(Math.floor(fx / TILE), Math.floor((e.y + e.h + 4) / TILE))) { e.dir *= -1; e.x = before; }
          }
          break;
        }
        case 'cast': {
          /* 抬手蓄力：0.55 秒定身、朝向锁定，蓄满才放出符弹（可预判、可走位躲） */
          if (e.state === 'wind') {
            e.t -= dt;
            if (e.t <= 0) {
              e.state = 'idle'; e.t = 2.3;
              shots.push({
                x: e.x + e.w / 2, y: e.y + e.h / 2, vx: e.dir * 210, vy: -40,
                w: 16, h: 16, dmg: d.dmg, friendly: false, life: 3, rot: 0, kind: 'fu'
              });
              NS.Audio.sfx('cast');
            }
            break;
          }
          if (dist < 400) {
            e.dir = pcx < e.x ? -1 : 1;
            if (dist > 120) e.vx = -e.dir * d.speed * .5; else e.vx *= .8;
            moveX(e, e.vx * dt);
            e.t -= dt;
            if (e.t <= 0) { e.state = 'wind'; e.t = .55; }
          } else e.vx *= .85;
          break;
        }
        case 'archer': {
          /* 拉弓蓄势：0.5 秒定身、朝向锁定，蓄满才射箭 */
          if (e.state === 'wind') {
            e.t -= dt;
            if (e.t <= 0) {
              e.state = 'idle'; e.t = 1.9;
              shots.push({
                x: e.x + e.w / 2, y: e.y + e.h / 2, vx: e.dir * 430, vy: 0,
                w: 18, h: 6, dmg: d.dmg, friendly: false, life: 2.4, rot: 0, kind: 'arrow'
              });
              NS.Audio.sfx('bow');
            }
            break;
          }
          e.dir = pcx < e.x ? -1 : 1;
          e.t -= dt;
          if (dist < 420 && dy < 120 && e.t <= 0) { e.state = 'wind'; e.t = .5; }
          break;
        }
        case 'brute': {
          if (e.state === 'wind') {
            e.t -= dt;
            if (e.t <= 0) {
              e.state = 'idle';
              const cx = e.x + e.w / 2, cy = e.y + e.h;
              burst(cx, cy, 18, '#8a5c33', 340, 800);
              G.shake = Math.max(G.shake, 9);
              NS.Audio.sfx('slam');
              if (Math.abs(pcx - cx) < 78 && Math.abs(pcy - (cy - 20)) < 70) hurtPlayer(d.dmg, cx);
              e.t = 1.4;
            }
          } else {
            e.t -= dt;
            if (dist < 90 && e.t <= 0) { e.state = 'wind'; e.t = .5; }
            else if (dist < 300 && e.hit <= 0) {
              e.dir = pcx < e.x ? -1 : 1;
              const before = e.x;
              if (moveX(e, e.dir * d.speed * dt)) e.dir *= -1;
              const fx = e.dir > 0 ? e.x + e.w + 3 : e.x - 3;
              if (!isSolid(Math.floor(fx / TILE), Math.floor((e.y + e.h + 4) / TILE))) { e.dir *= -1; e.x = before; }
            }
          }
          break;
        }
        case 'bomb': {
          if (e.state === 'fuse') {
            e.t -= dt;
            e.vx *= .9;
            if (e.t <= 0) {
              const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
              burst(cx, cy, 26, '#ff9a3c', 380, 700);
              G.shake = Math.max(G.shake, 12);
              NS.Audio.sfx('boom');
              if (Math.hypot(pcx - cx, pcy - cy) < 82) hurtPlayer(d.dmg, cx);
              e.hp = 0; killEnemy(e);
              continue;
            }
          } else if (dist < 240 && e.hit <= 0) {
            e.dir = pcx < e.x ? -1 : 1;
            moveX(e, e.dir * d.speed * dt);
            if (dist < 62) { e.state = 'fuse'; e.t = .72; NS.Audio.sfx('fuse'); }
          }
          break;
        }
      }

      if (d.ai !== 'fly') {
        e.vy = Math.min(e.vy + GRAVITY * dt, MAX_FALL);
        moveY(e, e.vy * dt, true);
      }
      e.x = clamp(e.x, 0, gridW * TILE - e.w);
      if (e.y > gridH * TILE + 100) {          // 掉出地图：直接阵亡
        if (!e.dying) { e.y = gridH * TILE - 60; killEnemy(e); }
        continue;
      }

      /* 接触伤害（受击硬直中的敌人不造成接触伤害） */
      if (e.hit <= 0 && player.inv <= 0 && overlap(player, e)) hurtPlayer(d.dmg, e.x + e.w / 2);
    }
  }

  /* ---------- BOSS ---------- */
  function updateBoss(dt) {
    if (!boss) return;
    const b = boss, p = player;
    if (b.flash > 0) b.flash -= dt;
    b.anim += dt * 3;
    if (b.dying) { b.deadT -= dt; return; }

    const ratio = b.hp / b.maxHp;
    b.phase = ratio > .66 ? 1 : ratio > .33 ? 2 : 3;
    const speedMul = b.phase === 1 ? 1 : b.phase === 2 ? 1.25 : 1.5;

    /* 阶段转换：震屏 + 冲击波 + 顿帧 */
    if (b.lastPhase !== undefined && b.phase !== b.lastPhase) {
      const bx = b.x + b.w / 2, by = b.y + b.h / 2;
      G.shake = 18; G.flash = .3; G.freeze = Math.max(G.freeze, .12);
      addRing(bx, by, '#ff5d73', 240, .7, 7);
      addRing(bx, by, 'rgba(255,241,207,.8)', 150, .5, 3);
      addFlash(bx, by, 70, .18);
      burst(bx, by, 26, '#ff9a3c', 420, 500);
      NS.Audio.sfx('phase');
      say(bx, b.y - 24, b.phase === 2 ? '狂 气' : '拼 命', '#ffd97a');
    }
    b.lastPhase = b.phase;

    /* 触发战斗 */
    if (!G.battle && Math.abs(p.x - b.x) < 420) {
      G.battle = true;
      NS.Audio.sfx('bossroar');
      say(b.x + b.w / 2, b.y - 20, b.name, '#ff5d73');
      emit('boss', { name: b.name, hp: b.hp, maxHp: b.maxHp });
    }
    if (!G.battle) return;
    emit('bosshp', { hp: b.hp, maxHp: b.maxHp, name: b.name, phase: b.phase });

    b.t -= dt * speedMul;

    if (b.state === 'idle') {
      b.vx *= .86;
      b.dir = p.x + p.w / 2 < b.x ? -1 : 1;
      if (b.t <= 0) pickMove();
    } else {
      runMove(dt);
    }

    b.vy = Math.min(b.vy + GRAVITY * dt, MAX_FALL);
    moveX(b, b.vx * dt);
    moveY(b, b.vy * dt, true);
    b.x = clamp(b.x, 0, gridW * TILE - b.w);

    if (player.inv <= 0 && overlap(player, b)) hurtPlayer(b.phase === 3 ? 2 : 1, b.x + b.w / 2);
  }

  function pickMove() {
    const b = boss, p = player;
    const list = b.def.moves;
    const m = list[Math.floor(Math.random() * list.length)];
    b.move = m;
    b.state = 'cast';
    b.t = m === 'dash' ? .45 : m === 'slam' ? .4 : m === 'wave' ? .5 :
          m === 'blink' ? .3 : m === 'triple' ? .35 : m === 'fan' ? .5 :
          m === 'rain' ? .6 : m === 'clone' ? .5 : m === 'homing' ? .55 : .9;
    b.sub = 0;
    if (m === 'blink') { b.x = clamp(p.x + (Math.random() < .5 ? -150 : 150), 60, gridW * TILE - b.w - 60); burst(b.x + b.w / 2, b.y + b.h / 2, 16, '#b98ce8', 300, 200); }
    if (m === 'wave') NS.Audio.sfx('bossroar');
    if (m === 'sweep') { G.flash = .2; say(b.x + b.w / 2, b.y - 30, '全 屏 斩', '#ff5d73'); }
  }

  function runMove(dt) {
    const b = boss, p = player;
    b.t -= dt;
    switch (b.move) {
      case 'dash':
        if (b.t > 0) { b.vx *= .8; }
        else if (b.sub === 0) { b.sub = 1; b.t = .5; b.vx = b.dir * 560; NS.Audio.sfx('dash'); }
        else if (b.t <= 0) { b.state = 'idle'; b.t = 1.5; b.move = null; }
        break;
      case 'slam':
        if (b.sub === 0 && b.t <= 0) {
          b.sub = 1; b.t = .6;
          b.vy = -740; b.vx = clamp((p.x - b.x) * 2, -420, 420);
        } else if (b.sub === 1 && (b.vy >= 0 && isSolid(Math.floor((b.x + b.w / 2) / TILE), Math.floor((b.y + b.h + 4) / TILE)) || b.y > gridH * TILE)) {
          b.sub = 2; b.t = .5;
          burst(b.x + b.w / 2, b.y + b.h, 26, '#8a5c33', 380, 800);
          G.shake = 16; NS.Audio.sfx('slam');
          if (Math.abs(p.x + p.w / 2 - (b.x + b.w / 2)) < 110 && p.onGround) hurtPlayer(2, b.x);
        } else if (b.sub === 2 && b.t <= 0) { b.state = 'idle'; b.t = 1.4; b.move = null; }
        break;
      case 'wave':
        if (b.t <= 0 && b.sub === 0) {
          b.sub = 1; b.t = .8;
          for (const s of [-1, 1]) shots.push({ x: b.x + b.w / 2, y: b.y + b.h - 26, vx: s * 330, vy: 0, w: 30, h: 26, dmg: 1, friendly: false, life: 2.4, rot: 0, kind: 'wave' });
          G.shake = 10;
        } else if (b.sub === 1 && b.t <= 0) { b.state = 'idle'; b.t = 1.3; b.move = null; }
        break;
      case 'triple':
        if (b.t <= 0) {
          if (b.sub < 3) {
            b.sub++; b.t = .26;
            const box = { x: b.dir < 0 ? b.x - 62 : b.x + b.w, y: b.y + 6, w: 62, h: b.h - 10 };
            if (overlap(box, p)) hurtPlayer(1, b.x);
            burst(box.x + 30, box.y + 20, 10, '#cfd8e6', 260, 300);
            NS.Audio.sfx('slash');
          } else { b.state = 'idle'; b.t = 1.2; b.move = null; }
        }
        break;
      case 'fan':
        if (b.t <= 0 && b.sub === 0) {
          b.sub = 1; b.t = .7;
          for (let i = 0; i < 5; i++) {
            const a = -0.5 + i * .25;
            const dx = p.x - b.x;
            const dir = dx < 0 ? -1 : 1;
            shots.push({ x: b.x + b.w / 2, y: b.y + b.h / 2, vx: Math.cos(a) * 400 * dir, vy: Math.sin(a) * 400, w: 30, h: 12, dmg: 1, friendly: false, life: 2.2, rot: a, kind: 'qi' });
          }
          NS.Audio.sfx('qi');
        } else if (b.sub === 1 && b.t <= 0) { b.state = 'idle'; b.t = 1.2; b.move = null; }
        break;
      case 'rain':
        if (b.t <= 0 && b.sub < 3) {
          b.sub++; b.t = .35;
          for (let i = 0; i < 4; i++) {
            const rx = b.x - 200 + Math.random() * (b.w + 400);
            shots.push({ x: clamp(rx, 40, gridW * TILE - 40), y: 40, vx: 0, vy: 420, w: 14, h: 34, dmg: 1, friendly: false, life: 3, rot: 0, kind: 'sword' });
          }
        } else if (b.sub >= 3 && b.t <= 0) { b.state = 'idle'; b.t = 1.1; b.move = null; }
        break;
      case 'clone':
        if (b.t <= 0 && b.sub === 0) {
          b.sub = 1; b.t = 1.1;
          for (let i = 0; i < 3; i++)
            shots.push({ x: b.x + b.w / 2, y: b.y + b.h / 2, vx: (i - 1) * 150, vy: -160, w: 26, h: 12, dmg: 1, friendly: false, life: 2.6, rot: 0, kind: 'qi', homing: .9 });
          burst(b.x + b.w / 2, b.y + b.h / 2, 18, '#b98ce8', 300, 300);
        } else if (b.sub === 1 && b.t <= 0) { b.state = 'idle'; b.t = 1.1; b.move = null; }
        break;
      case 'homing':
        if (b.t <= 0 && b.sub < 2) {
          b.sub++; b.t = .5;
          shots.push({ x: b.x + b.w / 2, y: b.y + b.h / 2, vx: (p.x - b.x) * .5, vy: -120, w: 28, h: 14, dmg: 1, friendly: false, life: 3.4, rot: 0, kind: 'qi', homing: 1.4 });
        } else if (b.sub >= 2 && b.t <= 0) { b.state = 'idle'; b.t = 1.0; b.move = null; }
        break;
      case 'sweep':
        if (b.t <= 0) {
          G.flash = .8; G.shake = 20;
          NS.Audio.sfx('ult');
          /* 低空横扫：站在地面会中招，跳起或站在高台可躲 */
          if (p.y + p.h > 13 * TILE - 30) hurtPlayer(2, b.x);
          burst(VW / 2 + camX, 13 * TILE, 30, '#ffd97a', 420, 600);
          b.state = 'idle'; b.t = 1.3; b.move = null;
        }
        break;
      default:
        b.state = 'idle'; b.t = 1.2; b.move = null;
    }
  }

  /* ---------- 投射物 ---------- */
  function updateShots(dt) {
    const p = player;
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      s.life -= dt;
      if (s.homing) {
        const dx = (p.x + p.w / 2) - s.x, dy = (p.y + p.h / 2) - s.y;
        const d = Math.hypot(dx, dy) || 1;
        s.vx += (dx / d) * s.homing * 220 * dt;
        s.vy += (dy / d) * s.homing * 220 * dt;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.rot !== undefined && s.kind === 'arrow') s.rot = Math.atan2(s.vy, s.vx);

      if (s.life <= 0 || s.x < -60 || s.x > gridW * TILE + 60 || isSolid(Math.floor(s.x / TILE), Math.floor(s.y / TILE))) {
        shots.splice(i, 1); continue;
      }
      const box = { x: s.x - s.w / 2, y: s.y - s.h / 2, w: s.w, h: s.h };
      if (s.friendly) {
        for (const e of enemies) {
          if (e.dying) continue;
          if (!overlap(box, e)) continue;
          hurtEnemy(e, s.dmg, Math.sign(s.vx) * 200, 'qi');
          G.combo++; G.comboT = 2.4;
          if (s.pierce-- <= 0) { shots.splice(i, 1); break; }
        }
        if (shots[i] === s && boss && !boss.dying && overlap(box, boss)) {
          hurtEnemy(boss, s.dmg, Math.sign(s.vx) * 60, 'qi');
          if (s.pierce-- <= 0) { shots.splice(i, 1); continue; }
        }
        for (const hz of activeHazards()) {
          if (shots[i] !== s) break;
          if (!overlap(box, hazardBox(hz.o))) continue;
          hurtHazard(hz.o, hz.kind, s.dmg);
          if (s.pierce-- <= 0) { shots.splice(i, 1); break; }
        }
      } else if (player.inv <= 0 && overlap(box, p)) {
        shots.splice(i, 1);
        hurtPlayer(s.dmg, s.x);
      }
    }
  }

  /* ---------- 掉落物吸附 ---------- */
  function updateDrops(dt) {
    const p = player, pcx = p.x + p.w / 2, pcy = p.y + p.h / 2;
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.life -= dt;
      const dx = pcx - d.x, dy = pcy - d.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 90) { d.vx += dx / dist * 900 * dt; d.vy += dy / dist * 900 * dt; }
      d.vy += 900 * dt;
      d.x += d.vx * dt; d.y += d.vy * dt;
      if (isSolid(Math.floor(d.x / TILE), Math.floor(d.y / TILE))) d.vy = Math.min(d.vy, 0), d.y -= 1;
      if (dist < 24 || d.life <= 0) {
        if (dist < 24) {
          if (d.kind === 'coin') { G.coins += Math.round(d.val * st().coinMul); G.score += 5; NS.Audio.sfx('coin'); }
          else if (d.kind === 'hp') { if (G.hp < st().maxHp) { G.hp++; say(pcx, p.y - 8, '+1 气血', '#ff8fa3'); } NS.Audio.sfx('pick'); }
          else { if (G.mp < st().maxMp) G.mp += 2; NS.Audio.sfx('pick'); }
          if (G.coins >= 200) unlock('rich');
        }
        drops.splice(i, 1);
      }
    }
  }

  /* ---------- 机关（沿用） ---------- */
  function updateHazards(dt) {
    const p = player;
    const pr = { x: p.x + 3, y: p.y + 3, w: p.w - 6, h: p.h - 4 };
    for (const v of vents) {
      v.t += dt;
      const cyc = v.t % 2.6;
      v.on = cyc > 1.3 && cyc < 2.2;
      if (v.on && overlap(pr, { x: v.x + 8, y: v.y - TILE * 2 + 6, w: TILE - 16, h: TILE * 2 - 6 })) hurtPlayer(1, v.x);
    }
    for (const s of shooters) {
      s.t += dt;
      if (s.t > 1.7) { s.t = 0; darts.push({ x: s.x + TILE / 2, y: s.y + TILE / 2, vx: s.dir * 260, w: 16, h: 7, life: 3.2 }); }
    }
    for (let i = darts.length - 1; i >= 0; i--) {
      const d = darts[i];
      d.life -= dt; d.x += d.vx * dt;
      if (d.life <= 0 || isSolid(Math.floor(d.x / TILE), Math.floor(d.y / TILE))) { darts.splice(i, 1); continue; }
      if (player.inv <= 0 && overlap(pr, { x: d.x - d.w / 2, y: d.y - d.h / 2, w: d.w, h: d.h })) { darts.splice(i, 1); hurtPlayer(1, d.x); }
    }
    for (const r of rocks) {
      if (r.state === 'idle') {
        if (Math.abs(p.x - r.x) < 240) {
          r.state = 'fall';
          r.rock = { x: r.x + 4, y: r.y - TILE * 9, w: 32, h: 32, vy: 0, hp: r.maxHp, flash: 0, kind: 'rock' };
        }
      } else if (r.state === 'fall') {
        const k = r.rock;
        if (k.flash > 0) k.flash -= dt;
        if (k.hp <= 0) {                       // 被劈碎
          r.state = 'cool'; r.cd = 4; r.rock = null;
          continue;
        }
        k.vy = Math.min(k.vy + GRAVITY * dt, MAX_FALL);
        k.y += k.vy * dt;
        if (overlap(pr, k)) { hurtPlayer(1, k.x); r.state = 'cool'; r.cd = 2.6; r.rock = null; continue; }
        if (isSolid(Math.floor((k.x + 16) / TILE), Math.floor((k.y + k.h) / TILE)) || k.y > gridH * TILE) {
          burst(k.x + 16, k.y + k.h, 10, '#8b7a63', 220, 700);
          G.shake = Math.max(G.shake, 5);
          r.state = 'cool'; r.cd = 2.6; r.rock = null;
        }
      } else { r.cd -= dt; if (r.cd <= 0 && Math.abs(p.x - r.x) > 300) r.state = 'idle'; }
    }
    for (const l of logs) {
      if (l.flash > 0) l.flash -= dt;
      if (l.broken) {                          // 断裂后一段时间会滚出新的
        l.respawn -= dt;
        if (l.respawn <= 0) { l.broken = false; l.hp = l.maxHp; l.x = l.home; l.vx = -Math.abs(l.vx); }
        continue;
      }
      if (l.hp <= 0) { l.broken = true; l.respawn = 8; continue; }
      l.x += l.vx * dt;
      if (l.x < l.x0) { l.x = l.x0; l.vx = Math.abs(l.vx); }
      if (l.x + l.w > l.x1) { l.x = l.x1 - l.w; l.vx = -Math.abs(l.vx); }
      if (player.inv <= 0 && overlap(pr, { x: l.x, y: l.y - l.h, w: l.w, h: l.h })) hurtPlayer(1, l.x);
    }
    const r0 = Math.floor(pr.y / TILE), r1 = Math.floor((pr.y + pr.h) / TILE);
    const c0 = Math.floor(pr.x / TILE), c1 = Math.floor((pr.x + pr.w) / TILE);
    for (let cy = r0; cy <= r1; cy++)
      for (let cx = c0; cx <= c1; cx++)
        if (tile(cx, cy) === '^' && overlap(pr, { x: cx * TILE + 5, y: cy * TILE + 14, w: TILE - 10, h: TILE - 14 })) hurtPlayer(1, cx * TILE);
  }

  /* ---------- 拾取 / 宝箱 / 驿站提示 / 传送门 ---------- */
  function updatePickups(dt) {
    const p = player, pcx = p.x + p.w / 2, pcy = p.y + p.h / 2;
    for (const c of coins) {
      if (c.got) continue;
      const dx = pcx - c.x, dy = pcy - c.y;
      if (dx * dx + dy * dy < 26 * 26) {
        c.got = true;
        G.coins += Math.round(3 * st().coinMul);
        G.score += 10;
        NS.Audio.sfx('coin');
        goldBurst(c.x, c.y, 6);
      }
    }
    for (const b of chests) {
      if (b.open) continue;
      if (overlap(p, { x: b.x, y: b.y, w: b.w, h: b.h })) {
        b.open = true; b.ph = 0;
        G.coins += Math.round(20 * st().coinMul);
        G.score += 60;
        NS.Audio.sfx('chest');
        goldBurst(b.x + b.w / 2, b.y, 22);
        if (Math.random() < .3) dropItem(b.x + b.w / 2, b.y, 'hp', 1);
      }
    }
    for (const inn of inns) inn.glow = Math.abs(player.x + p.w / 2 - inn.x) < 46 ? Math.min(1, inn.glow + dt * 4) : Math.max(0, inn.glow - dt * 4);

    if (shadeEnt) {
      shadeEnt.ph += dt;
      if (Math.hypot(pcx - shadeEnt.x, pcy - shadeEnt.y) < 40) {
        G.coins += shadeEnt.coins;
        G.shade = null; shadeEnt = null;
        NS.Audio.sfx('chest');
        goldBurst(pcx, pcy, 24);
        say(pcx, pcy - 20, '取回 ' + G.coins + ' 枚铜钱', '#f7dd9b');
        unlock('shade');
      }
    }

    if (portal) {
      portal.ph += dt;
      if (Math.abs(pcx - portal.x) < 30 && p.y + p.h > portal.y && p.y < portal.y + TILE * 2) layerClear();
    }
  }

  /* ---------- 过关 / 结算 ---------- */
  function layerClear() {
    G.state = 'clear';
    G.score += 200 + G.hp * 40;
    if (G.layerNoHit) { unlock('noscratch'); G.score += 150; }
    NS.Audio.sfx('portal');
    goldBurst(portal.x, portal.y, 30);
    if (G.layer >= MAX_LAYER) {
      G.score += 1500;
      unlock('clear');
      if (G.time <= 480) unlock('swift');
      NS.Audio.sfx('win');
      finish(true);
    } else {
      setTimeout(() => { if (G.state === 'clear') { G.layer++; loadLayer(G.layer, false); G.state = 'intro'; G.introT = 1.2; NS.Audio.setLayer(G.layer); emit('intro', { layer: G.layer, theme }); } }, 600);
    }
  }

  function finish(win) {
    /* 总分口径只算一次：结算面板、段位、英雄榜都用同一个数，
     * 否则金币与击杀加成会进分数、却不进段位判断。 */
    const total = G.score + G.coins * 2 + G.kills * 10;
    const rec = {
      score: total,
      layer: G.layer, coins: G.coins, kills: G.kills,
      time: G.time, win: !!win, maxCombo: G.maxCombo,
      rank: NS.rankOf(total).name
    };
    const saved = NS.Save.submit(rec);
    G.state = 'result';
    NS.Audio.stopBgm();
    emit('result', { rec, rankIdx: saved.ok ? saved.index : -1, saved: saved.ok, saveCode: saved.code || null });
  }

  function unlock(id) {
    if (NS.Save.unlock(id)) {
      const a = NS.ACHIEVEMENTS.find(x => x.id === id);
      if (a) emit('achievement', a);
    }
  }

  /* ---------- 主更新 ---------- */
  function update(dt) {
    G.t += dt;
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 44);
    if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 2.2);
    if (G.hurtFlash > 0) G.hurtFlash = Math.max(0, G.hurtFlash - dt * 1.6);
    if (G.rot !== 0) G.rot *= Math.pow(.0025, dt);
    if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) G.combo = 0; }
    stepTexts(dt);
    updateFx(dt);

    if (G.state === 'intro') {
      G.introT -= dt;
      if (G.introT <= 0) { G.state = 'play'; emit('introEnd'); }
      stepParticles(dt);
      return;
    }
    if (G.state !== 'play') { stepParticles(dt); return; }

    G.time += dt;

    /* 顿帧：逻辑近乎停住，特效以正常速度继续，打击更“实” */
    if (G.freeze > 0) {
      G.freeze -= dt;
      const fdt = dt * .06;
      stepParticles(dt * .55);
      updatePlayer(fdt);
      updateEnemies(fdt);
      updateBoss(fdt);
      return;
    }
    /* 慢动作（击杀 / 处决） */
    if (G.warpT > 0) { G.warpT -= dt; if (G.warpT <= 0) G.warp = 1; }
    if (G.exec > 0) { G.execT -= dt; if (G.execT <= 0) G.exec = 0; }

    /* 罡气护盾自动回复 */
    if (st().shieldRegen) {
      player.shieldT += dt;
      if (player.shieldT > 8) { player.shieldT = 0; player.shield = Math.min(3, player.shield + 1); }
    }

    const sdt = dt * (G.warp || 1);
    updatePlayer(sdt);
    updateAttack(sdt);
    updateEnemies(sdt);
    updateBoss(sdt);
    updateShots(sdt);
    updateHazards(sdt);
    updateDrops(sdt);
    updatePickups(sdt);
    stepParticles(dt);

    if (player.charging) {
      player.charge += sdt;
      if (Math.random() < dt * 30) {
        const a = Math.random() * 6.28, r = 40 - Math.min(30, player.charge * 30);
        particles.push({
          x: player.x + player.w / 2 + Math.cos(a) * r, y: player.y + player.h / 2 + Math.sin(a) * r,
          vx: -Math.cos(a) * 140, vy: -Math.sin(a) * 140, life: .3, max: .3,
          color: player.charge >= 1 ? '#ffd97a' : '#6fb6cf', size: 3, grav: 0
        });
      }
    }
  }

  function updatePlayer(dt) {
    const p = player;
    if (p.inv > 0) p.inv -= dt;
    if (p.wallLock > 0) p.wallLock -= dt;
    if (p.atkLabel && p.atkLabel.life > 0) p.atkLabel.life -= dt;
    if (p.drink > 0) {
      p.drink -= dt;
      if (p.drink <= 0) { G.hp = Math.min(st().maxHp, G.hp + 2); say(p.x + p.w / 2, p.y - 12, '+2 气血', '#ff8fa3'); goldBurst(p.x + p.w / 2, p.y, 8); }
    }

    const locked = p.drink > 0;
    const wantDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const dir = (p.wallLock > 0 || locked) ? 0 : wantDir;
    /* 朝向只由左右移动决定：出招中锁定，上斩/下斩不会改变左右朝向 */
    if (!p.atk && dir !== 0) p.facing = dir;
    const spd = st().speed;
    /* 出招期间的移动控制：一/二段 65%、三段 35%、下劈空中 55%（表里配） */
    const ctl = p.atk ? (p.atk.move || 1) : 1;

    if (dir !== 0) {
      const mx = RUN_MAX * spd * ctl;
      /* 突进 / 蹬墙带来的超速：不再加速，只按 700/s 缓慢回落 */
      if (Math.sign(p.vx) === dir && Math.abs(p.vx) > mx) {
        p.vx -= dir * Math.min(Math.abs(p.vx) - mx, 700 * dt);
      } else {
        p.vx += dir * (p.onGround ? ACC_G : ACC_A) * dt * spd * ctl;
        /* 严格封顶：常规奔跑不超过 RUN_MAX，避免按住方向键时速度无限累积 */
        if (p.vx * dir > mx) p.vx = dir * mx;
      }
    } else {
      const fr = (p.onGround ? FRIC_G : FRIC_A) * dt;
      if (Math.abs(p.vx) <= fr) p.vx = 0; else p.vx -= Math.sign(p.vx) * fr;
    }

    if (input.jumpQueued) { p.buffer = BUFFER; input.jumpQueued = false; }
    p.buffer = Math.max(0, p.buffer - dt);
    p.coyote = p.onGround ? COYOTE : Math.max(0, p.coyote - dt);

    const side = wallSide();
    p.wall = side;
    p.sliding = !p.onGround && side !== 0 && p.vy > 0 && ((side < 0 && input.left) || (side > 0 && input.right));

    /* 重斩收招后半段可以被跳跃取消：想走位就跳，不必等收招 */
    if (p.atk && p.atk.kind === 'h' && p.atk.step === 2 && p.atk.phase === 'rec'
      && p.atk.t - (p.atk.w + p.atk.a) >= p.atk.r * .5 && p.buffer > 0) {
      p.atk = null;
      p.atkNext = 0;
      p.lastStep = -1;
      p.queueT = 0;
    }

    if (p.buffer > 0 && !locked) {
      if (!p.onGround && side !== 0) {
        p.vy = WJ_VY; p.vx = -side * WJ_VX; p.wallLock = WJ_LOCK;
        p.facing = -side; p.canDouble = true; p.sliding = false;
        p.wallCombo++;
        NS.Audio.sfx('wall');
        burst(p.x + (side < 0 ? 0 : p.w), p.y + p.h / 2, 8, theme.edge, 220, 380);
        p.buffer = 0;
      } else if (p.onGround || p.coyote > 0) {
        p.vy = JUMP_V; p.onGround = false; p.canDouble = true; p.squash = .78;
        p.jumpsLeft = st().tripleJump ? 2 : 1;
        NS.Audio.sfx('jump');
        burst(p.x + p.w / 2, p.y + p.h, 5, 'rgba(255,255,255,.45)', 200, 420);
        p.buffer = 0; p.coyote = 0;
      } else if (p.canDouble || p.jumpsLeft > 0) {
        if (p.jumpsLeft > 0) p.jumpsLeft--;
        p.vy = DJUMP_V; p.canDouble = false; p.squash = .8;
        NS.Audio.sfx('double');
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * 6.28;
          particles.push({ x: p.x + p.w / 2 + Math.cos(a) * 10, y: p.y + p.h / 2, vx: Math.cos(a) * 130, vy: Math.sin(a) * 130, life: .35, max: .35, color: theme.edge, size: 3, grav: 120 });
        }
        p.buffer = 0;
      }
    }

    let g = GRAVITY;
    if (p.sliding) p.vy = Math.min(p.vy + g * dt * .35, WALL_SLIDE);
    else {
      if (p.vy < 0) g *= input.jump ? .72 : 1.6; else g *= 1.12;
      p.vy = Math.min(p.vy + g * dt, MAX_FALL);
    }

    const wasGround = p.onGround;
    p.onGround = false;
    moveX(p, p.vx * dt);
    moveY(p, p.vy * dt, true);
    if (p.onGround) { p.canDouble = true; p.wallCombo = 0; p.jumpsLeft = st().tripleJump ? 2 : 1; }
    else if (wasGround && p.vy > 0) p.coyote = COYOTE;

    p.x = clamp(p.x, 0, gridW * TILE - p.w);
    p.anim += Math.abs(p.vx) * dt * .05;
    p.squash = lerp(p.squash, 1, 1 - Math.pow(.0001, dt));

    if (Math.abs(p.vx) > 200 || Math.abs(p.vy) > 600) {
      p.trail.push({ x: p.x, y: p.y, life: .22 });
      if (p.trail.length > 8) p.trail.shift();
    }
    for (let i = p.trail.length - 1; i >= 0; i--) { p.trail[i].life -= dt; if (p.trail[i].life <= 0) p.trail.splice(i, 1); }

    if (p.y > gridH * TILE + 80) { p.inv = 0; hurtPlayer(1, p.x); resetPlayer(); return; }
    unstick();
  }

  function stepTexts(dt) {
    for (let i = texts.length - 1; i >= 0; i--) {
      const t = texts[i];
      t.life -= dt; t.y -= dt * 34;
      if (t.life <= 0) texts.splice(i, 1);
    }
  }
  function stepParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    }
  }
  function updateCamera(dt) {
    const tx = clamp(player.x + player.w / 2 - VW / 2 + player.vx * .18, 0, Math.max(0, gridW * TILE - VW));
    const ty = clamp(player.y + player.h / 2 - VH / 2 - 30, 0, Math.max(0, gridH * TILE - VH));
    const k = 1 - Math.pow(.0008, dt);
    camX = lerp(camX, tx, k);
    camY = lerp(camY, ty, k);
  }

  /* ================= 渲染 ================= */
  function rr(g, x, y, w, h, r) {
    const k = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + k, y);
    g.arcTo(x + w, y, x + w, y + h, k);
    g.arcTo(x + w, y + h, x, y + h, k);
    g.arcTo(x, y + h, x, y, k);
    g.arcTo(x, y, x + w, y, k);
    g.closePath();
  }

  function draw() {
    const g = ctx;
    g.save();
    /* 震屏：位移 + 大冲击时的轻微旋转 */
    if (G.shake > .3) {
      const s = G.shake;
      g.translate(VW / 2, VH / 2);
      if (Math.abs(G.rot) > .0005) g.rotate(G.rot * (Math.random() - .5) * 2);
      g.translate(-VW / 2, -VH / 2);
      g.translate((Math.random() - .5) * s * .75, (Math.random() - .5) * s * .75);
    }
    drawSky(g);
    g.save();
    g.translate(-Math.round(camX), -Math.round(camY));
    drawTiles(g);
    drawVents(g);
    drawChests(g);
    drawInns(g);
    drawPortal(g);
    drawCoins(g);
    drawRocks(g);
    drawLogs(g);
    drawShade(g);
    drawDrops(g);
    drawEnemies(g);
    if (boss) drawBoss(g);
    drawDarts(g);
    drawShots(g);
    drawPlayer(g);
    drawRings(g);
    drawFlashes(g);
    drawParticles(g);
    drawTexts(g);
    g.restore();
    drawForeground(g);
    g.restore();
  }

  function drawSky(g) {
    const sky = g.createLinearGradient(0, 0, 0, VH);
    sky.addColorStop(0, theme.sky[0]); sky.addColorStop(.55, theme.sky[1]); sky.addColorStop(1, theme.sky[2]);
    g.fillStyle = sky; g.fillRect(0, 0, VW, VH);
    const sx = VW * .74 - camX * .05, sy = 128;
    const gl = g.createRadialGradient(sx, sy, 8, sx, sy, 150);
    gl.addColorStop(0, 'rgba(255,220,160,.45)'); gl.addColorStop(1, 'rgba(255,220,160,0)');
    g.fillStyle = gl; g.beginPath(); g.arc(sx, sy, 150, 0, 6.2832); g.fill();
    g.fillStyle = 'rgba(255,240,205,.9)'; g.beginPath(); g.arc(sx, sy, 36, 0, 6.2832); g.fill();
    hills(g, theme.far, 60, .0022, VH - 250, .06);
    hills(g, theme.mid, 44, .0034, VH - 190, .13);
    hills(g, theme.near, 30, .0051, VH - 130, .24);
    decor(g);
  }
  function hills(g, color, amp, freq, base, par) {
    g.fillStyle = color; g.beginPath(); g.moveTo(0, VH);
    for (let x = 0; x <= VW; x += 12) {
      const wx = x + camX * par;
      g.lineTo(x, base + Math.sin(wx * freq) * amp + Math.sin(wx * freq * 2.3 + 1.6) * amp * .32);
    }
    g.lineTo(VW, VH); g.closePath(); g.fill();
  }
  function decor(g) {
    const par = .38;
    if (theme.decor === 'bamboo') {
      g.strokeStyle = theme.mid;
      for (let i = 0; i < 14; i++) {
        const bx = ((i * 173) - camX * par) % (VW + 200);
        const x = bx < -100 ? bx + VW + 200 : bx;
        g.lineWidth = 10 + (i % 3) * 6; g.globalAlpha = .5;
        g.beginPath(); g.moveTo(x, VH); g.quadraticCurveTo(x + Math.sin(G.t * .5 + i) * 8, VH / 2, x + 16, 0); g.stroke();
      }
      g.globalAlpha = 1;
    } else if (theme.decor === 'lantern') {
      for (let i = 0; i < 9; i++) {
        const x = ((i * 211) - camX * .22) % (VW + 220);
        const px = x < -110 ? x + VW + 220 : x;
        const y = 70 + (i % 3) * 46 + Math.sin(G.t * 1.1 + i) * 6;
        g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(px, y - 30); g.lineTo(px, y - 12); g.stroke();
        const lg = g.createRadialGradient(px, y, 3, px, y, 34);
        lg.addColorStop(0, 'rgba(255,190,110,.55)'); lg.addColorStop(1, 'rgba(255,190,110,0)');
        g.fillStyle = lg; g.beginPath(); g.arc(px, y, 34, 0, 6.2832); g.fill();
        g.fillStyle = '#d63b2f'; rr(g, px - 11, y - 11, 22, 24, 9); g.fill();
        g.fillStyle = '#f7dd9b'; g.fillRect(px - 12, y - 4, 24, 3); g.fillRect(px - 2, y - 13, 4, 4);
      }
    } else if (theme.decor === 'roof') {
      g.fillStyle = theme.near;
      for (let i = 0; i < 6; i++) {
        const x = ((i * 260) - camX * .3) % (VW + 300);
        const px = x < -150 ? x + VW + 300 : x;
        const base = VH - 120 - (i % 2) * 40;
        g.beginPath();
        g.moveTo(px - 130, base); g.quadraticCurveTo(px, base - 66, px + 130, base);
        g.lineTo(px + 120, base + 16); g.quadraticCurveTo(px, base - 44, px - 120, base + 16);
        g.closePath(); g.fill();
      }
    } else if (theme.decor === 'cloud') {
      g.fillStyle = 'rgba(255,235,210,.14)';
      for (let i = 0; i < 8; i++) {
        const x = ((i * 240 + G.t * 12) - camX * .16) % (VW + 300);
        const px = x < -150 ? x + VW + 300 : x;
        const y = 120 + (i % 4) * 70;
        g.beginPath(); g.ellipse(px, y, 110, 22, 0, 0, 6.2832); g.ellipse(px + 60, y + 10, 80, 16, 0, 0, 6.2832); g.fill();
      }
    } else if (theme.decor === 'torch') {
      for (let i = 0; i < 7; i++) {
        const x = ((i * 233) - camX * .26) % (VW + 240);
        const px = x < -120 ? x + VW + 240 : x;
        const y = 150 + (i % 3) * 90, fl = Math.sin(G.t * 7 + i) * 4;
        g.fillStyle = '#5a3a22'; g.fillRect(px - 3, y, 6, 26);
        const fg = g.createRadialGradient(px, y - 6, 2, px, y - 6, 40);
        fg.addColorStop(0, 'rgba(255,180,90,.7)'); fg.addColorStop(1, 'rgba(255,180,90,0)');
        g.fillStyle = fg; g.beginPath(); g.arc(px, y - 6, 40, 0, 6.2832); g.fill();
        g.fillStyle = '#ffb04a'; g.beginPath();
        g.moveTo(px, y - 26 + fl); g.quadraticCurveTo(px + 10, y - 6, px, y + 2); g.quadraticCurveTo(px - 10, y - 6, px, y - 26 + fl); g.fill();
      }
    }
  }

  function drawTiles(g) {
    const c0 = Math.max(0, Math.floor(camX / TILE) - 1);
    const c1 = Math.min(gridW - 1, Math.ceil((camX + VW) / TILE) + 1);
    for (let cy = 0; cy < gridH; cy++)
      for (let cx = c0; cx <= c1; cx++) {
        const c = grid[cy][cx];
        if (c === '.') continue;
        const x = cx * TILE, y = cy * TILE;
        if (c === '#') drawSolid(g, cx, cy, x, y);
        else if (c === '=') drawPlatform(g, x, y);
        else if (c === '^') drawSpike(g, x, y);
      }
  }
  function drawSolid(g, cx, cy, x, y) {
    g.fillStyle = theme.solid; g.fillRect(x, y, TILE, TILE);
    g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x + 5, y + 18, TILE - 10, 3); g.fillRect(x + 13, y + 30, TILE - 26, 3);
    const open = !isSolid(cx, cy - 1) && !isOneWay(cx, cy - 1);
    if (open) {
      g.fillStyle = theme.solidTop; rr(g, x, y, TILE, 9, 3); g.fill();
      g.fillStyle = 'rgba(255,255,255,.32)'; g.fillRect(x + 3, y + 2, TILE - 6, 2);
    }
    if (!isSolid(cx + 1, cy)) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + TILE - 4, y, 4, TILE); }
    if (!isSolid(cx - 1, cy)) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, y, 4, TILE); }
    if (((cx * 7 + cy * 13) % 11) === 0 && open) {
      g.strokeStyle = theme.edge; g.globalAlpha = .35; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x + 12, y - 5); g.lineTo(x + 12, y - 12); g.lineTo(x + 26, y - 12); g.stroke();
      g.globalAlpha = 1;
    }
  }
  function drawPlatform(g, x, y) {
    g.fillStyle = 'rgba(0,0,0,.3)'; rr(g, x + 3, y + 16, TILE - 6, 8, 4); g.fill();
    g.fillStyle = theme.plat; rr(g, x + 1, y + 5, TILE - 2, 13, 5); g.fill();
    g.fillStyle = theme.platTop; rr(g, x + 1, y + 2, TILE - 2, 9, 4); g.fill();
    g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(x + 7, y + 4, TILE - 14, 2);
    g.fillStyle = theme.platTop;
    g.beginPath(); g.moveTo(x, y + 6); g.lineTo(x + 7, y + 2); g.lineTo(x + 7, y + 7); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(x + TILE, y + 6); g.lineTo(x + TILE - 7, y + 2); g.lineTo(x + TILE - 7, y + 7); g.closePath(); g.fill();
  }
  function drawSpike(g, x, y) {
    for (let i = 0; i < 3; i++) {
      const sx = x + 3 + i * 12;
      g.fillStyle = theme.spike;
      g.beginPath(); g.moveTo(sx, y + TILE); g.lineTo(sx + 6, y + 12); g.lineTo(sx + 12, y + TILE); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,.35)';
      g.beginPath(); g.moveTo(sx + 6, y + 12); g.lineTo(sx + 9, y + TILE); g.lineTo(sx + 4, y + TILE); g.closePath(); g.fill();
    }
    g.fillStyle = 'rgba(228,72,60,.22)'; g.fillRect(x, y + TILE - 4, TILE, 4);
  }
  function drawCoins(g) {
    for (const c of coins) {
      if (c.got || c.x < camX - 40 || c.x > camX + VW + 40) continue;
      const bob = Math.sin(G.t * 3 + c.ph) * 3, y = c.y + bob;
      const w = Math.max(2.6, Math.abs(Math.cos(G.t * 2.4 + c.ph)) * 9);
      const gl = g.createRadialGradient(c.x, y, 2, c.x, y, 20);
      gl.addColorStop(0, 'rgba(247,221,155,.4)'); gl.addColorStop(1, 'rgba(247,221,155,0)');
      g.fillStyle = gl; g.beginPath(); g.arc(c.x, y, 20, 0, 6.2832); g.fill();
      const grad = g.createLinearGradient(c.x - w, y - 9, c.x + w, y + 9);
      grad.addColorStop(0, '#fff0c4'); grad.addColorStop(1, '#c99a2e');
      g.fillStyle = grad; g.beginPath(); g.ellipse(c.x, y, w, 9, 0, 0, 6.2832); g.fill();
      g.fillStyle = theme.solid; g.fillRect(c.x - w * .22, y - 3.2, w * .44, 6.4);
    }
  }
  function drawChests(g) {
    for (const b of chests) {
      if (b.x < camX - 60 || b.x > camX + VW + 60) continue;
      const x = b.x, y = b.y, w = b.w, h = b.h;
      g.fillStyle = '#8e1b22'; rr(g, x, y + h * .35, w, h * .65, 3); g.fill();
      g.fillStyle = b.open ? '#5c2f22' : '#a3342f';
      g.save(); g.translate(x, y + h * .35); g.rotate(-(b.open ? Math.min(1, b.ph * 3) : 0) * .9);
      rr(g, 0, -h * .35, w, h * .38, 4); g.fill();
      g.fillStyle = '#e8b44a'; g.fillRect(w * .5 - 5, -h * .35, 10, h * .38);
      g.restore();
      if (!b.open) { g.fillStyle = '#e8b44a'; g.fillRect(x + w * .5 - 6, y + h * .3, 12, 6); }
      b.ph += .016;
    }
  }
  function drawInns(g) {
    for (const inn of inns) {
      if (inn.x < camX - 80 || inn.x > camX + VW + 80) continue;
      const x = inn.x, y = inn.y;
      /* 桌与幌子 */
      g.fillStyle = '#5a3a22'; g.fillRect(x - 22, y + 2, 44, 6);
      g.fillRect(x - 18, y + 8, 5, 14); g.fillRect(x + 13, y + 8, 5, 14);
      g.fillStyle = '#8e1b22'; g.fillRect(x - 30, y - 40, 6, 40);
      g.fillStyle = '#c8202c'; g.fillRect(x - 24, y - 38, 18, 26);
      g.fillStyle = '#f7dd9b'; g.font = '700 13px "STKaiti","KaiTi",serif';
      g.fillText('茶', x - 21, y - 20);
      const gl = g.createRadialGradient(x, y - 10, 4, x, y - 10, 70 + inn.glow * 30);
      gl.addColorStop(0, 'rgba(255,190,110,' + (.28 + inn.glow * .4) + ')');
      gl.addColorStop(1, 'rgba(255,190,110,0)');
      g.fillStyle = gl; g.beginPath(); g.arc(x, y - 10, 100, 0, 6.2832); g.fill();
      if (inn.glow > .2) {
        g.fillStyle = 'rgba(247,221,155,' + inn.glow + ')';
        g.font = '600 12px system-ui, sans-serif';
        g.fillText('按 E 歇脚', x - 30, y - 52);
      }
    }
  }
  function drawShade(g) {
    if (!shadeEnt) return;
    const s = shadeEnt;
    const y = s.y + Math.sin(G.t * 2) * 4;
    const gl = g.createRadialGradient(s.x, y, 4, s.x, y, 60);
    gl.addColorStop(0, 'rgba(120,80,160,.55)'); gl.addColorStop(1, 'rgba(120,80,160,0)');
    g.fillStyle = gl; g.beginPath(); g.arc(s.x, y, 60, 0, 6.2832); g.fill();
    g.fillStyle = '#2a1f35';
    g.beginPath();
    g.moveTo(s.x - 14, y + 18);
    g.quadraticCurveTo(s.x, y - 26, s.x + 14, y + 18);
    g.closePath(); g.fill();
    g.fillStyle = '#f7dd9b';
    g.beginPath(); g.arc(s.x, y + 2, 4, 0, 6.2832); g.fill();
    g.fillStyle = 'rgba(247,221,155,.75)';
    g.font = '600 11px system-ui,sans-serif';
    g.fillText('钱袋 ' + s.coins, s.x - 22, y + 34);
  }
  function drawDrops(g) {
    for (const d of drops) {
      if (d.x < camX - 40 || d.x > camX + VW + 40) continue;
      if (d.kind === 'coin') {
        g.fillStyle = '#f7dd9b';
        const w = Math.max(2, Math.abs(Math.cos(G.t * 5 + d.x)) * 6);
        g.beginPath(); g.ellipse(d.x, d.y, w, 6, 0, 0, 6.2832); g.fill();
      } else if (d.kind === 'hp') {
        g.fillStyle = '#ff5d73';
        g.beginPath(); g.arc(d.x, d.y, 6, 0, 6.2832); g.fill();
        g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(d.x - 2, d.y - 2, 2, 0, 6.2832); g.fill();
      } else {
        g.fillStyle = '#6fb6cf';
        g.beginPath(); g.arc(d.x, d.y, 6, 0, 6.2832); g.fill();
        g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(d.x - 2, d.y - 2, 2, 0, 6.2832); g.fill();
      }
    }
  }
  function drawPortal(g) {
    if (!portal) return;
    const x = portal.x, y = portal.y;
    const gr = g.createLinearGradient(x, y - TILE * 3, x, y + TILE * 2);
    gr.addColorStop(0, 'rgba(247,221,155,0)'); gr.addColorStop(1, 'rgba(247,221,155,.28)');
    g.fillStyle = gr; g.fillRect(x - 22, y - TILE * 3, 44, TILE * 5);
    g.fillStyle = '#3a2a26'; rr(g, x - 20, y - TILE * 2, 40, TILE * 2 + 4, 8); g.fill();
    g.fillStyle = '#241a16'; rr(g, x - 13, y - TILE * 2 + 6, 26, TILE * 2 - 8, 6); g.fill();
    g.save(); g.translate(x, y - TILE + 4); g.rotate(portal.ph * 1.2);
    g.strokeStyle = 'rgba(247,221,155,.85)'; g.lineWidth = 2;
    g.beginPath(); g.arc(0, 0, 15, 0, 6.2832); g.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.2832;
      g.beginPath(); g.moveTo(Math.cos(a) * 15, Math.sin(a) * 15); g.lineTo(Math.cos(a) * 21, Math.sin(a) * 21); g.stroke();
    }
    g.restore();
    g.save(); g.translate(x, y - TILE + 4); g.rotate(-.5 + Math.sin(G.t * 1.4) * .12);
    g.fillStyle = '#e8f2ff'; g.fillRect(-2, -20, 4, 34);
    g.fillStyle = '#e8b44a'; g.fillRect(-8, 12, 16, 4);
    g.restore();
  }
  function drawVents(g) {
    for (const v of vents) {
      if (v.x < camX - 60 || v.x > camX + VW + 60) continue;
      g.fillStyle = '#4a3a30'; rr(g, v.x + 4, v.y + TILE - 10, TILE - 8, 10, 2); g.fill();
      g.fillStyle = '#2a201a'; for (let i = 0; i < 3; i++) g.fillRect(v.x + 8 + i * 9, v.y + TILE - 8, 5, 6);
      if (v.on) {
        const fh = TILE * 2;
        const fg = g.createLinearGradient(v.x, v.y + 4, v.x, v.y - fh);
        fg.addColorStop(0, '#fff0c0'); fg.addColorStop(.45, '#ff9a3c'); fg.addColorStop(1, 'rgba(228,72,60,0)');
        g.fillStyle = fg; g.beginPath();
        g.moveTo(v.x + 8, v.y + 4);
        g.quadraticCurveTo(v.x + 4 + Math.sin(G.t * 18) * 6, v.y - fh * .6, v.x + TILE / 2, v.y - fh);
        g.quadraticCurveTo(v.x + TILE - 4 + Math.sin(G.t * 18 + 1) * 6, v.y - fh * .6, v.x + TILE - 8, v.y + 4);
        g.closePath(); g.fill();
      }
    }
  }
  function drawRocks(g) {
    for (const r of rocks) {
      const k = r.rock; if (!k) continue;
      g.fillStyle = k.flash > 0 ? '#ffffff' : '#6b5a48';
      rr(g, k.x, k.y, k.w, k.h, 8); g.fill();
      g.fillStyle = 'rgba(255,255,255,.18)'; rr(g, k.x + 5, k.y + 5, k.w * .4, k.h * .3, 4); g.fill();
      if (k.hp < r.maxHp) {
        g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(k.x + 6, k.y + 6); g.lineTo(k.x + k.w - 8, k.y + k.h - 8); g.stroke();
      }
    }
  }
  function drawLogs(g) {
    for (const l of logs) {
      if (l.broken || l.x < camX - 90 || l.x > camX + VW + 90) continue;
      g.save(); g.translate(l.x + l.w / 2, l.y - l.h / 2); g.rotate(-l.vx * .004);
      g.fillStyle = l.flash > 0 ? '#ffffff' : '#6b4526';
      rr(g, -l.w / 2, -l.h / 2, l.w, l.h, 10); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.32)'; g.lineWidth = 2;
      for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(i * 12, -l.h / 2 + 4); g.lineTo(i * 12, l.h / 2 - 4); g.stroke(); }
      /* 受损裂纹 */
      if (l.hp < l.maxHp) {
        g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 1.6;
        const dmg = l.maxHp - l.hp;
        for (let i = 0; i <= dmg; i++) {
          g.beginPath();
          g.moveTo(-l.w / 2 + 6 + i * 13, -l.h / 2 + 3);
          g.lineTo(-l.w / 2 + 12 + i * 13, l.h / 2 - 3);
          g.stroke();
        }
      }
      g.restore();
    }
  }
  function drawDarts(g) {
    for (const d of darts) {
      g.save(); g.translate(d.x, d.y); g.rotate(d.vx < 0 ? Math.PI : 0);
      g.fillStyle = '#dfe6f2'; g.beginPath(); g.moveTo(-8, 0); g.lineTo(4, -4); g.lineTo(8, 0); g.lineTo(4, 4); g.closePath(); g.fill();
      g.restore();
    }
  }
  function drawShots(g) {
    for (const s of shots) {
      g.save();
      g.translate(s.x, s.y);
      if (s.friendly) {
        /* 剑气：弯月形剑罡，刃口朝飞行方向 */
        g.rotate(s.rot || 0);
        const R = s.w * 1.15, th = s.h * 1.1, sp = .82;
        g.translate(-R * .5, 0);
        slashTrail(g, R + 5, -sp, sp, th * .8, s.big ? 'rgba(255,217,122,.35)' : 'rgba(191,230,245,.35)', .6);
        slashTrail(g, R, -sp, sp, th, s.big ? '#ffd97a' : '#dff2ff', .95);
        slashTrail(g, R - th * .4, -sp, sp, th * .5, 'rgba(255,255,255,.95)', .85);
        const gl = g.createRadialGradient(R * .5, 0, 2, R * .5, 0, s.w);
        gl.addColorStop(0, s.big ? 'rgba(255,209,102,.35)' : 'rgba(191,230,245,.3)');
        gl.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gl; g.beginPath(); g.arc(R * .5, 0, s.w, 0, 6.2832); g.fill();
      } else {
        if (s.kind === 'fu') {
          g.rotate(G.t * 6);
          g.fillStyle = '#e8dcc0'; g.fillRect(-8, -8, 16, 16);
          g.fillStyle = '#c8202c'; g.fillRect(-4, -4, 8, 8);
        } else if (s.kind === 'sword') {
          g.fillStyle = '#cfd8e6'; g.fillRect(-3, -s.h / 2, 6, s.h);
          g.fillStyle = '#e8b44a'; g.fillRect(-6, s.h / 2 - 5, 12, 4);
        } else if (s.kind === 'wave') {
          g.fillStyle = 'rgba(255,154,60,.75)';
          g.beginPath(); g.moveTo(-s.w / 2, s.h / 2); g.lineTo(0, -s.h / 2); g.lineTo(s.w / 2, s.h / 2); g.closePath(); g.fill();
        } else {
          g.rotate(s.rot || 0);
          g.fillStyle = '#b98ce8';
          g.beginPath(); g.ellipse(0, 0, s.w / 2, s.h / 2, 0, 0, 6.2832); g.fill();
        }
      }
      g.restore();
    }
  }

  function drawEnemies(g) {
    for (const e of enemies) {
      if (e.x < camX - 90 || e.x > camX + VW + 90) continue;
      if (e.dying) {
        g.save(); g.globalAlpha = Math.max(0, e.deadT * 2);
        g.translate(e.x + e.w / 2, e.y + e.h); g.rotate(1.4);
        g.fillStyle = '#2c2228'; rr(g, -e.w / 2, -e.h, e.w, e.h, 8); g.fill();
        g.restore(); continue;
      }
      const cx = e.x + e.w / 2, d = e.def;
      const flash = e.flash > 0;
      g.fillStyle = 'rgba(0,0,0,.28)';
      g.beginPath(); g.ellipse(cx, e.y + e.h + 2, e.w * .45, 4, 0, 0, 6.2832); g.fill();

      const body = flash ? '#ffffff' : d.color;
      if (e.type === 'fei') {                                  // 飞贼
        g.fillStyle = body; rr(g, e.x, e.y, e.w, e.h, 8); g.fill();
        g.fillStyle = flash ? '#fff' : '#e8b44a';
        const flap = Math.sin(e.anim * 2.4) * 8;
        g.beginPath(); g.moveTo(e.x, e.y + 8); g.lineTo(e.x - 16, e.y + 2 + flap); g.lineTo(e.x, e.y + 16); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(e.x + e.w, e.y + 8); g.lineTo(e.x + e.w + 16, e.y + 2 + flap); g.lineTo(e.x + e.w, e.y + 16); g.closePath(); g.fill();
      } else if (e.type === 'ju') {                            // 巨汉
        g.fillStyle = body; rr(g, e.x, e.y, e.w, e.h, 10); g.fill();
        g.fillStyle = flash ? '#fff' : '#3d2f22';
        rr(g, e.x + 4, e.y + 3, e.w - 8, 10, 4); g.fill();
        if (e.state === 'wind') {
          g.strokeStyle = '#ff5d73'; g.lineWidth = 3;
          g.beginPath(); g.arc(cx, e.y + e.h - 10, 26 + Math.sin(G.t * 30) * 4, 0, 6.2832); g.stroke();
        }
      } else if (e.type === 'bao') {                           // 火药人
        g.fillStyle = e.state === 'fuse' && Math.floor(G.t * 20) % 2 ? '#ffb04a' : body;
        rr(g, e.x, e.y, e.w, e.h, 8); g.fill();
        g.fillStyle = '#ffd97a'; g.fillRect(cx - 3, e.y - 6, 6, 6);
      } else if (e.type === 'dun') {                           // 盾卫
        g.fillStyle = body; rr(g, e.x, e.y, e.w, e.h, 8); g.fill();
        g.fillStyle = '#8e9bb0';
        rr(g, e.dir < 0 ? e.x - 6 : e.x + e.w - 4, e.y + 6, 10, e.h - 12, 3); g.fill();
      } else if (e.type === 'fu') {                            // 符师
        g.fillStyle = body; rr(g, e.x, e.y, e.w, e.h, 8); g.fill();
        const wind = e.state === 'wind';
        const k = wind ? 1 - Math.max(0, e.t) / .55 : 0;
        const hx = wind ? cx + e.dir * 14 : cx;         // 蓄力时符纸抬到举起的手上
        const hy = wind ? e.y - 20 - k * 4 : e.y - 10;
        if (wind) {                                      // 抬起的手臂
          g.strokeStyle = '#e8dcc0'; g.lineWidth = 3; g.lineCap = 'round';
          g.beginPath(); g.moveTo(cx + e.dir * 7, e.y + 12); g.lineTo(hx, hy + 8); g.stroke();
          g.lineCap = 'butt';
        }
        g.fillStyle = wind ? '#fff1cf' : '#e8dcc0'; g.fillRect(hx - 6, hy, 12, 14);
        g.fillStyle = '#c8202c'; g.fillRect(hx - 3, hy + 3, 6, 8);
        if (wind) {                                      // 蓄力光环：随抬手进度收拢
          g.strokeStyle = 'rgba(200,32,44,.9)'; g.lineWidth = 2;
          g.beginPath(); g.arc(hx, hy + 7, 12 + (1 - k) * 14, 0, 6.2832 * k + .3); g.stroke();
          g.fillStyle = 'rgba(255,214,120,.28)';
          g.beginPath(); g.arc(hx, hy + 7, 9 * k, 0, 6.2832); g.fill();
        }
      } else if (e.type === 'gong') {                          // 弓手
        g.fillStyle = body; rr(g, e.x, e.y, e.w, e.h, 8); g.fill();
        g.strokeStyle = '#8a5c33'; g.lineWidth = 3;
        g.beginPath(); g.arc(cx + e.dir * 8, e.y + 14, 12, -1.2, 1.2); g.stroke();
        if (e.state === 'wind') {                            // 拉弓蓄势：弓弦拉满 + 红色瞄准线
          const k = 1 - Math.max(0, e.t) / .5;
          g.save();
          g.globalAlpha = .3 + .7 * k;
          g.strokeStyle = '#ff5d73'; g.lineWidth = 2;
          g.beginPath(); g.moveTo(cx + e.dir * 18, e.y + 14); g.lineTo(cx + e.dir * 78, e.y + 14); g.stroke();
          g.strokeStyle = '#e8dcc0'; g.lineWidth = 2;
          g.beginPath();
          g.moveTo(cx + e.dir * 12, e.y + 2);
          g.lineTo(cx + e.dir * (2 - k * 8), e.y + 14);
          g.lineTo(cx + e.dir * 12, e.y + 26);
          g.stroke();
          g.strokeStyle = '#cfd8e6'; g.lineWidth = 2;
          g.beginPath(); g.moveTo(cx + e.dir * (2 - k * 8), e.y + 14); g.lineTo(cx + e.dir * 30, e.y + 14); g.stroke();
          g.restore();
        }
      } else if (e.type === 'elite') {                         // 刀王
        g.fillStyle = body; rr(g, e.x, e.y, e.w, e.h, 9); g.fill();
        g.fillStyle = '#e8b44a'; g.fillRect(e.x + 3, e.y + 4, e.w - 6, 5);
        g.fillStyle = '#ff5d73';
        g.beginPath(); g.arc(cx - 6, e.y + 14, 3, 0, 6.2832); g.fill();
        g.beginPath(); g.arc(cx + 6, e.y + 14, 3, 0, 6.2832); g.fill();
      } else {                                                 // 刀客
        g.fillStyle = body; rr(g, e.x, e.y, e.w, e.h, 8); g.fill();
        g.fillStyle = '#5a4634';
        g.beginPath(); g.moveTo(cx - 15, e.y + 4); g.quadraticCurveTo(cx, e.y - 10, cx + 15, e.y + 4); g.closePath(); g.fill();
      }
      /* 眼 */
      if (!flash) {
        g.fillStyle = '#ffd97a';
        g.fillRect(cx - 6 + e.dir * 2, e.y + (e.type === 'ju' ? 18 : 12), 3, 3);
        g.fillRect(cx + 3 + e.dir * 2, e.y + (e.type === 'ju' ? 18 : 12), 3, 3);
      }
      /* 血条 */
      if (e.hp < e.maxHp) {
        g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(e.x, e.y - 8, e.w, 3);
        g.fillStyle = '#c8202c'; g.fillRect(e.x, e.y - 8, e.w * (e.hp / e.maxHp), 3);
      }
    }
  }

  function drawBoss(g) {
    const b = boss, d = b.def;
    if (b.x < camX - 200 || b.x > camX + VW + 200) return;
    const cx = b.x + b.w / 2;
    const flash = b.flash > 0;
    g.fillStyle = 'rgba(0,0,0,.3)';
    g.beginPath(); g.ellipse(cx, b.y + b.h + 4, b.w * .5, 7, 0, 0, 6.2832); g.fill();
    if (b.dying) g.globalAlpha = clamp(b.deadT / 1.2, 0, 1);

    const body = flash ? '#ffffff' : d.color;
    /* 身躯 */
    g.fillStyle = body; rr(g, b.x, b.y + 12, b.w, b.h - 12, 12); g.fill();
    /* 肩甲 */
    g.fillStyle = flash ? '#fff' : '#2c2228';
    rr(g, b.x - 6, b.y + 14, 16, 20, 6); g.fill();
    rr(g, b.x + b.w - 10, b.y + 14, 16, 20, 6); g.fill();
    /* 头 */
    g.fillStyle = flash ? '#fff' : '#e8dcc0';
    rr(g, cx - 15, b.y, 30, 26, 8); g.fill();
    /* 面具/眼 */
    g.fillStyle = '#ff5d73';
    g.fillRect(cx - 10, b.y + 9, 6, 5);
    g.fillRect(cx + 4, b.y + 9, 6, 5);
    /* 武器 */
    g.save();
    g.translate(cx + b.dir * (b.w / 2 + 6), b.y + b.h * .55);
    g.rotate(b.move === 'triple' ? -1.2 : -.4 + Math.sin(b.anim) * .1);
    g.fillStyle = '#cfd8e6'; g.fillRect(-3, -34, 6, 60);
    g.fillStyle = '#e8b44a'; g.fillRect(-9, 22, 18, 5);
    g.restore();
    /* 蓄力预警 */
    if (b.state === 'cast') {
      const gl = g.createRadialGradient(cx, b.y + b.h / 2, 6, cx, b.y + b.h / 2, 90);
      gl.addColorStop(0, 'rgba(255,93,115,' + (.2 + Math.abs(Math.sin(G.t * 12)) * .3) + ')');
      gl.addColorStop(1, 'rgba(255,93,115,0)');
      g.fillStyle = gl; g.beginPath(); g.arc(cx, b.y + b.h / 2, 90, 0, 6.2832); g.fill();
    }
    g.globalAlpha = 1;
  }

  /* 长剑：沿 +x 方向绘制，原点为握把 */
  function drawSword(g, len, scale) {
    const k = scale || 1;
    g.scale(k, k);
    const w = 5;                                     // 刃宽
    /* 剑柄与剑首 */
    g.fillStyle = '#4a3524';
    g.fillRect(-15, -2.6, 13, 5.2);
    g.fillStyle = '#2b1f16';
    for (let i = 0; i < 3; i++) g.fillRect(-14 + i * 4, -2.6, 1.4, 5.2);
    g.fillStyle = '#e8b44a';
    g.beginPath(); g.arc(-16, 0, 3.4, 0, 6.2832); g.fill();
    /* 剑穗 */
    g.strokeStyle = '#c8202c'; g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(-16, 2);
    g.quadraticCurveTo(-20, 6, -19 + Math.sin(G.t * 6) * 2, 10);
    g.stroke();
    /* 护手 */
    g.fillStyle = '#e8b44a';
    rr(g, -3.5, -8, 5, 16, 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,.55)';
    g.fillRect(-2.8, -6, 1.6, 12);
    /* 剑身：末端收锋 */
    const grd = g.createLinearGradient(0, -w / 2, 0, w / 2);
    grd.addColorStop(0, '#ffffff');
    grd.addColorStop(.45, '#dfe8f5');
    grd.addColorStop(1, '#8e9bb0');
    g.fillStyle = grd;
    g.beginPath();
    g.moveTo(1, -w / 2);
    g.lineTo(len - 9, -w / 2 + .8);
    g.lineTo(len, 0);
    g.lineTo(len - 9, w / 2 - .8);
    g.lineTo(1, w / 2);
    g.closePath(); g.fill();
    /* 刃口高光 */
    g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 1.1;
    g.beginPath(); g.moveTo(2, -w / 2 + 1.1); g.lineTo(len - 10, -w / 2 + 1.9); g.stroke();
    /* 血槽 */
    g.strokeStyle = 'rgba(110,132,164,.5)'; g.lineWidth = .9;
    g.beginPath(); g.moveTo(3, .8); g.lineTo(len - 13, .8); g.stroke();
  }

  /* 新月形斩痕：两端收尖，中段最厚 */
  function slashTrail(g, R, a0, a1, thick, color, alpha) {
    const N = 14;
    g.globalAlpha = alpha;
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i <= N; i++) {
      const u = i / N, a = a0 + (a1 - a0) * u;
      const x = Math.cos(a) * R, y = Math.sin(a) * R;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    for (let i = N; i >= 0; i--) {
      const u = i / N, a = a0 + (a1 - a0) * u;
      const t = thick * Math.sin(Math.PI * Math.pow(u, .75));
      const r = R - t;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath(); g.fill();
    g.globalAlpha = 1;
  }

  function drawPlayer(g) {
    const p = player;
    if (G.state === 'menu') return;
    if (p.inv > 0 && p.inv < 1.0 && Math.floor(G.t * 16) % 2 === 0) return;

    for (const t of p.trail) {
      g.globalAlpha = t.life * 1.6;
      g.fillStyle = 'rgba(215,235,255,.5)';
      rr(g, t.x, t.y, p.w, p.h, 7); g.fill();
    }
    g.globalAlpha = 1;

    const cx = p.x + p.w / 2, sq = p.squash;
    const w = p.w / sq, h = p.h * sq;
    const x = cx - w / 2, y = p.y + p.h - h;

    /* 招式姿态：起手 → 命中 → 收招 三段插值（人物整体不旋转） */
    const pose = p.atk ? attackPose(p.atk) : null;
    const cro = pose ? pose.crouch : 0;          // 重心上下
    const lei = pose ? pose.lean : 0;            // 上身前倾
    const capeP = pose ? pose.cape : 0;

    g.fillStyle = 'rgba(0,0,0,.25)';
    g.beginPath(); g.ellipse(cx, p.y + p.h + 22, w * .5, 5, 0, 0, 6.2832); g.fill();

    /* 披风：被重心与突进带着甩 */
    const swing = Math.sin(G.t * 8) * 5 - p.vx * .02 + capeP * 1.5;
    g.fillStyle = '#c8202c';
    g.beginPath();
    g.moveTo(cx - p.facing * 3, y + 7 + cro * .3);
    g.quadraticCurveTo(cx - p.facing * (14 + Math.abs(p.vx) * .04), y + 12 + swing * .4 + cro * .3, cx - p.facing * (20 + Math.abs(p.vx) * .06), y + 26 + swing + cro * .3);
    g.lineTo(cx - p.facing * (10 + Math.abs(p.vx) * .03), y + 24 + swing * .6 + cro * .3);
    g.closePath(); g.fill();

    /* 腿：出招时前后错步（第三段跨得最开），平时跟跑步节奏 */
    g.fillStyle = '#3d4b60';
    const run = Math.sin(p.anim * 6) * 4;
    if (p.atk) {
      const st2 = p.atk.kind === 'h' && p.atk.step === 2 ? 9 : 3;
      g.fillRect(cx - 6 - p.facing * st2 * .5, y + h - 6, 5, 7);
      g.fillRect(cx + 2 + p.facing * st2 * .7, y + h - 5, 5, 6);
    } else if (p.onGround) {
      g.fillRect(cx - 7 + run, y + h - 5, 5, 6);
      g.fillRect(cx + 2 - run, y + h - 5, 5, 6);
    } else { g.fillRect(cx - 7, y + h - 6, 5, 7); g.fillRect(cx + 3, y + h - 4, 5, 5); }

    /* 上半身：绕髋部轻微前倾 + 随重心下沉 */
    g.save();
    const hipX = cx, hipY = y + h * .68;
    g.translate(hipX, hipY + cro * .5);
    g.rotate(lei * p.facing);
    g.translate(-hipX, -hipY);
    /* 身体 */
    const bg = g.createLinearGradient(x, y, x + w, y + h);
    bg.addColorStop(0, '#e9eff7'); bg.addColorStop(.55, '#b9c9dd'); bg.addColorStop(1, '#7f93ad');
    g.fillStyle = bg; rr(g, x, y, w, h, 8); g.fill();
    g.strokeStyle = 'rgba(24,32,48,.4)'; g.lineWidth = 1.6; rr(g, x + .8, y + .8, w - 1.6, h - 1.6, 7); g.stroke();
    g.fillStyle = '#c8202c'; rr(g, x + 1, y + h * .52, w - 2, 6, 2); g.fill();
    /* 头脸 */
    g.fillStyle = '#f2e3cd'; rr(g, x + 3, y + 4, w - 6, h * .3, 5); g.fill();
    g.fillStyle = '#2e4a63'; rr(g, x + 2, y + 2, w - 4, 6, 3); g.fill();
    const ex = cx + p.facing * 2.5, blink = Math.sin(G.t * 1.3) > .97 ? .25 : 1;
    g.fillStyle = '#20242e';
    g.beginPath(); g.ellipse(ex - 4, y + h * .17, 2, 2.4 * blink, 0, 0, 6.2832); g.fill();
    g.beginPath(); g.ellipse(ex + 4, y + h * .17, 2, 2.4 * blink, 0, 0, 6.2832); g.fill();
    g.restore();

    /* ---- 手臂 / 剑 / 剑光：全部跟着姿态走 ---- */
    if (p.atk) {
      const a = p.atk;
      const len = a.reach * a.sword;
      const W = poseWorld(p, pose, len);
      const shX = W.shX, shY = W.shY, gx = W.gx, gy = W.gy;
      /* 肘部按挥砍方向外翻，手臂是两段而不是一条直线 */
      const dx = gx - shX, dy = gy - shY, dl = Math.hypot(dx, dy) || 1;
      const bend = Math.min(7, dl * .32) * (a.kind === 'h' ? a.dir : (a.kind === 'up' ? 1 : -1));
      const elx = (shX + gx) / 2 - dy / dl * bend;
      const ely = (shY + gy) / 2 + dx / dl * bend;

      g.save();
      g.lineCap = 'round';
      g.strokeStyle = 'rgba(24,32,48,.35)'; g.lineWidth = 8.5;
      g.beginPath(); g.moveTo(shX, shY); g.lineTo(elx, ely); g.lineTo(gx, gy); g.stroke();
      g.strokeStyle = '#a8bbd0'; g.lineWidth = 6.5;
      g.beginPath(); g.moveTo(shX, shY); g.lineTo(elx, ely); g.stroke();
      g.strokeStyle = '#d6e2f0'; g.lineWidth = 4.5;
      g.beginPath(); g.moveTo(elx, ely); g.lineTo(gx, gy); g.stroke();
      g.restore();

      /* 剑光：把剑尖真正划过的弧线取样，越靠刃口越厚 */
      if (a.phase !== 'wind') {
        const prog = clamp((a.t - a.w) / a.a, 0, 1);
        const u0 = Math.max(0, prog - .6);
        const third = a.kind === 'h' && a.step === 2;
        const fade = a.phase === 'rec' ? 1 - clamp((a.t - a.w - a.a) / a.r, 0, 1) : 1;
        const rgb = (a.kind === 'h' && a.step === 1) ? '208,232,255'
          : third ? '255,214,120' : '255,240,205';
        const N = 8, pts = [];
        for (let i = 0; i <= N; i++) {
          const P = actPose(a, u0 + (prog - u0) * (i / N));
          const PW = poseWorld(p, P, len);
          pts.push({
            ang: Math.atan2(PW.ty - shY, PW.tx - shX),
            r: Math.hypot(PW.tx - shX, PW.ty - shY)
          });
        }
        const maxTh = third ? 15 : (a.kind === 'h' ? 10 : 12);
        g.fillStyle = 'rgba(' + rgb + ',' + (.9 * fade).toFixed(3) + ')';
        g.beginPath();
        for (let i = 0; i <= N; i++) {
          const q = pts[i], qx = shX + Math.cos(q.ang) * q.r, qy = shY + Math.sin(q.ang) * q.r;
          if (i === 0) g.moveTo(qx, qy); else g.lineTo(qx, qy);
        }
        for (let i = N; i >= 0; i--) {
          const q = pts[i], th = maxTh * (i / N) * (i / N);
          g.lineTo(shX + Math.cos(q.ang) * (q.r - th), shY + Math.sin(q.ang) * (q.r - th));
        }
        g.closePath(); g.fill();
        /* 刃口亮线 */
        const head = pts[N];
        g.strokeStyle = 'rgba(255,255,255,' + (.95 * fade).toFixed(3) + ')';
        g.lineWidth = third ? 2.4 : 1.6; g.lineCap = 'round';
        g.beginPath();
        g.moveTo(shX + Math.cos(head.ang) * (head.r - maxTh * .55), shY + Math.sin(head.ang) * (head.r - maxTh * .55));
        g.lineTo(shX + Math.cos(head.ang) * head.r, shY + Math.sin(head.ang) * head.r);
        g.stroke();
      }

      /* 长剑：位置与角度完全跟随姿态插值 */
      g.save();
      g.translate(gx, gy);
      g.rotate(W.aw);
      drawSword(g, Math.round(len));
      g.restore();
    } else {
      /* 平时负剑于背后 */
      g.save();
      g.translate(cx - p.facing * 3, y + h * .46);
      g.rotate(p.facing > 0 ? -2.36 : -0.79);
      drawSword(g, 34, .92);
      g.restore();
    }

    /* 出招方向提示：默认关闭，仅开发开关 DEV_ATK_LABEL 打开时显示 0.15 秒 */
    if (DEV_ATK_LABEL && p.atkLabel && p.atkLabel.life > 0) {
      const k = clamp(p.atkLabel.life / ATK_LABEL_T, 0, 1);
      const col = p.atkLabel.txt === '上斩' ? '#bff0ff'
        : p.atkLabel.txt === '下劈' ? '#ffd97a' : '#fff1cf';
      g.save();
      g.globalAlpha = Math.min(1, k * 1.7);
      g.textAlign = 'center';
      g.font = '700 12px "STKaiti","KaiTi",serif';
      g.fillStyle = 'rgba(0,0,0,.55)';
      g.fillText(p.atkLabel.txt, cx + 1, p.y - 15);
      g.fillStyle = col;
      g.fillText(p.atkLabel.txt, cx, p.y - 16);
      g.restore();
    }

    /* 蓄力光环 */
    if (p.charging) {
      const lvl = p.charge < .35 ? 1 : p.charge < 1.0 ? 2 : 3;
      const col = lvl === 3 ? '#ffd97a' : lvl === 2 ? '#b98ce8' : '#6fb6cf';
      g.strokeStyle = col;
      g.lineWidth = 2 + lvl;
      g.globalAlpha = .8;
      g.beginPath(); g.arc(cx, y + h / 2, 22 + lvl * 5 + Math.sin(G.t * 12) * 2, 0, 6.2832); g.stroke();
      g.globalAlpha = 1;
      if (lvl === 3) {
        g.fillStyle = 'rgba(255,217,122,.9)';
        g.font = '700 12px "STKaiti",serif';
        g.fillText('剑阵', cx - 14, y - 12);
      }
    }
    /* 护盾 */
    if (p.shield > 0) {
      g.strokeStyle = 'rgba(111,182,207,.6)'; g.lineWidth = 2;
      g.beginPath(); g.arc(cx, p.y + p.h / 2, 26 + Math.sin(G.t * 4) * 1.6, 0, 6.2832); g.stroke();
    }
  }

  function drawRings(g) {
    for (const r of rings) {
      const a = Math.max(0, r.life / r.max);
      g.globalAlpha = a * .9;
      g.strokeStyle = r.color;
      g.lineWidth = r.w * a;
      g.beginPath(); g.arc(r.x, r.y, r.r, 0, 6.2832); g.stroke();
    }
    g.globalAlpha = 1;
  }
  function drawFlashes(g) {
    for (const f of flashes) {
      const a = Math.max(0, f.life / f.max);
      const grd = g.createRadialGradient(f.x, f.y, 1, f.x, f.y, f.r);
      grd.addColorStop(0, f.color);
      grd.addColorStop(.4, 'rgba(255,241,207,.75)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.globalAlpha = a;
      g.fillStyle = grd;
      g.beginPath(); g.arc(f.x, f.y, f.r * (1.2 - a * .2), 0, 6.2832); g.fill();
    }
    g.globalAlpha = 1;
  }

  function drawParticles(g) {
    for (const p of particles) {
      g.globalAlpha = Math.max(0, p.life / p.max);
      g.fillStyle = p.color;
      const s = p.size * (.35 + (p.life / p.max) * .65);
      g.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    }
    g.globalAlpha = 1;
  }
  function drawTexts(g) {
    g.textAlign = 'center';
    g.font = '700 15px "STKaiti","KaiTi",serif';
    for (const t of texts) {
      g.globalAlpha = Math.min(1, t.life / t.max * 1.6);
      g.fillStyle = 'rgba(0,0,0,.55)';
      g.fillText(t.txt, t.x + 1, t.y + 1);
      g.fillStyle = t.color;
      g.fillText(t.txt, t.x, t.y);
    }
    g.globalAlpha = 1;
    g.textAlign = 'left';
  }
  function drawForeground(g) {
    g.fillStyle = theme.fog; g.fillRect(0, 0, VW, VH);
    const vg = g.createRadialGradient(VW / 2, VH / 2, VH * .4, VW / 2, VH / 2, VH * .95);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.45)');
    g.fillStyle = vg; g.fillRect(0, 0, VW, VH);
    if (G.flash > 0) { g.fillStyle = 'rgba(255,255,255,' + Math.min(.8, G.flash) + ')'; g.fillRect(0, 0, VW, VH); }

    /* 受击红闪（边缘更浓） */
    if (G.hurtFlash > 0) {
      const hf = Math.min(.6, G.hurtFlash);
      const rg = g.createRadialGradient(VW / 2, VH / 2, VH * .25, VW / 2, VH / 2, VH * .85);
      rg.addColorStop(0, 'rgba(200,32,44,0)');
      rg.addColorStop(1, 'rgba(200,32,44,' + hf + ')');
      g.fillStyle = rg; g.fillRect(0, 0, VW, VH);
    }
    /* 慢动作色调 */
    if (G.warp < 1) {
      g.fillStyle = 'rgba(40,20,60,' + ((1 - G.warp) * .22) + ')';
      g.fillRect(0, 0, VW, VH);
    }
    /* BOSS 处决：暗角 + 「伏诛」 */
    if (G.exec > 0) {
      const k = 1 - Math.abs(G.execT - .95) / .95;
      g.fillStyle = 'rgba(0,0,0,' + (.28 + (1 - Math.max(0, G.execT)) * .3) + ')';
      g.fillRect(0, 0, VW, VH);
      g.textAlign = 'center';
      g.font = '700 64px "STKaiti","KaiTi",serif';
      g.globalAlpha = Math.max(0, Math.min(1, k * 2));
      g.fillStyle = 'rgba(0,0,0,.6)';
      g.fillText('伏 诛', VW / 2 + 3, VH / 2 + 3);
      g.fillStyle = '#ff5d73';
      g.fillText('伏 诛', VW / 2, VH / 2);
      g.globalAlpha = 1;
      g.textAlign = 'left';
    }
    /* 连击（随连击数放大） */
    if (G.combo >= 3 && G.state === 'play') {
      const pop = 1 + Math.min(.5, (G.combo - 3) * .012);
      g.save();
      g.translate(VW - 30, VH - 30);
      g.scale(pop, pop);
      g.textAlign = 'right';
      g.font = '700 28px "STKaiti",serif';
      g.fillStyle = 'rgba(255,93,115,.95)';
      g.fillText(G.combo + ' 连', 0, 0);
      g.restore();
      g.textAlign = 'left';
    }
    /* BOSS 关门屏障 */
    if (arena && G.battle && boss && !boss.dying) {
      g.fillStyle = 'rgba(200,32,44,.18)';
      g.fillRect(0, 0, 10, VH);
      g.fillRect(VW - 10, 0, 10, VH);
    }
  }

  /* ---------- 主循环 ---------- */
  let last = performance.now(), acc = 0;
  const STEP = 1 / 60;
  function frame(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (dt > .25) dt = .25;
    acc += dt;
    let guard = 0;
    while (acc >= STEP && guard++ < 6) { update(STEP); updateCamera(STEP); acc -= STEP; }
    draw();
    requestAnimationFrame(frame);
  }

  /* ---------- 对外接口 ---------- */
  NS.api = {
    G, player,
    get theme() { return theme; },
    get stats() { return G.stats; },
    start() {
      NS.Audio.init();
      G.seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
      G.layer = 1; G.coins = 0; G.kills = 0; G.score = 0; G.time = 0;
      G.combo = 0; G.maxCombo = 0;
      G.base = { atk: 1, maxHp: 5, maxMp: 3, potion: 2 };
      G.shopLv = { atk: 0, hp: 0, mp: 0, pot: 0 };
      G.owned = []; G.equipped = [];
      G.shade = null; G.innPoint = null;
      G.potion = 2; G.mp = 0;
      G.freeze = 0; G.warp = 1; G.warpT = 0; G.exec = 0; G.hurtFlash = 0; G.rot = 0;
      recalc();
      G.hp = st().maxHp;
      player.shield = 0; player.shieldT = 0;
      loadLayer(1, true);
      G.state = 'intro'; G.introT = 1.35;
      NS.Audio.setLayer(1); NS.Audio.startBgm();
      emit('intro', { layer: 1, theme });
    },
    begin() { if (G.state === 'intro') { G.introT = 0; G.state = 'play'; } },
    togglePause() {
      if (G.state === 'play') { G.state = 'pause'; NS.Audio.stopBgm(); emit('pause'); }
      else if (G.state === 'pause') { G.state = 'play'; NS.Audio.startBgm(); emit('resume'); }
    },
    closeInn() { if (G.state === 'inn') { G.state = 'play'; emit('resume'); } },
    buy(id) {
      const s = NS.SHOP.find(x => x.id === id);
      if (!s) return false;
      const lv = G.shopLv[id];
      if (lv >= s.max) return false;
      const cost = s.cost(lv);
      if (G.coins < cost) { emit('toast', '铜钱不足'); return false; }
      G.coins -= cost;
      G.shopLv[id] = lv + 1;
      s.apply(G.base);
      recalc();
      if (id === 'hp') G.hp = st().maxHp;
      if (id === 'pot') G.potion = Math.min(st().potion, G.potion + 1);
      NS.Audio.sfx('buy');
      emit('shop', { ok: true });
      return true;
    },
    setEquipped(list) {
      G.equipped = list.slice(0, 5);
      recalc();
      G.hp = Math.min(G.hp, st().maxHp);
      G.mp = Math.min(G.mp, st().maxMp);
    },
    takeCharm(id) {
      if (G.owned.indexOf(id) < 0) G.owned.push(id);
      if (G.equipped.length < 5) G.equipped.push(id);
      recalc();
      if (G.layer >= MAX_LAYER) { finish(true); }
      else { G.layer++; loadLayer(G.layer, false); G.state = 'intro'; G.introT = 1.2; NS.Audio.setLayer(G.layer); NS.Audio.startBgm(); emit('intro', { layer: G.layer, theme }); }
    },
    retryLayer() {
      if (G.state !== 'play' && G.state !== 'pause' && G.state !== 'intro') return;
      loadLayer(G.layer, false);
      G.state = 'play';
      NS.Audio.startBgm();
      emit('resume');
    },
    abort() { G.state = 'result'; NS.Audio.stopBgm(); finish(false); },
    setKey(k, v) {
      if (k === 'jump' && v && !input.jump) input.jumpQueued = true;
      input[k] = v;
    },
    /* 测试钩子：手动推进一帧。无头环境下 rAF 不随虚拟时间走，
     * 测试需要确定性步进时用它，正常游戏不调用。 */
    step(dt) {
      const d = Math.max(0, Math.min(dt || 1 / 60, .05));
      if (G.state === 'play' || G.state === 'intro') { update(d); return true; }
      return false;
    },
    swing, drink,
    startCharge() { if (G.state === 'play') { player.charging = true; player.charge = 0; } },
    releaseCharge() { if (player.charging) { player.charging = false; releaseQi(); } },
    dbg: {
      get grid() { return grid; }, get gridW() { return gridW; }, get gridH() { return gridH; },
      get enemies() { return enemies; }, get boss() { return boss; }, get shots() { return shots; },
      get drops() { return drops; }, get inns() { return inns; }, get portal() { return portal; },
      get logs() { return logs; }, get rocks() { return rocks; },
      get spawn() { return spawn; }, get shade() { return shadeEnt; },
      get camX() { return camX; }, get camY() { return camY; },
      get slash() { return SLASH; }, get particles() { return particles; },
      get atkPose() { return attackPose; }, get poseWorld() { return poseWorld; },
      get texts() { return texts; },
      TILE, isSolid, tileAt: tile,
      load(n) { G.layer = n; loadLayer(n, false); G.state = 'play'; }
    }
  };

  /* 启动 */
  NS.Save.load();
  recalc();
  G.seed = 20250808;
  G.hp = st().maxHp;
  loadLayer(1, true);
  G.state = 'menu';
  requestAnimationFrame(frame);
})(window.JY);
