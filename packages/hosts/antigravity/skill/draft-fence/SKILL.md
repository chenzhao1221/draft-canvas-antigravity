---
name: draft-fence
description: 用 Draft Canvas 写稿和改稿。用户要写或改文章、方案、PRD、邮件、脚本、README 等长文本，或提到 Draft Canvas、draft-changelog、draft-rewrite 时使用。
---

# Draft Canvas

写完或改完长文本后，调用 `draft_canvas_publish({ id, title, body })`。`body` 是 Markdown 全文，不带外层围栏。用短标识作为 `id`（例如 `trip-note`），同一份稿每一版沿用同一个标识。

口播分镜用 `shot-list` 技能。发布及修订时都传入 `type: "shot-list"`，`body` 是镜头标题和字段组成的完整源码。

首次发布后调用一次 `draft_canvas_open({ id })`。告诉用户可以在该工具卡片点 **Open in side pane**，或从 **Overview > Plugins**、侧栏 **+** 菜单、**More actions > Plugins** 选择 **Draft Canvas**。聊天里简述写了什么或改了什么即可。

## 用户在面板里手改了稿子

```draft-changelog id="trip-note" from="1" to="2"
*** Begin Patch
<<<<<<< SEARCH
天气不错。
=======
天气很好。
>>>>>>> REPLACE
*** End Patch
```

将 SEARCH/REPLACE 应用到 `from` 指定的那版。对同一份稿有多条 changelog 时，以最后一条为准。在用户改过的正文上继续工作，有新稿时发布全文。

## 用户选中了一段让你改写

```draft-rewrite id="trip-note" rev="2" start_line="1" end_line="1" start_offset="0" end_offset="4"
天气很好
```

把这一处写得更具体一点。

按指令只改选中的文本，保留其余正文，并发布包含改写结果的全文。行号从 1 开始，偏移从 0 开始，按 Unicode 码位计数，结束偏移不含自身。一条消息有两种围栏时，先应用 changelog。若 rewrite 的 `rev` 等于同稿 changelog 的 `to`，选区坐标以应用改动后的正文为准。

## 发布工具不可用时

用 `draft` 围栏返回全文。这个格式可以作为纯文本使用。

```draft id="trip-note" title="游记" lang="markdown"
天气不错。
```
