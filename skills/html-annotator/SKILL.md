---
name: html-annotator
description: Add a lightweight, offline, client-side highlight-and-comment layer to any HTML document. Use this skill whenever the user asks to annotate, comment on, review, mark up, or leave feedback on an HTML report/page/article, or wants a shareable review version of an HTML file — including Chinese phrases like 划词批注、网页批注、HTML 批注、给报告加批注、做一个评审版、高亮批注, and English phrases like highlight comments, review layer, inline comments, or "make this HTML annotatable". The result is a new HTML file with a floating toolbar, a comment sidebar, localStorage persistence, and JSON/Markdown export — no server, build step, or external dependency. Do not use for Word/PDF documents (use the docx/pdf skills).
---

# HTML Annotator

Add a self-contained annotation layer to a static HTML document: readers select text, leave a comment, and the comment is highlighted and stored locally in the browser. The annotated file stays a single portable HTML file — no backend, no database, no network calls.

Use this when someone wants to review or collect feedback on an HTML report, article, generated document, or documentation page. The layer is designed for Chinese and English documents and is UI-labelled in Chinese; the exported JSON is language-neutral.

## Quick start

All paths below are relative to this skill's directory; use the absolute path if your working directory differs.

```bash
python3 scripts/inject_annotation.py report.html
# -> report.annotated.html
open report.annotated.html   # macOS; use xdg-open/start on Linux/Windows
```

Then select a sentence in the browser; a small “＋ 添加批注” button appears. Save the comment, reload, and confirm it is still there.

## Workflow

1. **Confirm the input and the output name.** By default write a new file (`<name>.annotated.html`) and leave the original untouched. Only use `--in-place` when the user explicitly asks to overwrite; the script writes `<name>.bak` first.
2. **Check for an existing layer.** If the script reports `id="qa-*"` markers, do not inject twice. Work from the original HTML and regenerate the annotated copy.
3. **Inject.**
   ```bash
   python3 scripts/inject_annotation.py input.html -o review.html
   ```
   Optional flags:
   - `--accent "#0b5cad"` — change the toolbar/highlight accent.
   - `--title "Q3 安全评估报告"` — override the display/export title when `<title>` is unhelpful.
   - `--force` — overwrite an existing output file.
4. **Open and verify** using the checklist at the bottom. Prefer Chrome/Edge for the full experience.
5. **Tell the user how it works:** annotations live in this browser's `localStorage`, keyed by the file path. To share comments across machines, use “导出 JSON” and “导入 JSON”. “导出 Markdown” produces a review-ready summary.

## What gets injected

- `<style id="qa-style">` before `</head>` — toolbar, sidebar, modal, toast, and `::highlight()` styles.
- `<div id="qa-root">` + `<script id="qa-script">` before `</body>` — the UI markup and the annotation engine.

The engine supports:

- text selection → “添加批注” popover → comment modal;
- a sidebar with locate / edit / delete;
- clicking anywhere on the page outside the toolbar/sidebar closes the sidebar;
- persistent highlights via the CSS Custom Highlight API;
- per-document `localStorage` persistence;
- JSON export/import (for sharing) and Markdown export (for review);
- robust re-anchoring using start/end offsets plus quote + prefix/suffix fallback.

## Exclusions

The annotator ignores its own UI and the following by default:

- `#TOC` and `.toc` (table of contents)
- `[data-qa-ignore]`
- `script`, `style`, `noscript`

To exclude a header, nav, metadata block, or code sample from annotation, add `data-qa-ignore` to that element. If the document has a different TOC convention, add the class/id to the `UI_SELECTOR` / `inToc` selectors in `assets/annotation.js` before injecting.

## Browser support

Highlights use `CSS.highlights` / `Highlight`:

- Chrome / Edge 105+
- Safari 17.2+
- Firefox 140+

On older browsers the sidebar and export still work, but text highlights are skipped and a toast warns the user. Recommend Chrome/Edge when the review matters.

## Customization

- **Accent colour:** `--accent` (the injector derives the darker hover tone).
- **Title:** `--title`; otherwise `document.title` is used for exports.
- **Storage key:** `html-annotations-v1::` + `location.pathname`. Renaming or moving the HTML file starts a new annotation set; export JSON before moving if the comments matter.
- **Theme / sizing:** edit the CSS variables at the top of `assets/annotation.css` (`--qa-accent`, `--qa-border`, `--qa-muted`, `--qa-ink`).
- **Language:** the UI labels are Chinese; comments and exports are language-neutral. Edit `assets/annotation.html` if you need English labels.
- **CSP:** the layer uses inline `<style>` and `<script>`. If the page has a strict Content-Security-Policy, add a nonce/hash or serve a relaxed policy; see `references/customization.md`.

## Verification checklist

- [ ] Toolbar appears at the top-right; sidebar opens and closes.
- [ ] Selecting body text shows the “＋ 添加批注” popover.
- [ ] Saving a comment adds a highlight and a sidebar item.
- [ ] Reloading the page restores highlights and comments.
- [ ] Locate / edit / delete work from the sidebar.
- [ ] JSON export downloads; re-import restores the same comments.
- [ ] Markdown export contains the quote, comment, and timestamp.
- [ ] Print preview hides the toolbar/sidebar.
- [ ] No console errors; TOC/UI text cannot be annotated.

## Troubleshooting

- **Toolbar missing:** confirm the output contains `id="qa-style"`, `id="qa-root"`, and `id="qa-script"`; check the browser console for CSP or syntax errors.
- **Annotations do not persist:** `localStorage` may be blocked for `file://` or private windows. Serve the folder over HTTP (`python3 -m http.server`) and use `http://localhost:...`.
- **Highlights missing but sidebar works:** the browser lacks the CSS Custom Highlight API; use Chrome/Edge 105+.
- **Sidebar shifts the page:** `body.qa-sidebar-open { padding-right: ... }` in `assets/annotation.css`; adjust or remove for fixed-width layouts.
- **Wrong text highlighted after editing the document:** offsets are stale but the quote + prefix/suffix fallback usually recovers; otherwise delete and re-add that annotation.

## Files

| Path | Purpose |
|---|---|
| `assets/annotation.css` | Toolbar, sidebar, modal, toast, highlight styles |
| `assets/annotation.html` | UI markup (`#qa-root`) |
| `assets/annotation.js` | Selection, anchoring, storage, export/import engine |
| `scripts/inject_annotation.py` | Non-destructive injector |
| `references/customization.md` | Selectors, CSP, theming, storage details |
