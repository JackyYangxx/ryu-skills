#!/usr/bin/env python3
"""Inject the offline highlight-and-comment layer into an HTML document.

Default behaviour is non-destructive: the annotated copy is written next to the
input as ``<name>.annotated.html``. Use ``--in-place`` only when explicitly
asked; it keeps a ``.bak`` copy first.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

ASSETS = Path(__file__).resolve().parent.parent / "assets"
DEFAULT_ACCENT = "#0b5cad"


def read_asset(name: str) -> str:
    path = ASSETS / name
    if not path.exists():
        raise SystemExit(f"Missing asset: {path}")
    return path.read_text(encoding="utf-8")


def darken(hex_color: str, factor: float = 0.8) -> str:
    value = hex_color.lstrip("#")
    if len(value) != 6:
        raise SystemExit("--accent must be a 6-digit hex colour, e.g. #0b5cad")
    r, g, b = (int(value[i : i + 2], 16) for i in (0, 2, 4))
    return "#%02x%02x%02x" % (
        max(0, min(255, int(r * factor))),
        max(0, min(255, int(g * factor))),
        max(0, min(255, int(b * factor))),
    )


def apply_accent(css: str, accent: str) -> str:
    css = re.sub(
        r"--qa-accent:\s*#[0-9a-fA-F]{6};",
        f"--qa-accent: {accent};",
        css,
        count=1,
    )
    css = re.sub(
        r"--qa-accent-dark:\s*#[0-9a-fA-F]{6};",
        f"--qa-accent-dark: {darken(accent)};",
        css,
        count=1,
    )
    return css


def inject_before(doc: str, pattern: str, block: str, fallback_pattern: str | None = None) -> str:
    matches = list(re.finditer(pattern, doc, flags=re.IGNORECASE))
    if matches:
        at = matches[-1].start()
        return doc[:at] + block + "\n" + doc[at:]
    if fallback_pattern:
        matches = list(re.finditer(fallback_pattern, doc, flags=re.IGNORECASE))
        if matches:
            at = matches[-1].start()
            return doc[:at] + block + "\n" + doc[at:]
    return block + "\n" + doc


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Add a client-side highlight-and-comment layer to an HTML file."
    )
    parser.add_argument("input", type=Path, help="HTML file to annotate")
    parser.add_argument(
        "-o",
        "--output",
        type=Path,
        help="Output path (default: <input>.annotated.html)",
    )
    parser.add_argument(
        "--in-place",
        action="store_true",
        help="Overwrite the input after writing <input>.bak (only when explicitly requested)",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Overwrite an existing output file",
    )
    parser.add_argument(
        "--accent",
        default=DEFAULT_ACCENT,
        help="Accent colour (default: #0b5cad)",
    )
    parser.add_argument(
        "--title",
        help="Display/export title override (default: the document's <title>)",
    )
    args = parser.parse_args()

    src: Path = args.input
    if not src.exists():
        raise SystemExit(f"Input not found: {src}")

    doc = src.read_text(encoding="utf-8-sig")
    if not doc.strip():
        raise SystemExit(f"Input is empty: {src}")

    if re.search(r'id=["\']qa-(style|script|root|toolbar)["\']', doc, flags=re.IGNORECASE):
        raise SystemExit(
            "This document already contains the annotation layer. "
            "Edit the original and re-inject, or remove the qa-* blocks first."
        )

    if args.in_place:
        out = src
        backup = src.with_name(src.name + ".bak")
        backup.write_text(doc, encoding="utf-8")
    else:
        out = args.output or src.with_name(src.stem + ".annotated.html")
        if out.exists() and not args.force:
            raise SystemExit(f"Output exists: {out} (use --force to overwrite)")

    css = apply_accent(read_asset("annotation.css"), args.accent)
    markup = read_asset("annotation.html")
    js = read_asset("annotation.js")

    style_block = f'<style id="qa-style">\n{css}\n</style>'
    title_block = ""
    if args.title:
        title_block = (
            "<script>window.__QA_DOC_TITLE__ = "
            + json.dumps(args.title, ensure_ascii=False)
            + ";</script>\n"
        )
    ui_block = (
        "<!-- qa-annotation:ui:start -->\n"
        + markup
        + "\n<!-- qa-annotation:ui:end -->"
    )
    script_block = f'{title_block}<script id="qa-script">\n{js}\n</script>'

    doc = inject_before(doc, r"</head\s*>", style_block, r"<body\b")
    doc = inject_before(doc, r"</body\s*>", ui_block + "\n" + script_block)

    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(doc, encoding="utf-8")

    print("Injected annotation layer.")
    print(f"  input : {src}")
    print(f"  output: {out}")
    if args.in_place:
        print(f"  backup: {backup}")
    print("Open the output in Chrome/Edge 105+ (or a modern Safari/Firefox) and select text to annotate.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
