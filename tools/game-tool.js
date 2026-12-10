/* 把游戏已有的读取能力包装成工具。
 * 依赖 tools/boundary.js 先加载。每次调用都记一条日志，越权与越界同样入账。 */
(function () {
  'use strict';
  var B = window.JYTOOL_BOUNDARY;
  if (!B) throw new Error('JYTOOL_BOUNDARY 未加载：先引入 tools/boundary.js');

  var LOG = [];

  function digest(p) {
    try { return JSON.stringify(p === undefined ? {} : p).slice(0, 120); }
    catch (e) { return '<unserializable>'; }
  }

  function record(tool, params, out) {
    LOG.push({
      t: new Date().toISOString(),
      tool: tool,
      params: digest(params),
      code: out.code || 'OK',
      ok: !!out.ok
    });
    if (LOG.length > 200) LOG.shift();
  }

  function deny(tool, reason, code) {
    return { ok: false, tool: tool, code: code || 'DENIED', reason: reason };
  }

  var impl = {
    read_state: function () {
      var a = window.JY.api, G = a.G;
      return {
        state: G.state, layer: G.layer, hp: G.hp, maxHp: a.stats.maxHp,
        coins: G.coins, kills: G.kills, score: G.score,
        time: Math.round(G.time * 10) / 10, combo: G.combo
      };
    },
    read_layer: function () {
      var a = window.JY.api, d = a.dbg;
      return {
        layer: a.G.layer, gridW: d.gridW, gridH: d.gridH,
        theme: (a.theme && a.theme.name) || String(a.theme || ''),
        enemies: (d.enemies || []).length
      };
    },
    read_save_summary: function () {
      var s = window.JY.Save.data;
      return {
        plays: s.plays, best: s.best, topCount: s.top.length,
        top: s.top.map(function (x) { return { s: x.s, l: x.l, r: x.r }; })
      };
    },
    read_rank: function (p) {
      return window.JY.rankOf(p.score);
    },
    read_stats: function () {
      var s = window.JY.api.stats;
      return { atk: s.atk, maxHp: s.maxHp, maxMp: s.maxMp, speed: s.speed };
    }
  };

  window.JYTOOL = {
    get boundary() { return B; },
    get log() { return LOG.slice(); },
    clearLog: function () { LOG.length = 0; },

    call: function (name, params) {
      var allow = B.allowed.filter(function (x) { return x.name === name; })[0];
      var out;

      if (!allow) {
        var d = B.denied.filter(function (x) { return x.name === name; })[0];
        out = deny(name, d ? d.reason : '未登记的操作一律拒绝');
      } else if (name === 'read_rank') {
        var s = params && params.score;
        var lo = B.limits.score[0], hi = B.limits.score[1];
        if (typeof s !== 'number' || !isFinite(s) || s < lo || s > hi) {
          out = deny(name, 'score 须为 ' + lo + '~' + hi + ' 的有限数字', 'OUT_OF_RANGE');
        } else {
          out = { ok: true, tool: name, data: impl[name](params) };
        }
      } else {
        try {
          out = { ok: true, tool: name, data: impl[name](params || {}) };
        } catch (e) {
          out = { ok: false, tool: name, code: 'INTERNAL', reason: String(e && e.message || e) };
        }
      }

      record(name, params, out);
      return out;
    }
  };
})();
