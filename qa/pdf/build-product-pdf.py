"""Builds docs/BriefReady-Round3-Product.pdf from docs/SUBMISSION.md.
Needs: python 'markdown' package, node + playwright (already a dev dependency).
Run from the repo root: python qa/pdf/build-product-pdf.py
"""
import pathlib, subprocess, datetime
import markdown

root = pathlib.Path(__file__).resolve().parents[2]
md = (root / "docs" / "SUBMISSION.md").read_text(encoding="utf-8")
head = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=root, capture_output=True, text=True).stdout.strip()
summary = (root / "docs" / "PRODUCT-SUMMARY.md").read_text(encoding="utf-8")
body = markdown.markdown(summary, extensions=["tables", "fenced_code", "sane_lists"]) + '<div style="page-break-before:always"></div>' + markdown.markdown(md, extensions=["tables", "fenced_code", "sane_lists"])
cover = f"""<section class="cover"><h1>BriefReady</h1>
<p class="tag">AI proposes, code verifies. Vague client requests become quote-grounded briefs.</p>
<p><b>TryHackingMe Round 3, Team Creed</b></p>
<p>Live: https://briefready-flame.vercel.app<br>Source: https://github.com/Ratnesh-101/briefready (MIT)</p>
<p>This PDF is generated from <code>docs/PRODUCT-SUMMARY.md</code> (2 pages) followed by the full <code>docs/SUBMISSION.md</code> on {datetime.date.today().isoformat()} (it is committed together with, or just after, the docs it was built from; check <code>git log</code> for the exact commit).
Screenshots are Playwright emulation, not a real device. All evaluation data is AI-drafted and not human-reviewed.</p></section>"""
css = """body{font:10.5px/1.45 -apple-system,Segoe UI,Arial,sans-serif;color:#111;margin:0}
h1{font-size:22px}h2{font-size:16px;border-bottom:1px solid #999;margin-top:22px;page-break-after:avoid}h3{font-size:13px;page-break-after:avoid}
table{border-collapse:collapse;width:100%;table-layout:fixed;margin:8px 0}td,th{border:1px solid #bbb;padding:3px 5px;vertical-align:top;overflow-wrap:anywhere;font-size:9px}
th{background:#eee}code{font-size:9px;background:#f3f3f3;overflow-wrap:anywhere}pre{white-space:pre-wrap;background:#f6f6f6;padding:6px}
img{max-width:48%;border:1px solid #ccc}.cover{height:90vh;display:flex;flex-direction:column;justify-content:center;page-break-after:always}
.cover h1{font-size:40px}.tag{font-size:16px}"""
html = f"<html><head><meta charset='utf-8'><base href='file:///{(root/'docs').as_posix()}/'><style>{css}</style></head><body>{cover}{body}</body></html>"
out_html = root / "docs" / ".product-pdf.html"
out_html.write_text(html, encoding="utf-8")
js = f"""const {{chromium}}=require('playwright');(async()=>{{const b=await chromium.launch();const p=await b.newPage();
await p.goto('file:///{out_html.as_posix()}');await p.waitForTimeout(800);
await p.pdf({{path:'{(root/'docs'/'BriefReady-Round3-Product.pdf').as_posix()}',format:'A4',landscape:true,margin:{{top:'12mm',bottom:'12mm',left:'10mm',right:'10mm'}},printBackground:true,displayHeaderFooter:true,footerTemplate:'<div style="font-size:8px;width:100%;text-align:center"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',headerTemplate:'<div></div>'}});await b.close()}})()"""
subprocess.run(["node", "-e", js], cwd=root, check=True)
out_html.unlink()
print("wrote docs/BriefReady-Round3-Product.pdf")
