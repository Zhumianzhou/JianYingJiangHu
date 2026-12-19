# 剑影江湖 · 轻功跑酷 Roguelike

纯前端 H5 小游戏：零依赖、零构建、无服务器，双击 `index.html` 即可游玩。启动与操作详见 `docs/start.md`。

## 目录

- `index.html` / `styles.css`：页面与样式
- `js/`：`core.js`（存档 / 段位 / 音频）、`level.js`（关卡）、`game.js`（主循环与战斗）、`ui.js`（界面）
- `docs/api.md`：存档接口约定；`docs/start.md`：启动说明
- `tools/`：只读工具与边界表
- `tests/`：四套测试页、运行脚本 `run.ps1`、门禁 `gate.ps1`、规则检查 `rulecheck.ps1`

## 规则与门禁（Harness）

规则写在根目录 `AGENTS.md`，对人和助手同时生效；每条规则对应的检查见该文件。

安装提交前钩子（仓库根目录执行一次）：

```
git config core.hooksPath .githooks
```

之后每次 `git commit` 会先跑规则检查（改动范围白名单、密钥与依赖禁令、断言基线），违规以非 0 退出并拒绝提交。

只跑规则检查：

```
powershell -ExecutionPolicy Bypass -File tests\rulecheck.ps1 -Staged
```

一条命令跑完整门禁（规则检查 + 冒烟 / 契约 / 工具 / 回归四套测试 + `docs/api.md` 字段表与 `js/core.js` 校验表一致性）：

```
powershell -ExecutionPolicy Bypass -File tests\gate.ps1
```

全绿输出 `GATE PASS` 且退出码 0；任一失败输出 `GATE FAIL` 并列出失败项与失败断言。

新增测试后把 `tests/baseline.json` 中对应页面的断言条数调高（只能调高，不能调低）。
