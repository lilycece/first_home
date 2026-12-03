// 별자리 퀴즈 게임 '별 징검다리 점프' (index.html #quizBox)
// 픽셀 별 캐릭터 '반짝이'가 정답 발판 별로 점프해 건너가고, 다 건너면 밟은 별들이 이어져 별자리가 완성된다.
//   - 문제: data/quiz.csv → update-quiz.bat → js/quiz-data.js (window.QUIZ_DATA)  { q, o:[보기], a:정답 번호(0부터), e:해설 }
//   - 오답이면 발판이 무너지고 하트가 하나 줄어든다(3개). 하트가 다 떨어지면 게임 끝.
//   - 효과음은 js/main.js의 SFX(jump, coin, fail, win)를 쓴다. 문구는 모두 textContent로 넣는다(innerHTML 쓰지 않음).
(() => {
  const DATA = Array.isArray(window.QUIZ_DATA) ? window.QUIZ_DATA : [];
  const box = document.getElementById("quizBox");
  if (!box || !DATA.length) return;

  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sfx = () => (typeof SFX !== "undefined" ? SFX : null);
  const wait = (ms) => new Promise((r) => setTimeout(r, reduce ? Math.min(ms, 60) : ms));
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const svgEl = (tag, attrs = {}) => {
    const n = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
    return n;
  };
  const MARK = ["①", "②", "③", "④"];
  const MAX_HEARTS = 3;

  // ---------- 픽셀 그림 (글자 한 칸 = 픽셀 한 칸) ----------
  const pixels = (rows, colors, parent) => {
    rows.forEach((row, y) => [...row].forEach((c, x) => {
      if (colors[c]) parent.appendChild(svgEl("rect", { x, y, width: 1.02, height: 1.02, fill: colors[c] }));
    }));
    return parent;
  };
  const HERO_BODY = [
    "......Y......",
    ".....YYY.....",
    ".....YYY.....",
    "....YYYYY....",
    "YYYYYYYYYYYYY",
    ".YYYYYYYYYYY.",
    "..YYYYYYYYY..",
    "...YYYYYYY...",
    "...YYYYYYY...",
    "..YYYY.YYYY..",
    "..YYY...YYY..",
    ".SYY.....YYS.",
    ".SS.......SS."
  ];
  // 얼굴: [행, 열, 색]  E 눈·입, P 볼
  const FACES = {
    normal: [[5, 4, "E"], [6, 4, "E"], [5, 8, "E"], [6, 8, "E"], [7, 6, "E"], [7, 3, "P"], [7, 9, "P"]],
    happy: [[5, 4, "E"], [6, 3, "E"], [6, 5, "E"], [5, 8, "E"], [6, 7, "E"], [6, 9, "E"], [7, 5, "E"], [7, 7, "E"], [8, 6, "E"], [7, 3, "P"], [7, 9, "P"]],
    dizzy: [[4, 3, "E"], [4, 5, "E"], [5, 4, "E"], [6, 3, "E"], [6, 5, "E"], [4, 7, "E"], [4, 9, "E"], [5, 8, "E"], [6, 7, "E"], [6, 9, "E"], [8, 6, "E"]]
  };
  const HERO_COLORS = { Y: "#ffe9a8", S: "#e0a63a", E: "#3a2a2a", P: "#ff9eb0" };
  const heroSvg = () => {
    const svg = svgEl("svg", { viewBox: "0 0 13 13", "shape-rendering": "crispEdges", "aria-hidden": "true" });
    pixels(HERO_BODY, HERO_COLORS, svg);
    Object.entries(FACES).forEach(([name, dots]) => {
      const g = svgEl("g", { class: `face face-${name}` });
      dots.forEach(([y, x, c]) => g.appendChild(svgEl("rect", { x, y, width: 1.02, height: 1.02, fill: HERO_COLORS[c] })));
      svg.appendChild(g);
    });
    return svg;
  };
  const HEART = [".HH.HH.", "HHHHHHH", "HHHHHHH", ".HHHHH.", "..HHH..", "...H..."];
  const heartSvg = () => pixels(HEART, { H: "#ff7a8a" }, svgEl("svg", { viewBox: "0 0 7 6", "shape-rendering": "crispEdges", "aria-hidden": "true" }));

  // ---------- 완성할 별자리: 출발 별 + 문제 수만큼의 별 ----------
  const COUNT = DATA.length + 1;
  const GOAL = COUNT === 5
    ? { name: "카시오페이아자리", pts: [[10, 24], [30, 50], [50, 30], [70, 54], [90, 20]] }
    : { name: "나만의 별자리", pts: Array.from({ length: COUNT }, (_, i) => [8 + i * (84 / (COUNT - 1)), i % 2 ? 50 : (i % 4 === 2 ? 30 : 20)]) };

  const drawGoal = (svg, lit, opts = {}) => {
    svg.replaceChildren();
    const p = GOAL.pts;
    for (let k = 0; k < p.length - 1; k++) {
      const on = lit[k] && lit[k + 1];
      const ln = svgEl("line", { x1: p[k][0], y1: p[k][1], x2: p[k + 1][0], y2: p[k + 1][1], class: on ? "on" : "off" });
      if (opts.animate && on) { ln.setAttribute("pathLength", 1); ln.classList.add("draw"); ln.style.animationDelay = `${0.3 + k * 0.35}s`; }
      svg.appendChild(ln);
    }
    p.forEach(([x, y], k) => {
      const c = svgEl("circle", { cx: x, cy: y, r: lit[k] ? 3.2 : 2.4, class: lit[k] ? "on" : "off" });
      if (opts.target === k) c.classList.add("target");
      if (opts.animate) c.style.animationDelay = `${k * 0.12}s`;
      svg.appendChild(c);
    });
  };

  // ---------- 화면 만들기 ----------
  box.classList.add("qg");
  const hud = el("div", "qg-hud");
  const hearts = el("div", "qg-hearts");
  hearts.setAttribute("aria-label", "남은 하트");
  for (let k = 0; k < MAX_HEARTS; k++) hearts.appendChild(el("span", "qg-heart")).appendChild(heartSvg());
  const stage = el("div", "qg-stage");
  const scoreEl = el("div", "qg-score");
  hud.append(hearts, stage, scoreEl);

  const scene = el("div", "qg-scene");
  scene.setAttribute("aria-hidden", "true"); // 같은 보기를 아래 버튼으로도 고를 수 있다
  const sky = el("div", "qg-sky");
  const mapBox = el("div", "qg-map");
  const mapSvg = svgEl("svg", { viewBox: "0 0 100 70" });
  mapBox.append(el("p", null, `목표: ${GOAL.name}`), mapSvg);
  const start = el("div", "qg-pad qg-start");
  start.append(el("span", "qg-pad-base"));
  const pads = el("div", "qg-pads");
  const hero = el("div", "qg-hero");
  const heroIn = el("div", "qg-hero-in");
  heroIn.appendChild(heroSvg());
  hero.appendChild(heroIn);
  scene.append(sky, mapBox, start, pads, hero);

  const panel = el("div", "qg-panel");
  const qText = el("p", "qg-q");
  const opts = el("div", "qg-opts");
  const feedback = el("div", "qg-feedback");
  feedback.setAttribute("role", "status");
  const fbTitle = el("p", "qg-fb-title");
  const fbWhy = el("p", "qg-fb-why");
  const nextBtn = el("button", "btn qg-next");
  nextBtn.type = "button";
  feedback.append(fbTitle, fbWhy, nextBtn);
  panel.append(qText, opts, feedback);

  const result = el("div", "qg-result");
  result.hidden = true;

  box.replaceChildren(hud, scene, panel, result);

  // ---------- 상태 ----------
  let cur = 0, life = MAX_HEARTS, score = 0, locked = false, pan = 0, anchor = start;
  const chosen = new Array(DATA.length).fill(-1);
  const lit = () => [true, ...DATA.map((q, i) => chosen[i] === q.a)];

  // ---------- 캐릭터 움직임 ----------
  let heroXY = { x: 0, y: 0 };
  const setHero = (p) => { heroXY = p; hero.style.transform = `translate(${p.x}px, ${p.y}px)`; };
  const spotOf = (pad) => {
    const s = scene.getBoundingClientRect();
    const r = pad.querySelector(".qg-pad-base").getBoundingClientRect();
    return { x: r.left - s.left + r.width / 2 - hero.offsetWidth / 2, y: r.top - s.top - hero.offsetHeight + 3 };
  };
  const setFace = (f) => { hero.dataset.face = f; };

  const hop = (to, dur = 620) => new Promise((res) => {
    const from = heroXY;
    if (reduce || !hero.animate) { setHero(to); res(); return; }
    const peak = Math.max(4, Math.min(from.y, to.y) - 70);
    const a = hero.animate([
      { transform: `translate(${from.x}px, ${from.y}px)`, easing: "ease-out" },
      { transform: `translate(${(from.x + to.x) / 2}px, ${peak}px)`, offset: 0.5, easing: "ease-in" },
      { transform: `translate(${to.x}px, ${to.y}px)` }
    ], { duration: dur });
    a.onfinish = () => { setHero(to); res(); };
  });
  const slide = (to, dur = 520) => new Promise((res) => {
    const from = heroXY;
    if (reduce || !hero.animate) { setHero(to); res(); return; }
    hero.animate([{ transform: `translate(${from.x}px, ${from.y}px)` }, { transform: `translate(${to.x}px, ${to.y}px)` }], { duration: dur, easing: "ease-in-out" })
      .onfinish = () => { setHero(to); res(); };
  });
  const fall = () => new Promise((res) => {
    const from = heroXY, to = { x: from.x, y: scene.clientHeight + 40 };
    if (reduce || !hero.animate) { setHero(to); res(); return; }
    hero.animate([
      { transform: `translate(${from.x}px, ${from.y}px) rotate(0deg)` },
      { transform: `translate(${to.x}px, ${to.y}px) rotate(220deg)` }
    ], { duration: 560, easing: "ease-in" }).onfinish = () => { setHero(to); res(); };
  });
  const pop = (text, pad, cls) => {
    const p = el("span", `qg-pop ${cls || ""}`, text);
    const s = spotOf(pad);
    p.style.left = `${s.x + hero.offsetWidth / 2}px`;
    p.style.top = `${s.y - 6}px`;
    scene.appendChild(p);
    setTimeout(() => p.remove(), 1000);
  };

  // ---------- 그리기 ----------
  const paintHud = () => {
    [...hearts.children].forEach((h, k) => h.classList.toggle("lost", k >= life));
    stage.textContent = `별 ${Math.min(cur + 1, DATA.length)} / ${DATA.length}`;
    scoreEl.textContent = `SCORE ${String(score).padStart(4, "0")}`;
  };

  const renderQuestion = () => {
    const item = DATA[cur];
    locked = false;
    setFace("normal");
    qText.textContent = `Q${cur + 1}. ${item.q}`;
    feedback.hidden = true;
    feedback.className = "qg-feedback";

    // 발판: 보기 수만큼 오른쪽 하늘에 띄운다
    pads.replaceChildren();
    opts.replaceChildren();
    const n = item.o.length;
    item.o.forEach((text, j) => {
      const pad = el("div", "qg-pad enter");
      pad.style.top = `${n === 1 ? 45 : 22 + j * (48 / (n - 1))}%`;
      pad.style.left = `${j % 2 ? 82 : 62}%`;
      pad.style.animationDelay = `${j * 0.08}s`;
      pad.append(el("span", "qg-pad-no", String(j + 1)), el("span", "qg-pad-base"));
      pad.addEventListener("click", () => answer(j));
      pads.appendChild(pad);

      const b = el("button", "qg-opt");
      b.type = "button";
      b.append(el("span", "qg-opt-no", String(j + 1)), el("span", null, text));
      b.addEventListener("click", () => answer(j));
      opts.appendChild(b);
    });
    drawGoal(mapSvg, lit(), { target: cur + 1 });
    paintHud();
  };

  // ---------- 답 고르기 ----------
  async function answer(j) {
    if (locked) return;
    locked = true;
    const item = DATA[cur];
    const ok = j === item.a;
    chosen[cur] = j;
    const padEls = [...pads.children], optEls = [...opts.children];
    optEls.forEach((b) => { b.disabled = true; });
    optEls[j].classList.add("picked");

    sfx()?.jump();
    await hop(spotOf(padEls[j]));

    if (ok) {
      anchor = padEls[j];
      padEls[j].classList.add("lit");
      setFace("happy");
      sfx()?.coin();
      score += 100;
      pop("+100", padEls[j]);
      optEls[j].classList.add("ok");
      fbTitle.textContent = "정답! 별 하나를 밟았어요 ✦";
      feedback.classList.add("ok");
    } else {
      padEls[j].classList.add("shake");
      await wait(260);
      padEls[j].classList.add("fall");
      setFace("dizzy");
      sfx()?.fail();
      await fall();
      life -= 1;
      paintHud();
      hearts.children[life]?.classList.add("hit");
      anchor = start;
      setHero(spotOf(start));
      hero.classList.remove("blink"); void hero.offsetWidth; hero.classList.add("blink");
      padEls[item.a].classList.add("answer");
      optEls[j].classList.add("no");
      optEls[item.a].classList.add("ok");
      fbTitle.textContent = `앗, 발판이 무너졌어요! 정답은 ${MARK[item.a] || item.a + 1} ${item.o[item.a]}`;
      feedback.classList.add("no");
    }
    drawGoal(mapSvg, lit(), { target: ok ? -1 : cur + 1 });
    fbWhy.textContent = item.e;
    const last = cur === DATA.length - 1 || life <= 0;
    nextBtn.textContent = life <= 0 ? "결과 보기 →" : last ? "별자리 완성하기 ★" : "다음 별로 →";
    feedback.hidden = false;
    paintHud();
    nextBtn.focus({ preventScroll: true });
  }

  // ---------- 다음 별로: 하늘이 옆으로 흐르고 캐릭터는 출발 자리로 ----------
  nextBtn.addEventListener("click", async () => {
    if (life <= 0 || cur === DATA.length - 1) { finish(); return; }
    nextBtn.disabled = true;
    [...pads.children].forEach((p) => { if (p !== anchor) p.classList.add("leave"); });
    pan += 140;
    sky.style.setProperty("--pan", pan);
    setFace("normal");
    await slide(spotOf(start));
    anchor = start;
    cur += 1;
    nextBtn.disabled = false;
    renderQuestion();
  });

  // ---------- 결과 ----------
  function finish() {
    const got = DATA.filter((q, i) => chosen[i] === q.a).length;
    const allOk = got === DATA.length;
    const over = life <= 0 && !allOk;
    hud.hidden = scene.hidden = panel.hidden = true;
    result.hidden = false;
    result.replaceChildren();

    const face = el("div", "qg-result-hero");
    face.appendChild(heroSvg());
    face.dataset.face = over ? "dizzy" : "happy";
    const title = el("p", "qg-result-title", allOk ? `${GOAL.name} 완성!` : over ? "별빛이 모두 꺼졌어요…" : `별 ${got}개를 밟았어요`);
    const sub = el("p", "qg-result-sub",
      allOk ? "모든 별을 밟았어요. 밤하늘 박사예요!" : over ? "괜찮아요. 오답 풀이를 읽고 다시 도전해 보세요." : "꺼진 별은 아래 오답 풀이로 다시 밝혀 보세요.");
    const big = svgEl("svg", { viewBox: "0 0 100 70", class: "qg-result-sky", role: "img", "aria-label": `${GOAL.name}: 별 ${got + 1}개가 켜짐` });
    drawGoal(big, lit(), { animate: true });
    const stats = el("p", "qg-result-stats", `SCORE ${String(score).padStart(4, "0")} · 정답 ${got}/${DATA.length} · 남은 하트 ${Math.max(life, 0)}`);
    result.append(face, title, sub, big, stats);

    const wrong = DATA.map((item, i) => ({ item, i })).filter(({ item, i }) => chosen[i] !== item.a);
    if (wrong.length) {
      const review = el("div", "qg-review");
      review.appendChild(el("h3", null, `오답 풀이 (${wrong.length}문제)`));
      wrong.forEach(({ item, i }) => {
        const card = el("div", "qg-review-card");
        card.append(
          el("p", "review-q", `Q${i + 1}. ${item.q}`),
          el("p", "review-mine", `내가 고른 답: ${chosen[i] >= 0 ? item.o[chosen[i]] : "풀지 못함"}`),
          el("p", "review-ok", `정답: ${item.o[item.a]}`),
          el("p", "review-why", `왜? ${item.e}`)
        );
        review.appendChild(card);
      });
      result.appendChild(review);
    }
    const retry = el("button", "btn qg-retry", "↺ 다시 모험하기");
    retry.type = "button";
    retry.addEventListener("click", restart);
    result.appendChild(retry);
    if (allOk) sfx()?.win(); else sfx()?.sparkle(got + 1, 0.12);
  }

  function restart() {
    cur = 0; life = MAX_HEARTS; score = 0; pan = 0; anchor = start;
    chosen.fill(-1);
    sky.style.setProperty("--pan", 0);
    [...hearts.children].forEach((h) => h.classList.remove("hit"));
    result.hidden = true;
    hud.hidden = scene.hidden = panel.hidden = false;
    renderQuestion();
    requestAnimationFrame(() => setHero(spotOf(start)));
    box.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }

  // 시작
  renderQuestion();
  requestAnimationFrame(() => setHero(spotOf(anchor)));
  addEventListener("resize", () => { if (!scene.hidden) setHero(spotOf(anchor)); });
})();
