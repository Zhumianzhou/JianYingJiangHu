# AGENTS · 剑影江湖

> 写给接手的人与助手：对人和 AI 同时生效。每条规则都写清由哪项检查把关；管不住的如实标"靠自觉"。

## 规则

| 编号 | 规则（必须 / 禁止） | 由哪项检查把关 | 来自哪次问题 |
|---|---|---|---|
| R1 | 允许改动的范围：只能改 `index.html`、`styles.css`、`js/`、`docs/`、`tests/`、`tools/`、`README.md`、`AGENTS.md`、`CONTEXT.md`、`.githooks/pre-commit`；新增文件也只能放这些位置 | `tests/rulecheck.ps1` 比对暂存区 / 工作区路径，越界打印 `[FAIL] R1 outside allowlist: <路径>` 并以非 0 退出 | 报告 07 写启动说明时把首屏按钮名写成"起身上路"（实际"入 江 湖"）；需要白名单限定"只改 docs/start.md 与 CONTEXT.md 指定段落" |
| R2 | 禁止改动的地方：不得手改 `.git/` 内部；`tests/rulecheck.ps1`、`tests/gate.ps1`、`.githooks/pre-commit` 只能在"纯 harness 提交"里改（暂存文件全部属于规则 / 门禁 / 文档本身）；不得删除检查项或放松断言；`tests/baseline.json` 只能调高不能调低 | `tests/rulecheck.ps1` 的 R2 路径判定与断言基线对照（相对 HEAD 只能升）；"是否真的写了理由"没有自动检查，靠自觉 | 报告 07 合并后门禁首跑 FAIL（字段比对漏了 win/rank），修 `tests/gate.ps1` 必须单独提交并写理由，防"改门禁到绿" |
| R3 | 密钥与依赖禁令：不得写入口令、密钥、令牌（私钥块、AKIA、`sk-` 形态、password / token 赋值）；不得引入第三方依赖：不得新增 `package.json` / 锁文件 / `node_modules/`，页面与脚本不得新增外链脚本或 `fetch` / `XHR` / `WebSocket` 请求 | `tests/rulecheck.ps1` 扫暂存区 / 全量文本的密钥正则（`tests/rulecheck.ps1` 自身除外，因含正则字面量）；依赖文件与外链按新增行检查 | 报告 05 约定"零依赖、离线可跑、凭证不入库"；工具边界拒绝 `read_env` / `read_cookie` |
| R4 | 一次改动怎样算通过：提交前跑 `powershell -ExecutionPolicy Bypass -File tests\gate.ps1`，必须看到 `GATE PASS` 且退出码 0；`pre-commit` 钩子自动跑 `tests/rulecheck.ps1 -Staged`，非 0 就拒绝提交 | `tests/gate.ps1` 串联规则检查 + 四套测试 + 字段一致性；`.githooks/pre-commit` 调 `rulecheck.ps1` | 报告 05 改 `core.js` 时整段替换误删 `NS.Save.load()`，启动抛错、首页却照常显示，只有跑测试才暴露；报告 04 的 T6 漏测存储写失败 |
| R5 | 存档字段以 `docs/api.md` 为准：改字段先改文档、同步改 `tests/contract.html`，再改实现；`docs/api.md` 字段表与 `js/core.js` 校验表必须一致 | `tests/gate.ps1` 的字段比对 + `tests/contract.html` | 报告 05 契约漂移演练：改错字段后旧测试仍全绿，说明测试没守住约定 |
| R6 | 工具只读：`tools/game-tool.js` 只允许 `tools/boundary.js` 里 allowed 的 5 个只读操作，拒绝 6 项越权；改边界先改 `boundary.js` | `tests/tool.html`（13 项） | 报告 05 工具边界表与越权拒绝案例 |

## 只能靠自觉、没有自动检查的

- R2 里"改门禁 / 规则脚本时是否真的写了理由、是否真的单独提交"——脚本只能判断暂存文件是否全属 harness，判断不了动机。
- R1 里"改动是否只落在与本次任务相关的区块"——路径白名单管不住同一文件里夹带无关修改，提交前仍要用 `git diff --cached` 人工过一眼。
- R3 里"真实密钥不写进提交说明和聊天"——脚本只扫仓库文件。

## 安装与命令

- 安装提交前钩子（仓库根目录执行一次）：`git config core.hooksPath .githooks`
- 只跑规则检查：`powershell -ExecutionPolicy Bypass -File tests\rulecheck.ps1 -Staged`
- 跑完整门禁：`powershell -ExecutionPolicy Bypass -File tests\gate.ps1`
- 新增测试后同步调高 `tests/baseline.json` 中对应页面的断言条数（只能调高）。
- 启动与操作说明见 `README.md` 与 `docs/start.md`；项目约定见 `CONTEXT.md`。

## 初稿与修改

规则初稿由助手生成，本人核对后改了三处：① 初稿"禁止修改门禁脚本"没有例外，首次跑规则检查时 harness 自己被 R2 拦下（`[FAIL] R2 forbidden path: tests/rulecheck.ps1` 等 3 条），补了"纯 harness 改动单独提交时放行"；② 初稿密钥扫描把 `tests/rulecheck.ps1` 自己的正则字面量扫成命中，改为排除自身并写明理由；③ 门禁初版只打印每页 `SUMMARY`，失败时看不出是哪条断言，补打 `|FAIL|` 行与原因。
