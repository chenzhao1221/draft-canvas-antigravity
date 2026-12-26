> **【迁移公告 / MIGRATED】本仓库已归档，源码与后续维护已合并至主仓：https://github.com/chenzhao1221/draft-canvas/tree/main/packages/antigravity**

# Draft Canvas for Antigravity

Draft Canvas 是 Google Antigravity 桌面端的写稿侧栏。让 AI 发布全文，在侧栏直接手改或选中一段加改写要求，再把改动发回同一对话。AI 用同一个稿件 ID 发布全文时，面板会增加一版，可以翻页、对比和逐段审阅。

[下载插件包 (v0.1.20)](https://github.com/chenzhao1221/draft-canvas-antigravity/releases/tag/v0.1.20) · [安装步骤](#安装) · [Draft Canvas 项目主页](https://github.com/chenzhao1221/draft-canvas)

![Draft Canvas 面板改稿与框选批注](docs/screenshots/edit-and-comment.png)

<details>
<summary>查看更多截图：逐段审阅对比 &amp; 口播分镜卡片</summary>

![逐段审阅新旧版本差异](docs/screenshots/hunk-review.png)

![口播分镜卡片视图](docs/screenshots/shot-list.png)

</details>

口播分镜支持镜头卡片和 Markdown 源码两种视图。AI 用 `shot-list` 技能发布分镜，用户可以点单元格加批注，或切到源码编辑。面板可切换蓝白、纸质和夜间主题，也可开启声音反馈。

需要 **Antigravity App 2.34.0+** 和 Node.js 20+。本项目的面板面向 Antigravity App（MCP Apps 侧栏）。
**Gemini 网页端和 agy CLI 没有这个面板**；agy CLI 只能使用纯文本工具和技能。安装后需要在
**Customizations > Installed** 里信任并启用插件与 MCP 服务器，然后重新打开应用。

许可：Apache-2.0，见 [LICENSE](LICENSE)；第三方组件见 [NOTICE](NOTICE)。
能力表、实现差异和验收记录见 [Antigravity 宿主文档](docs/hosts/antigravity.md)。

## 它做什么

1. AI 调用 `draft_canvas_publish({ id, title, body })` 发布 Markdown 全文。分镜再加
   `type: "shot-list"`，面板按镜头卡片显示。
2. 面板出现在工具卡片或侧栏，你可以直接改；每一版都留在版本历史里，可以翻页、对比和逐段审阅。
3. 点「发给 AI」后，改动以 `draft-changelog`（SEARCH/REPLACE）发回面板所属对话；选中一段则发
   `draft-rewrite`，只带选中文字、位置和你的改写要求。
4. AI 用同一个稿件 ID 发布下一版，面板当场刷新。

## 安装

### 方式一：从源码（agent 可直接跑）

```bash
git clone https://github.com/chenzhao1221/draft-canvas-antigravity.git
cd draft-canvas-antigravity
npm install --registry=https://registry.npmmirror.com
npm run package:agy
npm run install:local -- --force
```

`install:local` 会把 `dist/plugin/draft-canvas/` 复制到
`~/.gemini/config/plugins/draft-canvas/`（Windows 为 `%USERPROFILE%\.gemini\config\plugins\draft-canvas\`）。
已安装过时用 `--force` 覆盖；脚本会先列出将被覆盖的文件。它不写死任何用户名或盘符。

装完在 Antigravity 的 **Customizations > Installed** 找到 **Draft Canvas**，按提示**信任并启用**插件和
MCP 服务器，然后**重新打开应用**。若服务器没有连接，在插件的 **MCP > More actions > Restart** 重启它，
并在终端用 `node --version` 确认本机 Node 为 20+。

### 方式二：下载插件 zip

1. 到 [Releases](https://github.com/chenzhao1221/draft-canvas-antigravity/releases) 下载
   `draft-canvas-antigravity-plugin.zip`。
2. 解压到插件目录，zip 根目录就是 `plugin.json`、`mcp_config.json`、`bin/`、`ui/`、`skills/`。

   macOS / Linux / Git Bash：

   ```bash
   mkdir -p "$HOME/.gemini/config/plugins/draft-canvas"
   unzip -o draft-canvas-antigravity-plugin.zip -d "$HOME/.gemini/config/plugins/draft-canvas"
   ```

   Windows PowerShell：

   ```powershell
   Expand-Archive -Path .\draft-canvas-antigravity-plugin.zip -DestinationPath "$env:USERPROFILE\.gemini\config\plugins\draft-canvas" -Force
   ```

3. 同样到 **Customizations > Installed** 信任并启用，然后重开应用。

技能 `draft-fence` 和 `shot-list` 都随插件包放在 `skills/` 下，安装后在技能页确认两条都在。

### 打开面板

首次发布后，技能会让 AI 调用 `draft_canvas_open`。若侧栏没出现，可从以下入口打开：

- 工具卡片上的 **Open in side pane**
- **Overview > Plugins**
- 侧栏的 **+** 菜单
- **More actions > Plugins**

### 更新与卸载

更新：重新执行上面的命令，或解压新 zip 覆盖。卸载：删除
`~/.gemini/config/plugins/draft-canvas/` 这个插件子目录。稿件数据在宿主另行分配的 `${PLUGIN_DATA}` 下。

## 使用和验证

稿件版本和手改写入 Antigravity 分配的 `${PLUGIN_DATA}`。面板约每 1.5 秒刷新，发送按钮会立即发消息。
面板自动打开取决于宿主，暂时没有流式预览、写入输入框或完整聊天历史能力。当前默认共享 `default` 稿库，
按稿件 ID 区分。

```bash
npm run typecheck
npm test
npm run package:agy
npm run verify:server
```

`verify:server` 用真实 stdio MCP 调用和模拟 MCP Apps 宿主跑面板闭环，不打开桌面端、不调用模型。

## 限制与未验证

- 面板只在 Antigravity App 里显示；Gemini 网页端和 agy CLI 没有 MCP Apps 面板。
- 需要人工在 **Customizations > Installed** 里信任并重启应用；命令和 zip 都不会替你点这一下。
- 发送保真度按 `context-only` 报告；完整宿主能力矩阵、实现差异与验收记录见 [Antigravity 宿主文档](docs/hosts/antigravity.md)。
- 按对话分稿依赖宿主提供 `antigravity.google/conversation_id`；CLI 和测试没有这个字段时退回 `default` 稿库。

## 仓库结构

```
packages/core                宿主无关逻辑：围栏、版本、changelog、框选、审阅、会话控制
packages/ui                  React + CodeMirror 面板，只通过适配器接口和宿主通信
packages/hosts/antigravity   Antigravity 宿主：MCP 服务器、面板、插件清单、技能、宿主存储
docs/                        适配器接口、围栏规范、分镜格式、Antigravity 宿主笔记
scripts/                     打包、安装、服务器校验
```

开发命令：`npm run typecheck`、`npm test`、`npm run package:agy`、`npm run verify:server`。
依赖从 `https://registry.npmmirror.com` 安装（见 `.npmrc`）。

## 与 Kiro Crew 版的关系

`packages/core` 和 `packages/ui` 与 Kiro Crew / WorkBuddy 版同源，Antigravity 侧只保留宿主适配、
MCP Apps 面板和插件打包。MCP Apps、插件安装和按 `conversation_id` 分稿是 Antigravity 专用，不搬到别的宿主。
