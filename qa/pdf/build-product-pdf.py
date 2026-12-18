"""Builds docs/BriefReady-Round3-Product.pdf from PRODUCT-SUMMARY.md and SUBMISSION.md.
Needs: python 'markdown' package, node + playwright (already a dev dependency).
Run from the repo root: python qa/pdf/build-product-pdf.py
"""
import pathlib, subprocess
import markdown

root = pathlib.Path(__file__).resolve().parents[2]
md = (root / "docs" / "SUBMISSION.md").read_text(encoding="utf-8")
summary = (root / "docs" / "PRODUCT-SUMMARY.md").read_text(encoding="utf-8")
import re
summary = re.sub(r"<(section|div)( [^>]*)?>", lambda m: f"<{m.group(1)}{m.group(2) or ''} markdown=\"1\">", summary)
ext = ["tables", "fenced_code", "sane_lists", "md_in_html"]
body = markdown.markdown(summary, extensions=ext) + '<section class="appendix">' + markdown.markdown(md, extensions=ext) + '</section>'
font = (root / "node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2").as_uri()
mono = (root / "node_modules/@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2").as_uri()
css = """@font-face{font-family:Geist;src:url(FONT) format('woff2');font-weight:100 900}
@font-face{font-family:GeistMono;src:url(MONO) format('woff2');font-weight:100 900}
:root{--b:#4F46E5;--soft:#EEF0FF;--ink:#16161d;--mute:#5b5b66;--line:#e4e4ea}
body{font:10px/1.5 Geist,Arial,sans-serif;color:var(--ink);margin:0}
a{color:var(--b);text-decoration:none}
h1,h2,h3{letter-spacing:-.01em;page-break-after:avoid}
h2{font-size:17px;margin:18px 0 8px;color:var(--ink)}h2:first-child{margin-top:0}h3{font-size:12.5px;margin:12px 0 4px}
code{font-family:GeistMono,monospace;font-size:.88em;background:#f3f3f7;padding:0 3px;border-radius:3px;overflow-wrap:anywhere}
pre{white-space:pre-wrap;background:#f6f6f9;padding:8px;border-radius:6px;font-size:8.5px}pre code{background:none}
table{border-collapse:collapse;width:100%;margin:8px 0;page-break-inside:auto}tr{page-break-inside:avoid}
td,th{border-bottom:1px solid var(--line);padding:4px 6px;vertical-align:top;overflow-wrap:anywhere;text-align:left}
th{background:var(--soft);color:#2d2a7a;font-weight:600}
.page{page-break-before:always;font-size:11px}
.page img{width:100%;border:1px solid var(--line);border-radius:8px}.page img.tall{max-height:150mm;object-fit:cover;object-position:top}
.page img.short{max-height:62mm}.cap{color:var(--mute);font-size:9.5px;margin:4px 0 0}
.cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px;align-items:start}.page img{max-height:92mm;object-fit:cover;object-position:top}
.cover{display:grid;grid-template-columns:1fr 1.25fr;gap:24px;align-items:center;height:178mm}
.cover h1{font-size:54px;margin:6px 0;color:var(--ink);letter-spacing:-.03em}.badge{display:inline-block;background:var(--soft);color:var(--b);border-radius:99px;padding:3px 10px;font-weight:600;font-size:10px;margin:0}
.tag{font-size:18px;line-height:1.35;margin:4px 0 14px}.tag b{color:var(--b)}.links{font-size:11px}
.hero{width:100%;border-radius:10px;border:1px solid var(--line);box-shadow:0 8px 28px rgba(40,40,90,.14)}
.stats{grid-column:1/3;display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
.stats div{background:var(--soft);border-radius:10px;padding:10px 12px}.stats b{display:block;font-size:24px;color:var(--b)}.stats span{font-size:9.5px;color:#33334a}.stats span b{display:inline;font-size:inherit;color:inherit}
.fine{grid-column:1/3;font-size:8.5px;color:var(--mute);margin:0}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:12px}
.card{border:1px solid var(--line);border-top:4px solid var(--b);border-radius:10px;padding:12px 14px;font-size:11px}.card h3{margin-top:0;color:var(--b)}
.card td{padding:3px 4px}.card td:last-child{text-align:right;white-space:nowrap}.try{background:#f6f6f9;border-radius:6px;padding:6px 8px;margin-bottom:0}
.appendix{page-break-before:always}.appendix h1{font-size:24px}.appendix h2{border-bottom:2px solid var(--soft);padding-bottom:3px;margin-top:22px}
.appendix td,.appendix th{font-size:8.5px}.appendix img{max-width:48%}""".replace("FONT", font).replace("MONO", mono)
html = f"<html><head><meta charset='utf-8'><title>BriefReady — Round 3 product summary and submission</title><base href='file:///{(root/'docs').as_posix()}/'><style>{css}</style></head><body>{body}</body></html>"
out_html = root / "docs" / ".product-pdf.html"
out_html.write_text(html, encoding="utf-8")
js = f"""const {{chromium}}=require('playwright');(async()=>{{const b=await chromium.launch(process.env.PDF_BROWSER_PATH?{{executablePath:process.env.PDF_BROWSER_PATH}}:{{}});const p=await b.newPage();
await p.goto('file:///{out_html.as_posix()}');await p.waitForTimeout(800);
await p.pdf({{path:'{(root/'docs'/'BriefReady-Round3-Product.pdf').as_posix()}',format:'A4',landscape:true,margin:{{top:'12mm',bottom:'12mm',left:'10mm',right:'10mm'}},printBackground:true,displayHeaderFooter:true,footerTemplate:'<div style="font-size:7.5px;width:100%;padding:0 10mm;display:flex;justify-content:space-between;color:#777"><span>BriefReady · Team Creed · TryHackingMe Round 3</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',headerTemplate:'<div></div>'}});await b.close()}})()"""
subprocess.run(["node", "-e", js], cwd=root, check=True)
out_html.unlink()
print("wrote docs/BriefReady-Round3-Product.pdf")
