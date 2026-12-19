# 启动说明 · 剑影江湖

> 只读这一节就能在另一台电脑上把游戏跑起来。玩法与操作步骤见第 2 次报告的工作流程。

## 安装

不需要安装任何软件，也不需要联网、不需要 npm、不需要服务器。

把整个 `game` 文件夹拷到目标电脑的任意目录（例如 `D:\jyjh\game`）。文件夹内应有 `index.html`、`styles.css`、`js/`。

## 配置

无。没有密钥、没有环境变量、没有网络地址、没有配置文件要改。

## 启动

1. 打开文件管理器，进入 `game` 文件夹。
2. 双击 `index.html`（或右键 → 打开方式 → Microsoft Edge / Google Chrome）。
3. 地址栏显示 `file:///.../index.html`，页面出现「剑影江湖」标题与「入 江 湖」按钮，即启动成功。

## 停止

关闭浏览器标签页即可。没有后台进程、没有服务要停。

## 可选自测

需要本机装有 PowerShell 和 Microsoft Edge。在 `game` 文件夹打开 PowerShell 执行：

```
powershell -ExecutionPolicy Bypass -File tests\run.ps1 -Page smoke.html
```

看到 `SUMMARY|pass=15|fail=0` 即通过。没有 Edge 只影响自测，不影响游戏运行。
