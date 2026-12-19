/* ============ 剑影江湖 · 核心：随机数 / 存档 / 段位 / 成就 / 古风音频 ============ */
window.JY = window.JY || {};
(function (NS) {
  'use strict';

  /* ---------- 通用 ---------- */
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  NS.clamp = clamp;
  NS.lerp = lerp;

  /* 种子随机（mulberry32）：同一局可复现 */
  NS.makeRng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  NS.pick = (rng, arr) => arr[Math.floor(rng() * arr.length) % arr.length];

  /* ---------- 段位 ---------- */
  NS.RANKS = [
    { min: 0,    name: '初入江湖', desc: '初出茅庐，尚需磨砺' },
    { min: 1200, name: '小有名气', desc: '已有几分剑意' },
    { min: 2600, name: '一方高手', desc: '名动一方的剑客' },
    { min: 4200, name: '一代宗师', desc: '剑法已入化境' },
    { min: 6500, name: '武林至尊', desc: '天下谁人不识君' }
  ];
  NS.rankOf = function (score) {
    let r = NS.RANKS[0];
    for (const x of NS.RANKS) if (score >= x.min) r = x;
    return r;
  };

  /* ---------- 成就 ---------- */
  NS.ACHIEVEMENTS = [
    { id: 'firstblood', name: '初尝血腥', desc: '斩杀第一名敌人' },
    { id: 'slay50',     name: '斩将五十', desc: '单局斩杀 50 名敌人' },
    { id: 'combo30',    name: '连绵不绝', desc: '单次连击达到 30' },
    { id: 'boss1',      name: '力挫铁掌', desc: '击败铁掌帮主' },
    { id: 'boss2',      name: '鬼面伏诛', desc: '击败鬼面剑客' },
    { id: 'boss3',      name: '剑斩无相', desc: '击败剑魔·无相' },
    { id: 'clear',      name: '剑影江湖', desc: '通关全部八重' },
    { id: 'noscratch',  name: '毫发无伤', desc: '无伤通过一整重' },
    { id: 'rich',       name: '日进斗金', desc: '单局铜钱超过 200 枚' },
    { id: 'shade',      name: '拾回钱袋', desc: '死亡后成功取回钱袋' },
    { id: 'charm5',     name: '五符齐备', desc: '同时装备 5 枚护符' },
    { id: 'swift',      name: '疾如闪电', desc: '八分钟内通关' }
  ];

  /* ---------- 护符：5 槽 / 12 种 ---------- */
  NS.CHARMS = [
    { id: 'duanjin',  name: '断金',  desc: '剑威 +2',                 apply: s => { s.atk += 2; } },
    { id: 'tiegu',    name: '铁骨',  desc: '受到的伤害 -1（最低 1）',   apply: s => { s.def += 1; } },
    { id: 'yinxue',   name: '饮血',  desc: '命中时 15% 回复 1 点气血',  apply: s => { s.leech += .15; } },
    { id: 'yongquan', name: '涌泉',  desc: '内力上限 +2',              apply: s => { s.maxMp += 2; } },
    { id: 'chuanyun', name: '穿云',  desc: '剑气可多穿透 2 个目标',     apply: s => { s.pierce += 2; } },
    { id: 'lianhuan', name: '连环',  desc: '三连击第三段伤害翻倍',       apply: s => { s.combo3 = true; } },
    { id: 'jubao',    name: '聚宝',  desc: '铜钱获取 +50%',            apply: s => { s.coinMul += .5; } },
    { id: 'huihun',   name: '回魂',  desc: '每局一次免死，回满气血',     apply: s => { s.revive += 1; } },
    { id: 'jifeng',   name: '疾风',  desc: '移动速度 +15%',            apply: s => { s.speed += .15; } },
    { id: 'gangqi',   name: '罡气',  desc: '每 8 秒获得 1 层护盾',      apply: s => { s.shieldRegen = true; } },
    { id: 'jianxin',  name: '剑心',  desc: '剑气伤害 +50%，消耗 -1 格',  apply: s => { s.qiDmg += .5; s.qiCost -= 1; } },
    { id: 'taxue',    name: '踏雪',  desc: '二段跳升级为三段跳',         apply: s => { s.tripleJump = true; } }
  ];

  /* ---------- 驿站商店（花铜钱买等级） ---------- */
  NS.SHOP = [
    { id: 'atk', name: '剑威', desc: '平斩与剑气伤害 +1',        cost: l => 120 + l * 100, max: 5, apply: b => { b.atk += 1; } },
    { id: 'hp',  name: '气血', desc: '气血上限 +1',             cost: l => 150 + l * 110, max: 5, apply: b => { b.maxHp += 1; } },
    { id: 'mp',  name: '内力', desc: '内力上限 +1',             cost: l => 180 + l * 130, max: 6, apply: b => { b.maxMp += 1; } },
    { id: 'pot', name: '伤药', desc: '获得 1 个伤药（上限 5 个）', cost: () => 60,            max: 5, apply: b => { b.potion += 1; } }
  ];

  /* ---------- 小怪（7 种）与精英 ---------- */
  NS.ENEMIES = {
    dao:   { name: '刀客',   hp: 3,  dmg: 1, w: 26, h: 32, ai: 'walk',   speed: 62,  coin: [1, 3] },
    fei:   { name: '飞贼',   hp: 2,  dmg: 1, w: 26, h: 24, ai: 'fly',    speed: 92,  coin: [1, 2] },
    dun:   { name: '盾卫',   hp: 5,  dmg: 1, w: 30, h: 34, ai: 'shield', speed: 44,  coin: [3, 5] },
    fu:    { name: '符师',   hp: 3,  dmg: 1, w: 26, h: 32, ai: 'cast',   speed: 40,  coin: [2, 4] },
    ju:    { name: '巨汉',   hp: 9,  dmg: 2, w: 38, h: 42, ai: 'brute',  speed: 38,  coin: [5, 8] },
    bao:   { name: '火药人', hp: 2,  dmg: 2, w: 26, h: 28, ai: 'bomb',   speed: 74,  coin: [2, 4] },
    gong:  { name: '弓手',   hp: 3,  dmg: 1, w: 26, h: 32, ai: 'archer', speed: 48,  coin: [2, 3] },
    elite: { name: '刀王',   hp: 18, dmg: 2, w: 34, h: 40, ai: 'elite',  speed: 80,  coin: [10, 16] }
  };

  /* ---------- BOSS：第 3 / 6 / 8 重，各三阶段 ---------- */
  NS.BOSSES = [
    {
      id: 'tiezhang', name: '铁掌帮主', layer: 3, hp: 46, w: 56, h: 62,
      color: '#7a2b1c', moves: ['dash', 'slam', 'wave'],
      tips: '近身连击 · 蛮牛冲撞 · 震地波'
    },
    {
      id: 'guimian', name: '鬼面剑客', layer: 6, hp: 66, w: 48, h: 60,
      color: '#3c2a4a', moves: ['blink', 'triple', 'fan'],
      tips: '瞬影突进 · 三连斩 · 扇形剑气'
    },
    {
      id: 'jianmo', name: '剑魔·无相', layer: 8, hp: 96, w: 54, h: 66,
      color: '#5c1020', moves: ['rain', 'clone', 'homing', 'sweep'],
      tips: '万剑归宗 · 分身 · 追踪剑气 · 全屏斩'
    }
  ];
  NS.isBossLayer = l => l === 3 || l === 6 || l === 8;

  /* ---------- 存档 ---------- */
  const KEY = 'jyjh_save_v1';
  const DEF = { top: [], ach: {}, plays: 0, coins: 0, best: 0, audio: true, bgm: true };

  /* 契约见 docs/api.md：字段、类型、范围、失败种类都以那份文件为准 */
  const INT = v => typeof v === 'number' && isFinite(v) && Math.floor(v) === v;
  const REC_FIELDS = [
    ['score', 'int', 0, 999999],
    ['layer', 'int', 1, 8],
    ['coins', 'int', 0, 9999],
    ['kills', 'int', 0, 9999],
    ['time', 'num', 0, 86400],
    ['maxCombo', 'int', 0, 9999]
  ];

  function checkRec(rec) {
    if (!rec || typeof rec !== 'object') return { code: 'INVALID_RECORD', field: '*' };
    for (const [f, kind, lo, hi] of REC_FIELDS) {
      const v = rec[f];
      if (v === undefined) return { code: 'INVALID_RECORD', field: f };
      const okType = kind === 'int' ? INT(v) : (typeof v === 'number' && isFinite(v));
      if (!okType) return { code: 'INVALID_RECORD', field: f };
      if (v < lo || v > hi) return { code: 'OUT_OF_RANGE', field: f };
    }
    if (typeof rec.win !== 'boolean') return { code: 'INVALID_RECORD', field: 'win' };
    if (typeof rec.rank !== 'string' || !rec.rank) return { code: 'INVALID_RECORD', field: 'rank' };
    /* 段位必须与分数同源，不允许调用方自行指定一个对不上的名字 */
    if (rec.rank !== NS.rankOf(rec.score).name) return { code: 'INVALID_RECORD', field: 'rank' };
    return null;
  }

  NS.Save = {
    data: null,
    lastError: null,
    load() {
      let d = {};
      try { d = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { d = {}; }
      this.data = Object.assign({}, DEF, d);
      if (!Array.isArray(this.data.top)) this.data.top = [];
      if (!this.data.ach) this.data.ach = {};
      return this.data;
    },
    /* 写盘成功返回 true；失败返回 false 并把原因留在 lastError，不再静默吞掉 */
    save() {
      try {
        localStorage.setItem(KEY, JSON.stringify(this.data));
        this.lastError = null;
        return true;
      } catch (e) {
        this.lastError = (e && e.name) || 'WRITE_FAILED';
        return false;
      }
    },
    submit(rec) {
      const bad = checkRec(rec);
      if (bad) return { ok: false, code: bad.code, field: bad.field };

      /* 先在新对象上算好，落盘成功才替换内存态：失败时页面上的榜单与重启后一致 */
      const cur = this.data;
      const next = {
        top: cur.top.map(x => ({ s: x.s, l: x.l, c: x.c, k: x.k || 0, r: x.r, d: x.d })),
        ach: Object.assign({}, cur.ach),
        plays: cur.plays + 1,
        coins: cur.coins + rec.coins,
        best: Math.max(cur.best, rec.score),
        audio: cur.audio,
        bgm: cur.bgm
      };
      const row = { s: rec.score, l: rec.layer, c: rec.coins, k: rec.kills, r: rec.rank, d: new Date().toISOString().slice(0, 10) };
      next.top.push(row);
      next.top.sort((a, b) => b.s - a.s);
      next.top = next.top.slice(0, 5);
      const index = next.top.indexOf(row);

      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch (e) {
        this.lastError = (e && e.name) || 'WRITE_FAILED';
        return { ok: false, code: 'STORAGE_UNAVAILABLE', field: null };
      }
      this.data = next;
      this.lastError = null;
      return { ok: true, index: index, record: { s: row.s, l: row.l, c: row.c, k: row.k, r: row.r, d: row.d } };
    },
    unlock(id) {
      if (this.data.ach[id]) return false;
      this.data.ach[id] = Date.now();
      this.save();
      return true;
    },
    has(id) { return !!this.data.ach[id]; }
  };

  /* ---------- 古风音频：古筝旋律 + 鼓点，越深层鼓点越密 ---------- */
  const SCALE = [146.83, 164.81, 185.00, 220.00, 246.94, 293.66, 329.63, 369.99, 440.00, 493.88, 587.33];
  /* 五声音阶动机（-1 为休止），每小节 16 个八分音符 */
  const MOTIFS = [
    [0, -1, 2, 3, -1, 2, 0, -1, 4, 3, 2, -1, 0, -1, -1, -1],
    [5, 4, 3, -1, 2, 3, 4, -1, 3, 2, 0, -1, 2, -1, 0, -1],
    [7, -1, 6, 5, -1, 4, 5, -1, 3, 2, 3, 4, -1, 2, 0, -1],
    [2, 3, 4, -1, 5, 6, 5, 4, 3, -1, 2, -1, 0, 2, -1, -1]
  ];

  NS.Audio = {
    ctx: null, master: null, bgmBus: null, sfxBus: null,
    on: true, bgmOn: true, playing: false,
    step: 0, nextTime: 0, bpm: 82, density: 1, motif: 0, timer: null,
    /* 轻微随机音高，避免连续命中时音色呆板 */
    det() { return .94 + Math.random() * .12; },

    init() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.on ? .9 : 0;
      this.master.connect(this.ctx.destination);
      this.bgmBus = this.ctx.createGain();
      this.bgmBus.gain.value = .34;
      this.bgmBus.connect(this.master);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = .55;
      this.sfxBus.connect(this.master);
    },
    setOn(v) {
      this.on = v;
      if (this.master) this.master.gain.value = v ? .9 : 0;
      if (this.data) { }
    },

    /* 古筝拨弦 */
    pluck(freq, when, dur, vol, bus) {
      const c = this.ctx;
      const g = c.createGain();
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(vol, when + .006);
      g.gain.exponentialRampToValueAtTime(.0001, when + dur);
      const o1 = c.createOscillator();
      o1.type = 'triangle';
      o1.frequency.setValueAtTime(freq, when);
      const o2 = c.createOscillator();
      o2.type = 'sine';
      o2.frequency.setValueAtTime(freq * 2.01, when);
      const g2 = c.createGain();
      g2.gain.setValueAtTime(vol * .35, when);
      g2.gain.exponentialRampToValueAtTime(.0001, when + dur * .55);
      o1.connect(g); o2.connect(g2); g2.connect(bus || this.bgmBus); g.connect(bus || this.bgmBus);
      o1.start(when); o2.start(when);
      o1.stop(when + dur + .05); o2.stop(when + dur + .05);
    },
    /* 鼓 */
    drum(when, low, vol) {
      const c = this.ctx;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(low ? 150 : 320, when);
      o.frequency.exponentialRampToValueAtTime(low ? 52 : 120, when + .16);
      g.gain.setValueAtTime(vol, when);
      g.gain.exponentialRampToValueAtTime(.0001, when + (low ? .22 : .12));
      o.connect(g); g.connect(this.bgmBus);
      o.start(when); o.stop(when + .3);
    },
    /* 板 / 梆子 */
    clap(when, vol) {
      const c = this.ctx;
      const len = Math.floor(c.sampleRate * .06);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource();
      src.buffer = buf;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800;
      const g = c.createGain();
      g.gain.value = vol;
      src.connect(bp); bp.connect(g); g.connect(this.bgmBus);
      src.start(when);
    },

    /* ---- BGM 调度 ---- */
    setLayer(layer) {
      this.bpm = 78 + Math.min(46, layer * 6);
      this.density = Math.min(2.2, .8 + layer * .18);
    },
    startBgm() {
      this.init();
      if (!this.ctx || this.playing) return;
      this.playing = true;
      this.step = 0;
      this.nextTime = this.ctx.currentTime + .1;
      this.motif = Math.floor(Math.random() * MOTIFS.length);
      const loop = () => {
        if (!this.playing || !this.ctx) return;
        const spb = 60 / this.bpm / 2;         // 八分音符
        while (this.nextTime < this.ctx.currentTime + .3) {
          this.tick(this.step, this.nextTime);
          this.nextTime += spb;
          this.step++;
        }
        this.timer = setTimeout(loop, 60);
      };
      loop();
    },
    stopBgm() {
      this.playing = false;
      if (this.timer) clearTimeout(this.timer);
      this.timer = null;
    },
    tick(step, t) {
      if (!this.bgmOn) return;
      const bar = Math.floor(step / 16);
      if (step % 16 === 0) this.motif = (this.motif + 1 + bar % 3) % MOTIFS.length;
      const m = MOTIFS[this.motif];
      const n = m[step % 16];
      if (n >= 0) {
        const oct = step % 32 >= 16 ? 2 : 1;
        this.pluck(SCALE[NS.clamp(n + 2, 0, SCALE.length - 1)] * oct, t, .55, .3);
        if (this.density > 1.4 && step % 4 === 2) this.pluck(SCALE[NS.clamp(n + 4, 0, SCALE.length - 1)] * oct, t + .06, .3, .12);
      }
      const s = step % 16;
      if (s === 0 || s === 6 || s === 10) this.drum(t, true, .5);
      if (s === 4 || s === 12) this.clap(t, .16);
      if (this.density > 1.1 && (s === 3 || s === 14)) this.drum(t, false, .22);
      if (this.density > 1.6 && (s === 7 || s === 15)) this.clap(t, .1);
    },

    /* ---- 音效 ---- */
    sfx(name) {
      if (!this.on || !this.ctx) return;
      const t = this.ctx.currentTime;
      const B = this.sfxBus;
      switch (name) {
        case 'jump':   this.pluck(440, t, .22, .3, B); break;
        case 'double': this.pluck(587, t, .26, .32, B); this.pluck(880, t + .05, .2, .18, B); break;
        case 'wall':   this.pluck(330, t, .18, .26, B); this.clap(t, .1); break;
        case 'slide':  this.clap(t, .05); break;
        case 'coin':   this.pluck(1046, t, .16, .3, B); this.pluck(1568, t + .04, .14, .16, B); break;
        case 'chest':  [523, 659, 784, 1046].forEach((f, i) => this.pluck(f, t + i * .07, .4, .28, B)); break;
        case 'stomp':  this.drum(t, false, .5); this.pluck(196, t, .2, .25, B); break;
        case 'hurt':   this.drum(t, true, .55); this.pluck(147, t, .5, .3, B); break;
        case 'shield': this.pluck(1318, t, .3, .28, B); this.pluck(1760, t + .04, .22, .14, B); break;
        case 'portal': [392, 523, 659, 784, 1046].forEach((f, i) => this.pluck(f, t + i * .09, .7, .3, B)); break;
        case 'mod':    this.pluck(659, t, .5, .3, B); this.pluck(988, t + .08, .45, .18, B); break;
        case 'win':    [523, 659, 784, 1046, 1318].forEach((f, i) => this.pluck(f, t + i * .13, 1.1, .3, B)); break;
        case 'lose':   [392, 330, 262, 196].forEach((f, i) => this.pluck(f * .5, t + i * .18, .8, .28, B)); break;
        /* 战斗：按伤害分层，音高与厚度递进 */
        case 'slash':  this.clap(t, .12); this.pluck(880 * this.det(), t, .12, .18, B); break;
        case 'whiff':                                              // 起手：短促气声，明显轻于命中
          this.clap(t, .045); this.pluck(1760 * this.det(), t, .045, .05, B);
          break;
        case 'swing':                                              // 出剑：中气声，随动作推进
          this.clap(t, .075); this.pluck(1320 * this.det(), t, .09, .10, B);
          break;
        case 'swingHeavy':                                         // 第三段：更沉更闷
          this.clap(t, .16); this.pluck(660 * this.det(), t, .16, .16, B);
          this.pluck(990 * this.det(), t, .12, .07, B);
          break;
        case 'hit':
        case 'hit1':
        case 'hit2':
        case 'crit': {
          const lv = name === 'crit' ? 3 : name === 'hit2' ? 2 : 1;
          const base = lv === 3 ? 165 : lv === 2 ? 196 : 262;
          this.clap(t, .1 + lv * .05);                              // 高频撞击
          this.drum(t, lv >= 2, .35 + lv * .1);                     // 低频厚度
          this.pluck(base * this.det(), t, .16 + lv * .04, .22 + lv * .05, B);
          if (lv === 3) { this.pluck(base * 2 * this.det(), t + .03, .3, .12, B); this.drum(t + .05, true, .4); }
          break;
        }
        case 'execute':                                             // 处决起手
          this.drum(t, true, .7); this.clap(t, .3);
          this.pluck(110, t, 1.2, .32, B); this.pluck(147, t + .06, 1, .2, B);
          break;
        case 'phase':                                               // BOSS 阶段转换
          this.drum(t, true, .8); this.clap(t + .02, .28);
          [147, 196, 294].forEach((f, i) => this.pluck(f, t + i * .07, .8, .26, B));
          break;
        case 'hurt2':  this.drum(t, true, .8); this.pluck(110, t, .55, .34, B); this.clap(t + .04, .22); break;
        case 'wood':                                               // 滚木断裂：闷响 + 木屑碎裂
          this.drum(t, false, .55); this.clap(t, .3);
          this.pluck(147 * this.det(), t, .28, .3, B); this.clap(t + .06, .2); this.clap(t + .11, .14);
          break;
        case 'stone':                                              // 落石粉碎
          this.drum(t, true, .6); this.clap(t + .02, .34);
          this.pluck(98 * this.det(), t, .4, .3, B); this.clap(t + .08, .22);
          break;
        case 'kill':   this.drum(t, true, .6); this.pluck(147, t, .4, .3, B); this.clap(t + .05, .2); break;
        case 'block':  this.pluck(1568, t, .12, .22, B); this.clap(t, .18); break;
        case 'qi':     this.pluck(1046, t, .3, .26, B); this.pluck(1318, t + .05, .25, .14, B); break;
        case 'ult':    [659, 880, 1175, 1568].forEach((f, i) => this.pluck(f, t + i * .05, .9, .3, B)); this.drum(t, true, .6); break;
        case 'fizzle': this.pluck(196, t, .16, .16, B); break;
        case 'cast':   this.pluck(392, t, .2, .2, B); this.pluck(494, t + .06, .18, .12, B); break;
        case 'bow':    this.clap(t, .14); this.pluck(660, t, .1, .16, B); break;
        case 'boom':   this.drum(t, true, .7); this.clap(t, .35); this.pluck(98, t, .5, .3, B); break;
        case 'fuse':   this.pluck(660, t, .08, .14, B); break;
        case 'slam':   this.drum(t, true, .7); this.clap(t + .03, .3); break;
        case 'dash':   this.clap(t, .2); this.pluck(330, t, .18, .2, B); break;
        case 'bossroar': this.drum(t, true, .6); this.pluck(110, t, .9, .34, B); this.pluck(165, t + .1, .7, .2, B); break;
        case 'bossdie':  [196, 165, 131, 98, 82].forEach((f, i) => this.pluck(f, t + i * .16, 1.2, .32, B)); this.drum(t, true, .8); break;
        case 'drink':  this.pluck(523, t, .3, .24, B); this.pluck(784, t + .1, .3, .16, B); break;
        case 'inn':    [392, 523, 659].forEach((f, i) => this.pluck(f, t + i * .1, .8, .28, B)); break;
        case 'buy':    this.pluck(1046, t, .14, .26, B); this.pluck(1318, t + .07, .16, .16, B); break;
        case 'die':    [330, 262, 196, 147].forEach((f, i) => this.pluck(f * .5, t + i * .2, 1, .3, B)); break;
        case 'revive': [523, 784, 1046, 1318].forEach((f, i) => this.pluck(f, t + i * .08, .8, .3, B)); break;
        case 'pick':   this.pluck(1318, t, .1, .18, B); break;
      }
    }
  };
})(window.JY);
