# Antigravity 桌面端

状态：Draft Canvas 0.1.20，Antigravity App 插件预览。安装、更新和信任步骤见
[安装和测试](../KIROWEEN-TEST.md) 与 [README](../../README.md#安装)；本文记录能力表、实现差异和验收结果。

Draft Canvas 通过 MCP Apps 的 `aux_pane` 侧栏工作。模型调用 `draft_canvas_publish` 发布 Markdown 全文，首次发布后用 `draft_canvas_open({ id })` 打开相应稿件。用户手改后可查看改动并直接发给 AI，也可以选中文本、填写改写要求、加到待发送列表。发送走 `app.sendMessage` 并指向面板所属对话。 [Antigravity MCP Apps](https://antigravity.google/docs/mcp-apps/)

支持目标为 Antigravity App 2.34.0+。本机版本为 2.36.0.0，agy CLI 1.5.15 用于校验和本机发现。CLI 支持技能和纯文本 MCP 工具，消费级 Gemini 桌面端和网页端均不支持这个面板。 [Antigravity MCP Apps](https://antigravity.google/docs/mcp-apps/)

## 安装和打开

1. 用 Node.js 20+ 运行 `npm install --registry=https://registry.npmmirror.com`、`npm run package:agy`、`npm run install:local -- --force`；或下载 Release 的 `draft-canvas-antigravity-plugin.zip` 解压到插件目录。完整步骤和 `$HOME` / `%USERPROFILE%` 写法见 [KIROWEEN-TEST](../KIROWEEN-TEST.md)。
2. 安装目标为 `~/.gemini/config/plugins/draft-canvas/`。重启桌面端后，在 **Customizations > Installed > Draft Canvas** 按需信任并启用插件及 MCP 服务器。在技能页确认 `draft-fence` 和 `shot-list`。若服务器没有连接，在插件的 **MCP > More actions > Restart** 重启它，并在终端用 `node --version` 确认本机 Node。 [Antigravity 插件开发](https://antigravity.google/docs/build-plugins) · [MCP Apps 本地调试](https://antigravity.google/docs/mcp-apps/#iterating-on-local-plugins)
3. 让 AI 调用 `draft_canvas_open`，或在工具卡片点 **Open in side pane**。也可从 **Overview > Plugins**、侧栏 **+**、**More actions > Plugins** 选择 **Draft Canvas**。 [Antigravity 侧栏](https://antigravity.google/docs/side-panel/)
4. 更新安装用 `npm run install:local -- --force`。卸载时删除上述插件子目录。稿件数据在宿主另行分配的 `${PLUGIN_DATA}` 下。 [Antigravity 插件路径变量](https://antigravity.google/docs/build-plugins/#plugin-path-variables)

## 能力

| HostAdapter 1 能力 | 初版值 | 行为 |
| --- | --- | --- |
| `canReadFullHistory` | `false` | `getHistory` 读取插件版本和发送记录，返回 `window` |
| `canStreamTokens` | `false` | 发布完成后轮询全文 |
| `canSendNow` | `true` | 接入官方 `app.sendMessage`，桌面闭环待验证 |
| `canRewritePersistedUserMessage` | `false` | 已发送的用户消息无编辑接口 |
| `canAppendToComposer` | `false` | `injectNextTurn` 返回 `unsupported` |
| `canAutoOpenPanel` | `false` | 宿主可自动打开，备用入口见上文 |
| `hasHostStorage` | `true` | 通过 app-only 工具读写和丢弃手改 |

`sendNow` 的宿主转录保真度为 `context-only`。真实对话通过 [ADAPTER_INTERFACE §8.1](../ADAPTER_INTERFACE.md#81-reload-test-required-before-declaring-persisted) 后才可提升。用户消息拒绝时保留手改并显示宿主错误，可复制原围栏。剪贴板不可用时可从文本框手动复制。

## 存储和面板

- Antigravity 使用 host-store。`getHistory` 将 `history.jsonl` 与 `sent.jsonl` 合成消息给 core，消息 ID 来自稿件版本或发送记录序号。已发送记录来自插件，因此只能证明插件读回了自己写入的围栏。版本来源与契约正文中以聊天历史为准的宿主不同。
- 每个对话一个目录 `${PLUGIN_DATA}/draft-canvas/scopes/conversation-<对话 ID 的 SHA-256>/`（没有对话 ID 时用 `scopes/default/`），下有 `drafts/current/<id>.md`、`history.jsonl`、`working/<id>.json` 和 `sent.jsonl`。版本先写入并同步临时日志，再原子替换正式日志。重启时会根据日志修复当前全文。手改保留最新 rev，丢弃时保留 rev 以阻止迟到的保存恢复旧稿。
- 工具 ID 为 1–64 个字母、数字、点、下划线或连字符。沿用围栏解析器的首字符规则，从字母或数字开始。Windows 保留文件名和仅大小写有别的冲突 ID 会被拒绝。标题上限为 200 个字符，正文默认 2 MiB UTF-8，可用 `DRAFT_CANVAS_BODY_BYTES` 调整。
- 口播分镜使用 `draft_canvas_publish({ id, title, type: "shot-list", body })`。每个版本单独记录 `type`，修订分镜时继续传入；省略时该版按普通文稿显示。正文相同但类型不同时会发布新版。卡片可切回源码，点击单元格或拖选文字可添加批注，发送的选区坐标以源码为准。完整格式见 [SHOT_LIST.md](../SHOT_LIST.md)。
- 面板可选蓝白、纸质和夜间主题，声音默认关闭。主题和声音通过仅面板可用的 `draft_canvas_preferences` 工具保存到 `${PLUGIN_DATA}/draft-canvas/scopes/default/preferences.json`，所有对话共用。
- 按对话分开存稿（C10，2026-12-01 真机实测）。Antigravity 在每个请求的 `_meta` 里带 `antigravity.google/conversation_id`：模型调 `draft_canvas_publish` / `draft_canvas_open` 时有，面板调服务端工具时宿主也会自动加上。两边同一对话的编号相同，换对话就不同。模型调用另带 `antigravity.google/root_conversation_id` 和 `antigravity.google/artifacts_dir`，面板调用没有，所以只用 `conversation_id`。
  - 服务端每个工具和 `resources/read` 都从这个字段定 scope，覆盖调用方传来的 `scope`，面板读不到别的对话。面板采用服务端返回的 scope，不再要求和自己请求的一致。没有这个字段时（CLI、测试）退回调用方的 `scope` 或 `default`。
  - 面板不显示对话选择框，只显示自己所在对话的稿子。
  - 2026-12-01 之前的稿子都在 `scopes/default/` 里，混着多个对话，分不出归属，面板不再显示它们。文件仍在磁盘上，需要时让模型在新对话里重新发布。
  - 排查用：`DRAFT_CANVAS_LOG_CONTEXT=1` 时，服务端和面板把请求的 `_meta`、宿主上下文写进 `${PLUGIN_DATA}/draft-canvas/context-log.jsonl`（含对话 ID 等内容，用完关掉并删除）。面板通过仅在该开关下注册的 `draft_canvas_log_context` 工具上报。
- 面板可见时约每 1.5 秒刷新，隐藏时约每 5 秒。手改保存等待约 400 ms，同一视图串行执行轮询、保存和发送记录。关掉面板时最后一次尚在防抖或传输中的编辑，取决于保存是否已完成。
- 面板一律用 `draft_canvas_state` 读状态和版本历史。不用 `resources/read`：真机上它可能不带对话编号，服务端会退回共用 scope，面板就会显示所有对话的稿子（2026-12-01 踩过）。版本正文按稿件从 history 取回，state 避免重复传输已发布正文。默认关闭 `draft_canvas_queue`。只有 C7 证实不能直接发时才启用降级开关 `DRAFT_CANVAS_ENABLE_QUEUE=1`。
- 沙箱以 `default-src 'none'` 为前提。Antigravity 负责挂载内联脚本和样式。面板使用系统字体和内联 SVG，不需要资源或连接域名，也不依赖浏览器存储、外部网络或 teardown 通知。 [Antigravity 宿主限制](https://antigravity.google/docs/mcp-apps/#antigravity-host-limits-and-notes)

## 验收记录

2026-12-01，Windows，本机 Antigravity App 2.36.0.0，Node.js 26.13.0，agy 1.5.15。

无 GUI 验收在本地执行，`verification/` 里的日志和快照属于本机运行产物，不随仓库发布。打包产物通过真实 stdio MCP 调用、服务器重启和模拟 MCP Apps 宿主的面板闭环。模拟宿主用确定性文本替换代替模型生成。C1–C12 的本机证据同在本机 `verification/` 目录。

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| C1 插件发现、信任和技能 | 部分 | agy 本机插件清单识别插件已启用、技能和 MCP 声明。桌面上的信任流程待测 |
| C2 手动侧栏入口 | 待测 | MCP `tools/list` 已验证 `aux_pane` 声明 |
| C3 自动打开 | 待测 | 自动打开仍报 `false` |
| C4 发布与翻版 | 部分 | 模拟宿主面板实测发布、翻页、对比与审阅，真实宿主延迟待测 |
| C5 关闭后恢复手改 | 部分 | 模拟面板读回手改，服务器重启状态一致，真实 App 关闭和重启待测 |
| C6 大体积 HTML | 部分 | jsdom 通过完整单文件挂载，超过 256 KiB 的桌面回拉路径待测 |
| C7 发回 owning conversation | 部分 | 模拟宿主收到一条 `ui/message`，可基于 changelog 发布新版。真实会话归属与模型唤醒待测 |
| C8 选中改写 | 部分 | 模拟宿主收到选区坐标和指令，返回全文的新版本。真实模型待测 |
| C9 §8.1 对话重载 | **未验证** | 缺少真实对话中的发送、模型回执与重载后逐字比对 |
| C10 切对话与 scope | 通过（字段） | 真机两个对话：模型和面板的请求都带 `antigravity.google/conversation_id`，同对话相同、换对话不同。已按它分开存稿；修复后的真机复验待做 |
| C11 并发和稳定 | 部分 | 快速编辑和轮询峰值为一个在途调用，最终内容完整。真实 App 两分钟连续编辑待测 |
| C12 CLI 加载 | 部分 | `agy plugin validate --strict` 与 `agy plugin list --json` 成功，CLI 实际会话中的纯文本工具调用待测 |

桌面验收受本机现有会话、后台运行约束和零费用测试条件限制。当前测试没有重启原有桌面会话。没有确认可在后台驱动隔离桌面、同时保证零费用的模型路径。C9 的下一条证据需要真实丢弃会话中记录原始围栏，确认模型收到，再关闭并重开该对话，从宿主消息逐字对照。插件的合成 `getHistory` 结果不能用作对话转录证据。
