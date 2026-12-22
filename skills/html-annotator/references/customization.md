# Customization and integration notes

## How anchoring works

Each annotation stores:

```json
{
  "id": "ann_...",
  "quote": "selected text",
  "prefix": "40 chars before",
  "suffix": "40 chars after",
  "start": 1234,
  "end": 1256,
  "comment": "reviewer comment",
  "createdAt": "ISO timestamp",
  "updatedAt": "ISO timestamp"
}
```

`start`/`end` are character offsets into the concatenated text nodes of the annotatable body (UI, TOC, and `data-qa-ignore` subtrees excluded). On render, the engine first tries the offsets; if the range no longer matches the quote (document edited), it searches for the quote and disambiguates with the stored prefix/suffix. If it still cannot locate the text, the sidebar marks the annotation as “原文位置已变化” and keeps the comment available for manual re-anchoring.

Offsets intentionally use `Range.cloneContents().textContent.length` rather than `Range.toString()`, because block boundaries can insert extra newlines in `toString()` and shift all downstream offsets.

## Storage

- Key: `html-annotations-v1::` + `location.pathname`
- Value: JSON array of plain annotation objects.
- Scope: per browser profile and per file path/origin. `file://` behaviour varies by browser; for reliable persistence serve over HTTP.
- Clearing site data or using a private window removes annotations. Export JSON if they matter.

## Sharing comments

- **JSON** is the round-trip format: export on one machine, import on another. Import replaces the current set after confirmation.
- **Markdown** is for review/hand-off; it contains the quote, comment, and timestamp but is not re-importable.

Both exports are generated client-side. No document text or comments leave the browser unless the user downloads and sends the file.

## Excluding regions

Default exclusions:

```js
#TOC, .toc, [data-qa-ignore], script, style, noscript
```

Use `data-qa-ignore` on any element that should not be selectable/annotatable:

```html
<nav data-qa-ignore>...</nav>
<pre data-qa-ignore>...</pre>
<footer data-qa-ignore>...</footer>
```

To add a project-wide convention, edit `UI_SELECTOR` and `inToc()` in `assets/annotation.js` before injecting.

## Theming

Edit the variables at the top of `assets/annotation.css`:

```css
:root {
  --qa-accent: #0b5cad;
  --qa-accent-dark: #094a8c;
  --qa-border: #d0d7de;
  --qa-muted: #57606a;
  --qa-ink: #1f2328;
}
```

The injector's `--accent` flag rewrites the first two variables. The sidebar title colour (`#0b3d6e`) and some focus rings are hard-coded; change them in the CSS if the accent is far from blue.

## CSP / nonces

The layer is inline. If the page sends a Content-Security-Policy without `'unsafe-inline'`:

- add a nonce to the injected `<style>` and `<script>` and to the CSP, or
- add hashes of the injected blocks to the CSP, or
- serve the review copy with a relaxed policy (it is a local review artifact, not the production page).

The injector does not add nonces automatically because the correct nonce is deployment-specific.

## Layout impact

Opening the sidebar adds `body.qa-sidebar-open` and sets `padding-right: 388px` (desktop). This is fine for typical report layouts but can squeeze fixed-width or full-bleed pages. Adjust or remove these rules:

```css
body.qa-sidebar-open { padding-right: 388px; }
body.qa-sidebar-open #qa-toolbar { right: 376px; }
```

Print styles hide the toolbar/sidebar/popover/modal/toast, so printed copies stay clean.

## Regenerating after document changes

If the source HTML changes:

1. Keep the old annotated copy (and export its JSON if needed).
2. Re-run the injector against the updated source.
3. Import the old JSON into the new copy; the quote/prefix/suffix fallback will re-anchor comments where the text is unchanged.

Do not inject twice into the same file; the injector refuses when it detects `qa-*` markers.
