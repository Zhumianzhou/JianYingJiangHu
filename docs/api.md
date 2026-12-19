# 核心接口约定 · `JY.Save.submit`

本文件是契约测试的唯一依据。改字段先改本文件，再改实现；实现与本文冲突时以本文为准。

- 实现：`js/core.js` 的 `NS.Save.submit`
- 调用方：`js/game.js` 的 `finish()`（一局结束时唯一调用点）
- 存储：浏览器 `localStorage`，键名 `jyjh_save_v1`，值为 JSON 对象

## 1. 输入

`submit(rec)` 接收一个对象。八个字段全部必填，缺一即拒收。

| 字段 | 类型 | 范围 | 说明 |
|---|---|---|---|
| `score` | int | 0 ~ 999999 | 总分。结算面板、段位、英雄榜同源，只算一次 |
| `layer` | int | 1 ~ 8 | 本局深入到的重数 |
| `coins` | int | 0 ~ 9999 | 本局铜钱 |
| `kills` | int | 0 ~ 9999 | 本局斩杀数 |
| `time` | number | 0 ~ 86400 | 本局耗时（秒），允许小数 |
| `win` | boolean | — | 是否通关 |
| `maxCombo` | int | 0 ~ 9999 | 本局最高连击 |
| `rank` | string | 非空 | **必须等于** `rankOf(score).name`，不一致即拒收 |

`int` 指有限整数（`Math.floor(v) === v`），`3.0` 算 int，`"3"` 不算。

## 2. 成功返回

```json
{
  "ok": true,
  "index": 0,
  "record": { "s": 1200, "l": 3, "c": 5, "k": 2, "r": "小有名气", "d": "2026-12-10" }
}
```

- `index`：本局在 TOP5 中的位次，0 ~ 4；未进前五为 `-1`
- `record`：落盘的行，字段固定为 `s`(score) / `l`(layer) / `c`(coins) / `k`(kills) / `r`(rank) / `d`(日期 `YYYY-MM-DD`)；`top` 里已有的旧行在后续提交时也保留 `k`，缺省按 `0` 处理

成功时同时完成：`plays += 1`、`coins += rec.coins`、`best = max(best, rec.score)`、`top` 按 `s` 降序保留前 5。

## 3. 失败返回

失败一律返回 `{ "ok": false, "code": ..., "field": ... }`，`field` 指出首个出问题的字段。

| code | 触发 | `field` |
|---|---|---|
| `INVALID_RECORD` | 字段缺失、类型不符、`rank` 与 `score` 不匹配 | 出问题的字段名 |
| `OUT_OF_RANGE` | 类型正确但数值越出第 1 节范围 | 出问题的字段名 |
| `STORAGE_UNAVAILABLE` | `localStorage.setItem` 抛错（无痕模式、配额满、被拒） | `null` |

## 4. 失败时的状态保证

**失败不改变内存态**。`STORAGE_UNAVAILABLE` 时 `plays`、`coins`、`best`、`top` 全部保持调用前的值，不得出现"面板上多了一局、重启后没了"的分叉。

调用方必须把 `ok: false` 呈现给玩家，不允许静默丢弃（第 4 次报告的 T6 就是这条没做到）。

## 5. 不在约定内

- 不做跨设备同步，`localStorage` 即本机
- 不做并发写保护，单页单玩家
- `top` 只保留 5 条，第 6 名起不落盘
