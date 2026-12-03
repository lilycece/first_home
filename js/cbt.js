// CBT 모의고사: 별자리 이름(data-star)을 누르면 오른쪽 사이드바에 시험 창이 열린다.
// 문제는 js/cbt-data.js(window.CBT_DATA). 문제가 없는 별자리는 기존 가운데 팝업을 연다(main.js).
// 화면 글자는 모두 textContent로 넣는다(innerHTML 쓰지 않음).
(() => {
  const DATA = window.CBT_DATA || {};
  // 사이드바(seasons.html #cbt-panel) 또는 시험 페이지(exam.html #cbt-page)에 그린다.
  const panel = document.getElementById("cbt-panel") || document.getElementById("cbt-page");
  if (!panel) return;
  const PAGE = panel.id === "cbt-page";

  const MARK = ["①", "②", "③", "④"];
  const sfx = () => (typeof SFX !== "undefined" ? SFX : null);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const btn = (cls, text, onClick) => {
    const b = el("button", cls, text);
    b.type = "button";
    b.addEventListener("click", onClick);
    return b;
  };

  // 시험 상태
  let id = null, exam = null, cur = 0, picks = [], left = 0, timer = null, done = false, confirming = false;
  let lastFocus = null;

  const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  const answeredCount = () => picks.filter((p) => p != null).length;
  const score = () => {
    const right = exam.questions.filter((q, i) => picks[i] === q.answer).length;
    return { right, total: exam.questions.length, point: Math.round((right / exam.questions.length) * 100) };
  };

  const stopTimer = () => { clearInterval(timer); timer = null; };
  const startTimer = () => {
    stopTimer();
    timer = setInterval(() => {
      left -= 1;
      const t = panel.querySelector(".cbt-timer");
      if (t) { t.textContent = fmt(Math.max(left, 0)); t.classList.toggle("warn", left <= 60); }
      if (left <= 0) submit();
    }, 1000);
  };

  function start(examId) {
    id = examId; exam = DATA[examId];
    cur = 0; picks = new Array(exam.questions.length).fill(null);
    left = exam.minutes * 60; done = false; confirming = false;
    render(); startTimer();
  }

  function submit() {
    stopTimer(); done = true; confirming = false; cur = 0;
    const s = score();
    render();
    if (sfx()) s.point >= exam.pass ? sfx().sparkle(7, 0.08) : sfx().click();
  }

  function pick(n) {
    if (done) return;
    picks[cur] = n;
    sfx()?.click();
    render();
  }

  function go(i) {
    cur = Math.min(Math.max(i, 0), exam.questions.length - 1);
    confirming = false;
    render();
  }

  // ---------- 그리기 ----------
  function render() {
    const total = exam.questions.length;
    const q = exam.questions[cur];

    // 머리: 과목, 남은 시간, 닫기
    const head = el("header", "cbt-head");
    const titleBox = el("div");
    titleBox.append(el("p", "cbt-kicker", `CBT 모의고사 · ${exam.subject}`), el("h2", "cbt-title", exam.title));
    titleBox.querySelector("h2").id = "cbt-title";
    const timerBox = el("div", "cbt-timer" + (done ? " end" : left <= 60 ? " warn" : ""), done ? "종료" : fmt(left));
    timerBox.setAttribute("aria-label", "남은 시간");
    head.append(titleBox, timerBox);
    if (!PAGE) {
      head.append(btn("cbt-close", "×", close));
      head.lastChild.setAttribute("aria-label", "시험 창 닫기");
    }

    // 정보 줄
    const info = el("div", "cbt-info");
    info.append(
      el("span", null, `문항 ${total} · 제한 ${exam.minutes}분 · 합격 ${exam.pass}점`),
      el("span", "cbt-progress", done ? `정답 ${score().right} / ${total}` : `푼 문항 ${answeredCount()} / ${total}`)
    );

    // 문항 번호판
    const nav = el("div", "cbt-nav");
    nav.setAttribute("aria-label", "문항 번호");
    exam.questions.forEach((qq, i) => {
      let cls = "cbt-num";
      if (i === cur) cls += " cur";
      if (done) cls += picks[i] === qq.answer ? " ok" : " no";
      else if (picks[i] != null) cls += " done";
      const b = btn(cls, String(i + 1), () => go(i));
      b.setAttribute("aria-label", `${i + 1}번 문제`);
      if (i === cur) b.setAttribute("aria-current", "true");
      nav.appendChild(b);
    });

    // 결과(제출 후)
    const parts = [head, info];
    if (done) {
      const s = score();
      const pass = s.point >= exam.pass;
      const res = el("div", "cbt-result " + (pass ? "pass" : "fail"));
      res.append(el("p", "cbt-score", `${s.point}점`), el("p", "cbt-verdict", pass ? "합격이에요!" : `불합격 · 합격 기준 ${exam.pass}점`),
        el("p", "cbt-hint", "번호판에서 초록은 정답, 빨강은 오답이에요. 번호를 눌러 해설을 보세요."));
      parts.push(res);
    }
    parts.push(nav);

    // 문제
    const body = el("div", "cbt-body");
    body.append(el("p", "cbt-qno", `문제 ${cur + 1}`), el("p", "cbt-q", q.q));
    const list = el("div", "cbt-choices");
    list.setAttribute("role", "radiogroup");
    list.setAttribute("aria-label", `${cur + 1}번 보기`);
    q.choices.forEach((c, k) => {
      const n = k + 1;
      let cls = "cbt-choice";
      if (picks[cur] === n) cls += " picked";
      if (done && n === q.answer) cls += " right";
      if (done && picks[cur] === n && n !== q.answer) cls += " wrong";
      const b = btn(cls, null, () => pick(n));
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", String(picks[cur] === n));
      b.disabled = done;
      b.append(el("span", "cbt-mark", MARK[k]), el("span", null, c));
      list.appendChild(b);
    });
    body.appendChild(list);
    if (done) {
      const ex = el("div", "cbt-explain");
      const mine = picks[cur] ? `${MARK[picks[cur] - 1]} ${q.choices[picks[cur] - 1]}` : "고르지 않음";
      ex.append(el("p", null, `내가 고른 답: ${mine}`), el("p", null, `정답: ${MARK[q.answer - 1]} ${q.choices[q.answer - 1]}`), el("p", "why", q.explain));
      body.appendChild(ex);
    }
    parts.push(body);

    // 아래 버튼
    const foot = el("footer", "cbt-foot");
    if (confirming) {
      const un = total - answeredCount();
      foot.append(el("p", "cbt-confirm", un ? `안 푼 문제가 ${un}개 있어요. 제출할까요?` : "답안을 제출할까요?"),
        btn("btn ghost", "계속 풀기", () => { confirming = false; render(); }),
        btn("btn", "제출", submit));
    } else {
      const prev = btn("btn ghost", "◀ 이전", () => go(cur - 1));
      prev.disabled = cur === 0;
      const next = btn("btn ghost", "다음 ▶", () => go(cur + 1));
      next.disabled = cur === total - 1;
      foot.append(prev, next);
      if (done) {
        foot.append(btn("btn", "다시 풀기", () => start(id)));
      } else {
        foot.append(btn("btn", "답안 제출", () => { confirming = true; render(); }));
      }
    }
    parts.push(foot);

    // 아래 링크: 사이드바에서는 그림 팝업과 시험 페이지, 시험 페이지에서는 계절 별자리로
    const links = el("div", "cbt-links");
    if (PAGE) {
      const a = el("a", "cbt-star-link", "✦ 계절 별자리 보러 가기");
      a.href = "seasons.html";
      links.appendChild(a);
    } else {
      if (typeof window.openStar === "function") links.appendChild(btn("cbt-star-link", "✦ 별자리 그림 보기", () => window.openStar(id)));
      const a = el("a", "cbt-star-link", "시험 페이지에서 크게 보기 ↗");
      a.href = `exam.html?id=${encodeURIComponent(id)}`;
      links.appendChild(a);
    }
    parts.push(links);

    panel.replaceChildren(...parts);
  }

  // ---------- 열고 닫기 ----------
  function open(examId) {
    if (!DATA[examId]) return false;
    lastFocus = document.activeElement;
    if (examId !== id || !exam) start(examId);
    else { render(); if (!done) startTimer(); }
    panel.hidden = false;
    requestAnimationFrame(() => panel.classList.add("open"));
    document.body.classList.add("cbt-on");
    panel.querySelector(".cbt-close")?.focus();
    sfx()?.sparkle(4, 0.06);
    return true;
  }

  function close() {
    stopTimer(); // 닫아 두는 동안 시간은 멈춘다
    panel.classList.remove("open");
    document.body.classList.remove("cbt-on");
    setTimeout(() => { if (!panel.classList.contains("open")) panel.hidden = true; }, 300);
    lastFocus?.focus?.();
  }

  // 키보드: 1~4 보기 고르기, ←/→ 문제 이동, Esc 닫기
  document.addEventListener("keydown", (e) => {
    if (panel.hidden || document.querySelector("dialog[open]")) return;
    if (e.key === "Escape") { if (!PAGE) close(); return; }
    if (!exam || e.altKey || e.ctrlKey || e.metaKey) return;
    if (/^[1-4]$/.test(e.key) && !done) { pick(Number(e.key)); return; }
    if (e.key === "ArrowRight") go(cur + 1);
    if (e.key === "ArrowLeft") go(cur - 1);
  });

  window.CBT = { has: (k) => !!DATA[k], open, close };

  // 시험 페이지: 주소의 ?id= 시험(없으면 첫 시험)을 바로 시작한다.
  if (PAGE) {
    const ids = Object.keys(DATA);
    const want = new URLSearchParams(location.search).get("id");
    const first = DATA[want] ? want : ids[0];
    if (first) start(first);
    else panel.replaceChildren(el("p", "cbt-empty", "준비된 시험이 없어요."));
  }
})();
