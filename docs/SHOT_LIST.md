# Shot list drafts (`type="shot-list"`)

A shot list is a per-shot plan for a voice-over video: what is said, the metaphor, and what is on screen. It is an ordinary `draft` fence with `type="shot-list"`. The panel shows it as one card per shot and can switch back to the source text. Everything else (versions, changelogs, rewrites) works on the source text exactly as for any draft.

It is **not** the storyboard table of silent, subtitle-only films (vibe-knowledge-film). Those keep their own table format and no `type`.

## Body format

In Antigravity, call `draft_canvas_publish({ id, title, type: "shot-list", body })` and pass only the body of the fence shown below. Pass the same `id` and `type` on each shot-list revision. Each published version stores its own display type.

````text
```draft id="love-shots" type="shot-list" title="爱要充盈 · 分镜"
## S01 · 00:00-00:22
- 口播：网上经常争论......
- 隐喻：同源时间表
- 画面：开篇 1.5s 暖纸中央落下......
  续写一行时缩进两格。

## S02 · 00:22-00:40
- 口播：......
- 隐喻：......
- 画面：......
```
````

| Part | Rule |
|---|---|
| Shot heading | `## <code> · <start>-<end>`. `code` may contain spaces (`镜 1`) but no `·`, `•` or `|`. The separator may be `·`, `•` or `|`; the time part is optional. |
| Time | `m:ss`, `mm:ss` or plain seconds, optional decimals, optional `s` or `秒` after each number. The dash may be `-`, `–`, `—` or `~`. |
| Field | `- <name>：<value>` at the start of the line; the `- ` bullet is optional (from 0.1.17). `：` or `:`. Names are up to 8 characters. Expected names: `口播`, `隐喻`, `画面`. Other names are shown as they are. |
| Continuation | A non-blank, non-field line right after a field (indented or not) belongs to that field. A blank line ends the field. |
| Missing | An expected field that is absent or empty is shown as "missing" on its card. |
| Other lines | Non-blank lines before the first heading are shown in an intro card; other unrecognised lines inside a shot are shown greyed in that card. No text is hidden. |

Parser: `packages/core/src/shotlist/parse.ts` (`parseShotList`). It never fails.

## Selection mapping

Every visible character of a card is a segment of the source text with its 1-based line and code-point offset (`ShotSegment`). Cards show segments verbatim: inline Markdown such as `**bold**` is not rendered, so screen text and source text match one to one. A DOM selection maps back by adding the segment's offset to the code-point position inside it (`domRangeToSelection` in `packages/ui/src/ShotListView.tsx`). A boundary outside any segment (a gap between cards, a "missing" placeholder) snaps to the next segment for the start and the previous one for the end. The resulting `SelectionRange` goes through the normal comment flow unchanged.

Cells are not in source order (the shot number sits in a side rail, `画面` comes last), so a selection is widened to every segment it touches: the source range runs from the earliest to the latest of them (from 0.1.19).

## Layout (from 0.1.19)

Each shot is a row: the shot number in a rail on the left, a card on the right. The card holds the time, a `口播` row, a `隐喻` row, rows for any other fields and stray lines, and one large `画面` cell at the bottom. Absent or empty expected fields show "missing" in their cell. The cell order is fixed, whatever the order in the source.

Cards are read-only. To edit text, switch to the source view.

## Comments on cards (from 0.1.19)

| Action | What is selected |
|---|---|
| Click a field cell (no drag) | The field's whole value; its name when the value is empty |
| Click the shot number | The whole shot, from the shot number to the end of its last field |
| Click a cell for an absent field | The whole shot (the absent field has no source text of its own) |
| Drag across text | Exactly that text, as before |
| Click outside the cells, or Esc | Nothing; the comment box closes |

A click sets a real DOM selection over the target (`cellTarget`, then `Range.selectNodeContents`), so it goes through the same mapping as a drag. Cells carry `data-cell="field"` or `data-cell="shot"`; field values carry `data-cell-value`.

The comment box (`FloatingCommentPopover`, 0.1.18) floats above or below the selection, never in the panel's flow.
