# 安装和测试 Draft Canvas（Antigravity）

从 [Releases](https://github.com/chenzhao1221/draft-canvas-antigravity/releases) 下载插件 zip，或按
[README](../README.md#安装) 从源码安装。Draft Canvas 使用 Antigravity 里已有的模型，不需要单独登录或
模型 key。

## Antigravity App

需要 **Antigravity App 2.34.0+**、Node.js 20+。**Gemini 网页端和 agy CLI 没有这个面板**。

1. 解压 `draft-canvas-antigravity-plugin.zip`，把内容放到
   `$HOME/.gemini/config/plugins/draft-canvas/`（Windows：`%USERPROFILE%\.gemini\config\plugins\draft-canvas\`）。
   zip 根目录应能看到 `plugin.json`、`mcp_config.json`、`bin/`、`ui/`、`skills/`。
2. 打开 Antigravity，进入 **Customizations > Installed**，找到 **Draft Canvas**，按提示**信任并启用**插件和
   MCP 服务器，然后**重新打开应用**。这一步需要人工点击，脚本不会替你做。
3. 新开一个对话，让 AI 调用 `draft_canvas_open`，或在工具卡片点 **Open in side pane**。入口还有
   **Overview > Plugins**、侧栏 **+**、**More actions > Plugins**。
4. 让 AI 发布下面的示例稿。回复完成后面板显示 v1；改一行、选另一段加批注，点「发给 AI」，确认 AI 用同一
   个稿件 ID 发布了新版本。用「对比」查看两版差异。

若侧栏没有出现，在插件的 **MCP > More actions > Restart** 重启 MCP 服务器，并在终端确认
`node --version` 为 20 以上。

## 分镜示例

让 AI 把下面这段作为完整回复发出。Draft Canvas 会显示两张镜头卡。点第一张卡的「画面」字段加批注，
再点镜号给整镜留言；切到「源码」可以直接改 Markdown。

````text
```draft id="lantern-storyboard" type="shot-list" title="The Lantern Walk"
## S01 · 00:00-00:06
- 口播：One lantern can turn a street into somewhere worth walking.
- 隐喻：A light left on for a guest.
- 画面：A warm lantern lights up on an empty doorstep.

## S02 · 00:06-00:12
- 口播：By dusk, every door has one.
- 隐喻：A constellation at street level.
- 画面：A wide shot shows the whole street lighting up.
```
````

字段名「口播 / 隐喻 / 画面」分别对应旁白、隐喻和视觉画面。更多示例见 [分镜格式](SHOT_LIST.md)。

## 示例提示词

```text
Draft a short Halloween launch announcement for a fictional neighborhood lantern walk.
Reply in a Markdown block opened with ```draft id="lantern-walk" and closed with ```.
Give it a title and three short paragraphs. When I send draft-changelog or draft-rewrite
blocks, apply the requested edits, preserve the other text, and return the complete revised
draft in the same format with id "lantern-walk".
```

## 验收状态

无 GUI 验收覆盖打包产物、真实 stdio MCP 调用、服务器重启和模拟 MCP Apps 宿主的面板闭环；真实桌面端的
信任流程、对话归属和模型回执仍未全部验证。逐项状态和证据位置见
[Antigravity 宿主文档](hosts/antigravity.md#验收记录)。不要把「待测 / 部分 / 未验证」读成已通过。
