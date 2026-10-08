"""
re-cut the tiny japanese font after changing any japanese text on the page.

  pip install fonttools brotli
  curl -LO https://raw.githubusercontent.com/google/fonts/main/ofl/yomogi/Yomogi-Regular.ttf
  python3 scripts/subset-jp-font.py Yomogi-Regular.ttf

it scans index.html + src/ for non-ascii characters and keeps only those (plus basic latin),
so the font is a few kb instead of 4mb.
"""
import pathlib
import subprocess
import sys

root = pathlib.Path(__file__).resolve().parent.parent
src = sys.argv[1] if len(sys.argv) > 1 else "Yomogi-Regular.ttf"

chars = set()
for f in [root / "index.html", *root.joinpath("src").rglob("*.js")]:
    chars |= {c for c in f.read_text(encoding="utf-8") if ord(c) > 0x2000}
chars |= {chr(c) for c in range(0x20, 0x7F)}
text = "".join(sorted(chars))

out = root / "src" / "fonts" / "yomogi-subset.woff2"
subprocess.run(
    [
        sys.executable, "-m", "fontTools.subset", src,
        f"--text={text}",
        "--flavor=woff2",
        "--layout-features=*",
        f"--output-file={out}",
    ],
    check=True,
)
print(f"{len(text)} glyphs -> {out} ({out.stat().st_size} bytes)")
