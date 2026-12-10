/* ============ 剑影江湖 · 界面：HUD / BOSS 血条 / 驿站商店 / 护符 / 结算 ============ */
(function (NS) {
  'use strict';

  const el = id => document.getElementById(id);
  const overlay = el('overlay');
  const hud = {
    hp: el('hud-hp'), mp: el('hud-mp'), potion: el('hud-potion'), charms: el('hud-charms'),
    layer: el('hud-layer'), theme: el('hud-theme'), coin: el('hud-coin'),
    combo: el('hud-combo'), time: el('hud-time'), modbar: el('modbar')
  };
  const bossbar = el('bossbar'), bossName = el('boss-name'), bossHp = el('boss-hp'), bossPhase = el('boss-phase');
  const G = NS.api.G;
  const CN = ['', '一', '二', '三', '四', '五', '六', '七', '八'];
  let lastResult = null, pendingCharm = null, innOpen = false;

  function hide() { overlay.classList.add('hidden'); overlay.innerHTML = ''; }
  function show(html) { overlay.classList.remove('hidden'); overlay.innerHTML = html; }

  /* ---------- 事件 ---------- */
  NS.on = function (name, data) {
    switch (name) {
      case 'intro': showIntro(data); break;
      case 'introEnd': if (G.state === 'play') hide(); break;
      case 'charm': pendingCharm = data; showCharmPick(data); break;
      case 'inn': innOpen = true; showInn(data.shop); break;
      case 'shop': if (innOpen) showInn(NS.SHOP.map(s => ({ id: s.id, name: s.name, desc: s.desc, lv: G.shopLv[s.id], max: s.max, cost: s.cost(G.shopLv[s.id]) }))); break;
      case 'bosshp': showBossBar(data); break;
      case 'result': lastResult = data; bossbar.classList.add('hidden'); showResult(data); break;
      case 'pause': showPause(); break;
      case 'resume':
        innOpen = false;
        if (G.state === 'play') { hide(); }
        if (!G.battle) bossbar.classList.add('hidden');
        break;
      case 'achievement': toastAchv(data); break;
      case 'toast': toast(data); break;
    }
  };

  /* ---------- 开场 ---------- */
  function showStart() {
    const d = NS.Save.data;
    const rk = NS.rankOf(d.best || 0);
    show(`
      <div class="panel">
        <div class="title-big">剑影江湖</div>
        <div class="title-en">JIAN YING JIANG HU · 武侠动作 Roguelike</div>
        <p class="txt">
          少年仗剑入江湖，八重险地随机而生。<br>
          <span style="color:var(--gold-l)">四向剑击</span>破敌、<span style="color:var(--gold-l)">蓄力剑气</span>取远、<span style="color:var(--gold-l)">万剑归宗</span>清场；
          驿站歇脚回气血，铜钱可换剑威与修为，斩落首领方得护符。
        </p>
        <div class="divider"></div>
        <div class="rules">
          <div class="rule"><b>移动身法</b><span><b>A/D</b> 或 <b>←/→</b> 移动 · <b>空格</b> 跳跃 / 二段跳 · 贴墙滑行时按空格即飞檐走壁</span></div>
          <div class="rule"><b>四向剑击</b><span><b>左键</b> 朝面向平斩（连点三段）· <b>按住 W/↑ + 左键</b> 上斩 · <b>空中按住 S/↓ + 左键</b> 下劈，命中敌人可踩怪反弹</span></div>
          <div class="rule"><b>剑气</b><span><b>右键按住</b>蓄力，松手放剑气（按角色朝向发射），蓄满放「万剑归宗」剑阵</span></div>
          <div class="rule"><b>生存</b><span>内力由命中积攒；Q 服药回气血；驿站按 E 歇脚可回满并采买</span></div>
          <div class="rule"><b>目标</b><span>斩穿八重，第 3、6、8 重各有首领，取回首级护符</span></div>
        </div>
        <div class="divider"></div>
        <div class="txt" style="font-size:12.5px;color:var(--dim);letter-spacing:1px">
          江湖履历：${d.plays || 0} 次闯荡 · 最高 ${d.best || 0} 分 · 段位「${rk.name}」
        </div>
        <div class="btns">
          <button class="btn" data-act="start">入 江 湖</button>
          <button class="btn ghost" data-act="help">江湖规矩</button>
          <button class="btn ghost" data-act="rank">英雄榜</button>
        </div>
      </div>`);
  }

  function showHelp() {
    show(`
      <div class="panel">
        <h3>江湖规矩</h3>
        <div class="sub">HOW TO PLAY</div>
        <div class="rules">
          <div class="rule"><b>移动</b><span><b>A/D</b> 或 <b>←/→</b> 移动 · <b>空格</b> 跳跃 / 二段跳（W/↑ 不跳跃，只用于上斩）</span></div>
          <div class="rule"><b>四向剑击</b><span><b>左键</b> 朝角色面向平斩；<b>按住 W/↑ + 左键</b> 上斩；<b>空中按住 S/↓ + 左键</b> 下劈。方向在出招瞬间锁定，中途不变向。</span></div>
          <div class="rule"><b>三连斩</b><span>按节奏连点左键触发三段（横斩 → 回斩 → 重斩）：每段剑锋扫过时按下一段才接得上，乱点只会出一刀。第三段范围与伤害最大，收招后半段可直接跳跃取消。</span></div>
          <div class="rule"><b>下劈反弹</b><span>空中下劈命中敌人或首领时向上弹起（约七成跳高），可连踩；命中机关不反弹。</span></div>
          <div class="rule"><b>剑气 / 剑阵</b><span>右键按住蓄力：短按小剑气，蓄约 1 秒大剑气，内力全满时蓄满放出「万剑归宗」；<b>剑气按角色左右朝向发射</b>。</span></div>
          <div class="rule"><b>内力</b><span>每次命中 +1 格；剑气消耗 1～2 格，剑阵消耗全部。内力不回复气血。</span></div>
          <div class="rule"><b>回气血</b><span>驿站（按 E）回满；击杀掉落血滴会自动吸附；Q 服用伤药（驿站可买）。</span></div>
          <div class="rule"><b>护符</b><span>击败首领掉落护符，最多装 5 枚；驿站采买面板里可随时调整搭配。</span></div>
          <div class="rule"><b>死亡</b><span>铜钱全数掉落，死处留下钱袋，回去触碰取回；再次死亡则旧钱袋消失。</span></div>
        </div>
        <div class="divider"></div>
        <div class="txt" style="font-size:12.5px;color:var(--dim)">
          提示：盾卫正面格挡近战，用剑气破之；火药人靠近会自爆；巨汉抬手时快离开地面范围。
        </div>
        <div class="btns"><button class="btn ghost" data-act="back">返 回</button></div>
      </div>`);
  }

  function showRank(hi) {
    const d = NS.Save.data;
    const rows = d.top.length ? d.top.map((r, i) => `
      <div class="row ${hi === i ? 'me' : ''}">
        <span class="no">${i + 1}</span>
        <span class="sc">${r.s}</span>
        <span class="meta">${r.r || NS.rankOf(r.s).name} · 第${r.l}重 · ${r.k || 0}杀 · ${r.d}</span>
      </div>`).join('') : '<div class="empty">榜上无名，且去闯一遭</div>';
    show(`
      <div class="panel">
        <h3>英雄榜</h3>
        <div class="sub">本机 TOP 5 · 累计闯荡 ${d.plays || 0} 次</div>
        <div class="list">${rows}</div>
        <div class="btns"><button class="btn ghost" data-act="back">返 回</button></div>
      </div>`);
  }

  function showAchv() {
    const d = NS.Save.data;
    const grid = NS.ACHIEVEMENTS.map(a => `
      <div class="achv ${d.ach[a.id] ? 'on' : ''}"><b>${a.name}</b><span>${a.desc}</span></div>`).join('');
    const got = NS.ACHIEVEMENTS.filter(a => d.ach[a.id]).length;
    show(`
      <div class="panel">
        <h3>功名录</h3>
        <div class="sub">已录 ${got} / ${NS.ACHIEVEMENTS.length}</div>
        <div class="achv-grid">${grid}</div>
        <div class="btns"><button class="btn ghost" data-act="back">返 回</button></div>
      </div>`);
  }

  function showIntro(data) {
    const boss = NS.isBossLayer(data.layer);
    show(`
      <div class="intro-wrap">
        <div class="num">第 ${CN[data.layer] || data.layer} 重</div>
        <div class="nm">${boss ? '首 领' : data.theme.name}</div>
        <div class="tip">${boss ? '此重有强敌镇守，全力以赴' : layerTip(data.layer)}</div>
      </div>`);
  }
  function layerTip(l) {
    const t = ['初入江湖，处处留神', '竹林风起，暗器难防', '屋脊之上，一步一险',
      '前有追兵，后有落石', '深处江湖，机关密布', '夜色沉沉，火油遍地',
      '再上两重，方见真章', '最后一重，全力以赴'];
    return t[Math.min(t.length - 1, l - 1)];
  }

  /* ---------- 护符三选一（BOSS 掉落） ---------- */
  function showCharmPick(list) {
    const cards = list.map(c => `
      <div class="card t-gold" data-charm="${c.id}">
        <div class="ctype">护 符</div>
        <div class="cname">${c.name}</div>
        <div class="cdesc">${c.desc}</div>
      </div>`).join('');
    show(`
      <div class="panel">
        <h3>首领伏诛</h3>
        <div class="sub">拾得一门护符，择其一而佩</div>
        <div class="cards">${cards}</div>
        <div class="txt" style="font-size:12px;color:var(--dim)">槽位 ${G.equipped.length}/5${G.equipped.length >= 5 ? '（已满，可在驿站调整）' : ''}</div>
      </div>`);
  }

  /* ---------- 驿站（商店 + 护符搭配） ---------- */
  function showInn(shop) {
    const items = shop.map(s => {
      const maxed = s.lv >= s.max;
      const afford = G.coins >= s.cost;
      return `
        <div class="item">
          <span class="nm">${s.name}</span>
          <span class="ds">${s.desc}</span>
          <span class="lv">${s.lv}/${s.max}</span>
          <button data-buy="${s.id}" ${maxed || !afford ? 'disabled' : ''}>${maxed ? '已满' : s.cost + ' 钱'}</button>
        </div>`;
    }).join('');

    const owned = G.owned.length
      ? NS.CHARMS.filter(c => G.owned.indexOf(c.id) >= 0).map(c => `
          <div class="charm ${G.equipped.indexOf(c.id) >= 0 ? 'on' : ''}" data-charm-toggle="${c.id}">
            <b>${c.name}</b><span>${c.desc}</span>
          </div>`).join('')
      : '<div class="empty" style="padding:14px;color:var(--dim);font-size:12px">尚无护符，击败首领可得</div>';

    show(`
      <div class="panel">
        <h3>驿 站</h3>
        <div class="sub">歇脚回满气血 · 采买 · 调整护符</div>
        <div class="wallet">囊中铜钱：<b>${G.coins}</b> 枚　　当前护符 ${G.equipped.length}/5</div>
        <div class="divider"></div>
        <div class="shop">${items}</div>
        <div class="divider"></div>
        <div style="text-align:left">
          <div style="font-size:13px;color:var(--gold-l);letter-spacing:2px;margin-bottom:6px">护符搭配（点击佩戴 / 卸下）</div>
          <div class="charm-grid">${owned}</div>
        </div>
        <div class="btns">
          <button class="btn" data-act="leave">起 身 上 路</button>
          <button class="btn ghost" data-act="achv">功名录</button>
        </div>
      </div>`);
  }

  /* ---------- 结算 ---------- */
  const SAVE_FAIL_TEXT = {
    STORAGE_UNAVAILABLE: '浏览器存储不可用（无痕模式或空间已满）',
    INVALID_RECORD: '本局数据不完整',
    OUT_OF_RANGE: '本局数据超出范围'
  };

  function showResult(data) {
    const r = data.rec;
    const rk = NS.rankOf(r.score);
    const t = Math.floor(r.time);
    const mm = String(Math.floor(t / 60)).padStart(2, '0'), ss = String(t % 60).padStart(2, '0');
    /* 存档失败必须让玩家看见，不能静默丢成绩（报告 04 的 T6） */
    const warn = data.saved === false
      ? `<div class="save-warn" id="save-warn">本局成绩未能保存：${SAVE_FAIL_TEXT[data.saveCode] || '浏览器存储不可用'}。刷新后不会出现在英雄榜。</div>`
      : '';
    show(`
      <div class="panel">
        <h3>${r.win ? '名动天下' : '力竭倒下'}</h3>
        <div class="sub">${r.win ? '八重走尽，剑影长存' : '铜钱散落江湖，回去可取'}</div>
        ${warn}
        <div class="rank-badge"><b>${rk.name}</b><span>${rk.desc}</span></div>
        <div class="stats">
          <div class="big"><span>总分</span><b>${r.score}</b></div>
          <div><span>深入</span><b>第 ${CN[r.layer] || r.layer} 重</b></div>
          <div><span>斩杀</span><b>${r.kills} 人</b></div>
          <div><span>最高连击</span><b>${r.maxCombo}</b></div>
          <div><span>铜钱</span><b>${r.coins} 枚</b></div>
          <div><span>耗时</span><b>${mm}:${ss}</b></div>
        </div>
        <div class="btns">
          <button class="btn" data-act="again">再 入 江 湖</button>
          <button class="btn red" data-act="poster">生成战绩海报</button>
          <button class="btn ghost" data-act="rank">英雄榜</button>
        </div>
      </div>`);
  }

  function showPause() {
    show(`
      <div class="panel">
        <h3>暂 歇</h3>
        <div class="sub">按 P 或 Esc 继续</div>
        <div class="btns">
          <button class="btn" data-act="resume">继 续</button>
          <button class="btn ghost" data-act="giveup">收剑回庄</button>
        </div>
      </div>`);
  }

  /* ---------- 海报 ---------- */
  function drawPoster(rec) {
    const W = 700, H = 1000;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1b0f10'); bg.addColorStop(.45, '#2a1214'); bg.addColorStop(1, '#120b0a');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const rg = g.createRadialGradient(W * .5, H * .28, 20, W * .5, H * .28, 460);
    rg.addColorStop(0, 'rgba(200,32,44,.45)'); rg.addColorStop(1, 'rgba(200,32,44,0)');
    g.fillStyle = rg; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(232,180,74,.2)'; g.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      const y = 90 + i * 128;
      g.beginPath();
      for (let k = 0; k < 3; k++) {
        const x = 60 + k * 210 + (i % 2) * 60;
        g.moveTo(x, y); g.arc(x + 34, y, 34, Math.PI, 0, true); g.arc(x + 78, y - 12, 22, Math.PI, 0, true);
      }
      g.stroke();
    }
    g.strokeStyle = '#e8b44a'; g.lineWidth = 3; g.strokeRect(26, 26, W - 52, H - 52);
    g.lineWidth = 1; g.strokeRect(38, 38, W - 76, H - 76);
    g.fillStyle = '#e8b44a';
    [[38, 38], [W - 38, 38], [38, H - 38], [W - 38, H - 38]].forEach(p => { g.beginPath(); g.arc(p[0], p[1], 9, 0, 6.2832); g.fill(); });
    g.font = '700 62px "STKaiti","KaiTi","Songti SC",serif';
    g.fillStyle = '#f7dd9b'; g.textAlign = 'center';
    const title = '剑影江湖';
    for (let i = 0; i < title.length; i++) g.fillText(title[i], W - 92, 150 + i * 74);
    g.textAlign = 'left';
    g.font = '600 20px "PingFang SC","Microsoft YaHei",sans-serif';
    g.fillStyle = '#d9c7ae'; g.fillText('江 湖 战 绩', 74, 118);
    g.fillStyle = 'rgba(232,180,74,.5)'; g.fillRect(74, 132, 120, 2);
    g.font = '700 96px "STKaiti","KaiTi",serif';
    g.fillStyle = '#fff1cf'; g.fillText(String(rec.score), 70, 250);
    g.font = '600 18px "PingFang SC",sans-serif';
    g.fillStyle = '#c3aa90'; g.fillText('总分', 74, 278);
    const rows = [
      ['深入', `第 ${CN[rec.layer] || rec.layer} 重`],
      ['斩杀', `${rec.kills} 人`],
      ['最高连击', `${rec.maxCombo}`],
      ['铜钱', `${rec.coins} 枚`],
      ['耗时', `${Math.floor(rec.time / 60)} 分 ${rec.time % 60 | 0} 秒`]
    ];
    rows.forEach((r, i) => {
      const y = 350 + i * 62;
      g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(70, y - 30, 420, 46);
      g.font = '500 19px "PingFang SC",sans-serif'; g.fillStyle = '#bda88f'; g.fillText(r[0], 90, y);
      g.font = '700 22px "STKaiti","KaiTi",serif'; g.fillStyle = '#f7dd9b';
      g.textAlign = 'right'; g.fillText(r[1], 470, y); g.textAlign = 'left';
    });
    const rk = NS.rankOf(rec.score);
    g.save(); g.translate(W - 210, H - 300); g.rotate(-.08);
    g.fillStyle = '#c8202c'; g.fillRect(0, 0, 150, 150);
    g.strokeStyle = 'rgba(255,240,214,.9)'; g.lineWidth = 3; g.strokeRect(9, 9, 132, 132);
    g.fillStyle = '#fff4e4'; g.textAlign = 'center'; g.font = '700 40px "STKaiti","KaiTi",serif';
    g.fillText(rk.name.slice(0, 2), 75, 70); g.fillText(rk.name.slice(2), 75, 118);
    g.restore();
    g.textAlign = 'left';
    g.font = '500 17px "PingFang SC",sans-serif'; g.fillStyle = '#c9b49b';
    const word = rec.win ? '八重走尽，剑影长存江湖。'
      : rec.score >= 4200 ? '剑法已近化境，可惜机缘未到。'
      : rec.score >= 2600 ? '一方高手，只差一步登顶。'
      : rec.score >= 1200 ? '已有几分剑意，还需磨砺。' : '初入江湖，来日方长。';
    g.fillText(word, 70, H - 210);
    g.fillStyle = 'rgba(232,180,74,.45)'; g.fillRect(70, H - 160, 560, 1);
    g.font = '500 15px "PingFang SC",sans-serif'; g.fillStyle = '#9c8873';
    g.fillText('剑影江湖 · 武侠动作', 70, H - 128);
    g.textAlign = 'right'; g.fillText(new Date().toLocaleDateString('zh-CN'), W - 70, H - 128);
    return c;
  }

  function showPoster() {
    if (!lastResult) return;
    const url = drawPoster(lastResult.rec).toDataURL('image/png');
    show(`
      <div class="panel">
        <h3>战绩海报</h3>
        <div class="sub">点击保存，或长按图片另存</div>
        <div class="poster-box"><img src="${url}" alt="战绩海报"></div>
        <div class="btns">
          <a class="btn" download="剑影江湖-战绩.png" href="${url}">保 存 图 片</a>
          <button class="btn ghost" data-act="backresult">返回结算</button>
        </div>
      </div>`);
  }

  /* ---------- 事件绑定 ---------- */
  overlay.addEventListener('click', e => {
    const charm = e.target.closest('[data-charm]');
    if (charm && pendingCharm) {
      NS.api.takeCharm(charm.dataset.charm);
      pendingCharm = null;
      hide();
      return;
    }
    const tg = e.target.closest('[data-charm-toggle]');
    if (tg) {
      const id = tg.dataset.charmToggle;
      const list = G.equipped.slice();
      const i = list.indexOf(id);
      if (i >= 0) list.splice(i, 1);
      else if (list.length < 5) list.push(id);
      else { toast('护符槽已满，先卸下一枚'); return; }
      NS.api.setEquipped(list);
      showInn(NS.SHOP.map(s => ({ id: s.id, name: s.name, desc: s.desc, lv: G.shopLv[s.id], max: s.max, cost: s.cost(G.shopLv[s.id]) })));
      return;
    }
    const buy = e.target.closest('[data-buy]');
    if (buy) { NS.api.buy(buy.dataset.buy); return; }

    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    NS.Audio.init();
    switch (btn.dataset.act) {
      case 'start': NS.api.start(); break;
      case 'help': showHelp(); break;
      case 'rank': showRank(lastResult ? lastResult.rankIdx : -1); break;
      case 'achv': showAchv(); break;
      case 'back': G.state === 'menu' ? showStart() : (innOpen ? showInn(NS.SHOP.map(s => ({ id: s.id, name: s.name, desc: s.desc, lv: G.shopLv[s.id], max: s.max, cost: s.cost(G.shopLv[s.id]) }))) : hide()); break;
      case 'again': NS.api.start(); break;
      case 'poster': showPoster(); break;
      case 'backresult': showResult(lastResult); break;
      case 'resume': NS.api.togglePause(); break;
      case 'leave': innOpen = false; NS.api.closeInn(); break;
      case 'giveup': NS.api.abort(); break;
    }
  });

  document.querySelectorAll('.tool[data-panel]').forEach(b => {
    b.addEventListener('click', () => {
      const p = b.dataset.panel;
      if (p === 'help') showHelp();
      else if (p === 'rank') showRank(lastResult ? lastResult.rankIdx : -1);
      else if (p === 'achv') showAchv();
    });
  });

  const audioBtn = el('btn-audio');
  audioBtn.addEventListener('click', () => {
    NS.Audio.init();
    NS.Audio.on = !NS.Audio.on;
    NS.Audio.setOn(NS.Audio.on);
    NS.Save.data.audio = NS.Audio.on;
    NS.Save.save();
    audioBtn.classList.toggle('off', !NS.Audio.on);
  });

  /* ---------- 提示 ---------- */
  let toastTimer = null;
  function toastMsg(html) {
    let box = el('toast');
    if (!box) {
      box = document.createElement('div');
      box.id = 'toast';
      box.style.cssText = 'position:absolute;left:50%;top:64px;transform:translateX(-50%);z-index:6;' +
        'padding:9px 20px;border-radius:22px;font-size:13px;letter-spacing:2px;pointer-events:none;' +
        'background:rgba(18,13,12,.86);border:1px solid rgba(232,180,74,.5);color:#f7dd9b;' +
        'box-shadow:0 8px 24px rgba(0,0,0,.5);transition:opacity .3s;';
      el('stage').appendChild(box);
    }
    box.innerHTML = html;
    box.style.opacity = '1';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { box.style.opacity = '0'; }, 1800);
  }
  const toast = t => toastMsg(t);
  const toastAchv = a => toastMsg('功名录 · 「' + a.name + '」 ' + a.desc);

  /* ---------- BOSS 血条 ---------- */
  function showBossBar(d) {
    bossbar.classList.remove('hidden');
    bossName.textContent = d.name;
    bossHp.style.width = Math.max(0, (d.hp / d.maxHp) * 100) + '%';
    bossPhase.textContent = d.phase === 1 ? '第一阶段' : d.phase === 2 ? '第二阶段 · 狂气' : '第三阶段 · 拼命';
  }

  /* ---------- HUD ---------- */
  let lastHp = -1, lastMp = -1, lastPot = -1, lastCharms = '';
  function syncHUD() {
    const s = G.stats;
    if (!s) return;
    hud.layer.textContent = '第 ' + (CN[G.layer] || G.layer) + ' 重';
    hud.theme.textContent = NS.api.theme ? NS.api.theme.name : '';
    hud.coin.textContent = G.coins;
    hud.combo.textContent = G.combo + ' 连';
    const t = Math.floor(G.time);
    hud.time.textContent = String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');

    if (G.hp !== lastHp || s.maxHp !== undefined && hud.hp.childElementCount !== s.maxHp) {
      lastHp = G.hp;
      let str = '';
      for (let i = 0; i < s.maxHp; i++) str += '<i class="' + (i < G.hp ? '' : 'dead') + '"></i>';
      hud.hp.innerHTML = str;
    }
    if (G.mp !== lastMp || hud.mp.childElementCount !== s.maxMp) {
      lastMp = G.mp;
      let str = '';
      for (let i = 0; i < s.maxMp; i++) str += '<i class="' + (i < G.mp ? '' : 'dead') + '"></i>';
      hud.mp.innerHTML = str;
    }
    if (G.potion !== lastPot) { lastPot = G.potion; hud.potion.textContent = G.potion; }
    const key = G.equipped.join(',');
    if (key !== lastCharms) {
      lastCharms = key;
      hud.charms.innerHTML = G.equipped.map(id => {
        const c = NS.CHARMS.find(x => x.id === id);
        return c ? '<span title="' + c.name + '：' + c.desc + '">' + c.name[0] + '</span>' : '';
      }).join('');
    }
    if (!G.battle && G.state === 'play' && !NS.isBossLayer(G.layer)) bossbar.classList.add('hidden');
  }
  (function tick() { syncHUD(); requestAnimationFrame(tick); })();

  /* ---------- 触屏 ---------- */
  if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
    el('touch').classList.add('on');
    document.querySelectorAll('.tbtn').forEach(b => {
      const k = b.dataset.k;
      const on = e => {
        e.preventDefault(); NS.Audio.init();
        if (k === 'atk') NS.api.swing();
        else if (k === 'pot') NS.api.drink();
        else if (k === 'qi') { NS.api.startCharge(); }
        else NS.api.setKey(k, true);
      };
      const off = e => {
        e.preventDefault();
        if (k === 'qi') NS.api.releaseCharge();
        else NS.api.setKey(k, false);
      };
      b.addEventListener('pointerdown', on);
      b.addEventListener('pointerup', off);
      b.addEventListener('pointercancel', off);
      b.addEventListener('pointerleave', off);
    });
  }

  /* 启动 */
  NS.Audio.on = NS.Save.data.audio !== false;
  audioBtn.classList.toggle('off', !NS.Audio.on);
  showStart();
})(window.JY);
