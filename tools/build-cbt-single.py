# 북두칠성 CBT를 파일 하나(cbt-ursa-major.html)로 묶는다.
# css/style.css의 필요한 부분 + js/cbt-data.js(ursa-major만) + js/cbt.js를 HTML 안에 넣는다.
# 문제(js/cbt-data.js)나 시험 화면(js/cbt.js)을 고친 뒤 다시 실행하면 된다:  python tools/build-cbt-single.py
import json, re, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
css = (root / "css/style.css").read_text(encoding="utf-8")
js = (root / "js/cbt.js").read_text(encoding="utf-8")
data_src = (root / "js/cbt-data.js").read_text(encoding="utf-8")

def block(start, end=None):
    i = css.index(start)
    j = css.index(end, i) if end else len(css)
    return css[i:j]

base = css[css.index(":root {"):css.index("#sky {")]
btn = block(".btn {", ".btn.ghost:hover") + ".btn.ghost:hover { border-color: var(--star); }\n"
cbt = block("/* ---------- CBT 모의고사 사이드바", "@media (min-width: 900px) { body.cbt-on")
page = block("/* ---------- 시험 페이지 (exam.html)")
extra = block("/* ---------- 모바일 최적화", "/* ---------- 첫 페이지 대표 별자리 모양") + """
.exam-wrap { padding-top: 40px; }
.exam-hero em { font-style: normal; color: var(--star); }
"""

# ursa-major 시험만 꺼낸다 (JS 객체를 JSON처럼 읽을 수 없으므로 브라우저에서 고르도록 그대로 넣고 하나만 남긴다)
data = data_src + '\nwindow.CBT_DATA = { "ursa-major": window.CBT_DATA["ursa-major"] };\n'

html = f"""<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <title>북두칠성 CBT 모의고사 | 별자리 스페이스</title>
  <meta name="description" content="북두칠성 CBT 모의고사 10문항. 제한 시간 안에 풀고 점수와 해설을 확인하세요.">
  <meta name="theme-color" content="#2d2424">
  <!-- 이 파일 하나로 동작한다(외부 CSS·JS 없음). 원본: css/style.css, js/cbt-data.js, js/cbt.js / 다시 만들기: python tools/build-cbt-single.py -->
  <style>
{base}{btn}{cbt}{page}{extra}  </style>
</head>
<body>
  <main class="exam-wrap">
    <section class="exam-hero">
      <p class="tag">CBT EXAM · 별자리 스페이스</p>
      <h1>북두칠성 <em>모의고사</em></h1>
      <p class="sub">보기를 눌러 답을 고르세요<span class="kbd-hint">(숫자 키 1~4, ←/→ 키로 문제 이동)</span>. 시간이 다 되면 자동으로 제출돼요.</p>
    </section>
    <section class="cbt-page" id="cbt-page" aria-labelledby="cbt-title"></section>
  </main>
  <script>
{data}
{js}
  </script>
</body>
</html>
"""
out = root / "cbt-ursa-major.html"
out.write_text(html, encoding="utf-8", newline="\n")
print("wrote", out.name, len(html.encode("utf-8")), "bytes")
