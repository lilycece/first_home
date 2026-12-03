// 별자리 스페이스 공통 스크립트: 문의 수단 설정, 별 배경, 퀴즈

// 문의 수단: 실제 값으로 바꿔 주세요.
const CONTACT_EMAIL = "example@example.com";
const KAKAO_URL = "https://pf.kakao.com/";
// 페이지마다 있는 요소가 다르므로, 있을 때만 설정한다.
const $ = (id) => document.getElementById(id);
if ($("mailBtn")) $("mailBtn").href = "mailto:" + CONTACT_EMAIL;
if ($("mailText")) $("mailText").textContent = CONTACT_EMAIL;
if ($("kakaoBtn")) $("kakaoBtn").href = KAKAO_URL;

// 지금 계절 표시 (우리나라 기준: 봄 3~5월, 여름 6~8월, 가을 9~11월, 겨울 12~2월)
const month = new Date().getMonth() + 1;
const nowSeason = month >= 3 && month <= 5 ? "spring"
  : month >= 6 && month <= 8 ? "summer"
  : month >= 9 && month <= 11 ? "autumn" : "winter";
document.querySelectorAll(`[data-season="${nowSeason}"]`).forEach((el) => el.classList.add("is-now"));

// 계절 탭 전환 (seasons.html): 탭을 누르면 그 계절만 보여 준다.
const seasonGrid = document.querySelector(".season-grid");
const seasonTabs = document.querySelector(".season-tabs");
if (seasonGrid && seasonTabs) {
  const blocks = [...seasonGrid.querySelectorAll(".season-block")];
  const ids = blocks.map((b) => b.id);
  seasonGrid.classList.add("tabbed"); // 스크립트가 없으면 2 x 2로 모두 보인다

  const showSeason = (id) => {
    blocks.forEach((b) => { b.hidden = b.id !== id; });
    // 탭, 첫 화면 버튼, 사이드바 바로가기의 선택 표시를 함께 바꾼다
    document.querySelectorAll('a[href^="#"]').forEach((a) => {
      if (!ids.includes(a.hash.slice(1))) return;
      const on = a.hash === "#" + id;
      a.classList.toggle("active", on);
      if (a.getAttribute("role") === "tab") a.setAttribute("aria-selected", on);
    });
  };

  // 계절 링크를 누르면 페이지가 튀지 않게 전환만 하고, 주소(#계절)는 바꿔 둔다
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || !ids.includes(a.hash.slice(1))) return;
    e.preventDefault();
    showSeason(a.hash.slice(1));
    history.replaceState(null, "", a.hash);
    // 탭 밖(첫 화면 버튼, 사이드바)에서 눌렀다면 탭 위치로 이동
    if (!a.closest(".season-tabs")) seasonTabs.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  const start = ids.includes(location.hash.slice(1)) ? location.hash.slice(1) : nowSeason;
  showSeason(start);
}

// 별 배경
const cv = document.getElementById("sky");
const ctx = cv.getContext("2d");
const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let stars = [];
function resize() {
  const dpr = window.devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const n = Math.round(innerWidth * innerHeight / 3500);
  stars = Array.from({ length: n }, () => {
    const bright = Math.random() < 0.15; // 15%는 크게 반짝이는 밝은 별
    return {
      x: Math.random() * innerWidth, y: Math.random() * innerHeight,
      bright,
      r: bright ? Math.random() * 0.9 + 1.1 : Math.random() * 0.7 + 0.3,
      phase: Math.random() * Math.PI * 2,
      // 한 번 반짝이는 데 걸리는 시간(초): 밝은 별 1.5~3.5초, 작은 별 3~7초
      period: bright ? Math.random() * 2 + 1.5 : Math.random() * 4 + 3,
      min: bright ? 0.1 : 0.2 // 가장 어두워질 때 밝기
    };
  });
}
function draw(now = 0) {
  const t = now / 1000;
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  for (const st of stars) {
    const wave = still ? 1 : (Math.sin(t * 2 * Math.PI / st.period + st.phase) + 1) / 2;
    const a = st.min + (1 - st.min) * wave;
    ctx.globalAlpha = a;
    if (st.bright) {
      // 빛 번짐
      const glow = st.r * 5;
      const g = ctx.createRadialGradient(st.x, st.y, 0, st.x, st.y, glow);
      g.addColorStop(0, "rgba(255, 233, 168, .55)");
      g.addColorStop(1, "rgba(255, 233, 168, 0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(st.x, st.y, glow, 0, Math.PI * 2); ctx.fill();
      // 십자 빛줄기 (밝을 때만)
      if (wave > 0.6) {
        const len = st.r * 6 * wave;
        ctx.globalAlpha = a * 0.7;
        ctx.strokeStyle = "#ffe9a8"; ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(st.x - len, st.y); ctx.lineTo(st.x + len, st.y);
        ctx.moveTo(st.x, st.y - len); ctx.lineTo(st.x, st.y + len);
        ctx.stroke();
        ctx.globalAlpha = a;
      }
      ctx.fillStyle = "#fff6d8";
    } else {
      ctx.fillStyle = "#ffffff";
    }
    ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (!still) requestAnimationFrame(draw);
}
addEventListener("resize", () => { resize(); if (still) draw(); });
resize(); still ? draw() : requestAnimationFrame(draw);

// 퀴즈: 문제는 data/quiz.csv에서 관리한다.
// update-quiz.bat이 CSV를 js/quiz-data.js(window.QUIZ_DATA)로 바꿔 준다.
const QUIZ = Array.isArray(window.QUIZ_DATA) ? window.QUIZ_DATA : [];
// 슬라이드형: 한 번에 한 문제만 보여 주고, 답을 고르면 [다음 문제]로 넘어간다.
const box = document.getElementById("quizBox");
if (box && QUIZ.length) {
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text; // CSV 문구는 글자 그대로 넣는다(HTML로 해석하지 않음)
    return n;
  };

  // 위: 진행 표시
  const head = el("div", "quiz-head");
  const count = el("span", "quiz-count");
  const bar = el("div", "quiz-bar");
  const fill = el("span");
  bar.appendChild(fill);
  head.append(count, bar);

  // 가운데: 슬라이드
  const viewport = el("div", "quiz-viewport");
  const track = el("div", "quiz-track");
  viewport.appendChild(track);

  // 아래: 다음 버튼
  const foot = el("div", "quiz-foot");
  const nextBtn = el("button", "btn quiz-next", "다음 문제 →");
  nextBtn.type = "button";
  foot.appendChild(nextBtn);

  box.classList.add("quiz-slider");
  box.append(head, viewport, foot);

  let current = 0, correct = 0;
  const answered = new Array(QUIZ.length).fill(false);
  const chosen = new Array(QUIZ.length).fill(-1); // 고른 보기 번호 (오답 풀이용)
  const slides = [];

  QUIZ.forEach((item, i) => {
    const slide = el("div", "q quiz-slide");
    const opts = el("div", "opts");
    slide.append(el("p", null, `Q${i + 1}. ${item.q}`), opts, el("div", "explain", item.e));
    item.o.forEach((text, j) => {
      const b = el("button", null, `${j + 1}. ${text}`);
      b.type = "button";
      b.addEventListener("click", () => {
        if (answered[i]) return;
        answered[i] = true;
        chosen[i] = j;
        slide.classList.add("done");
        if (j === item.a) { b.classList.add("ok"); correct++; }
        else { b.classList.add("no"); opts.children[item.a].classList.add("ok"); }
        update();
        nextBtn.focus({ preventScroll: true });
      });
      opts.appendChild(b);
    });
    slides.push(slide);
    track.appendChild(slide);
  });

  // 마지막: 결과 슬라이드
  const result = el("div", "q quiz-slide quiz-result");
  const resultText = el("p", "quiz-score");
  const resultSub = el("p", "quiz-result-sub");
  const retryBtn = el("button", "btn ghost", "다시 풀기");
  retryBtn.type = "button";
  const review = el("div", "quiz-review"); // 오답 풀이
  result.append(resultText, resultSub, review, retryBtn);

  // 틀린 문제마다: 문제, 내가 고른 답, 정답, 왜 틀렸는지(해설)
  const buildReview = () => {
    review.replaceChildren();
    const wrong = QUIZ.map((item, i) => ({ item, i })).filter(({ item, i }) => chosen[i] !== item.a);
    if (!wrong.length) return;
    review.appendChild(el("h3", null, `오답 풀이 (${wrong.length}문제)`));
    wrong.forEach(({ item, i }) => {
      const card = el("div", "review-card");
      card.append(
        el("p", "review-q", `Q${i + 1}. ${item.q}`),
        el("p", "review-mine", `내가 고른 답: ${item.o[chosen[i]] ?? "-"}`),
        el("p", "review-ok", `정답: ${item.o[item.a]}`),
        el("p", "review-why", `왜? ${item.e}`)
      );
      review.appendChild(card);
    });
  };
  slides.push(result);
  track.appendChild(result);

  const update = () => {
    const onResult = current === QUIZ.length;
    track.style.transform = `translateX(-${current * 100}%)`;
    slides.forEach((s, k) => { s.inert = k !== current; }); // 안 보이는 슬라이드는 키보드로 못 가게
    viewport.style.height = slides[current].offsetHeight + "px";
    count.textContent = onResult ? "결과" : `${current + 1} / ${QUIZ.length}`;
    fill.style.width = `${(answered.filter(Boolean).length / QUIZ.length) * 100}%`;
    foot.hidden = onResult;
    nextBtn.disabled = !answered[current];
    nextBtn.textContent = current === QUIZ.length - 1 ? "결과 보기 →" : "다음 문제 →";
    if (onResult) {
      resultText.textContent = `${QUIZ.length}문제 중 ${correct}문제 정답 ✦`;
      resultSub.textContent = correct === QUIZ.length ? "모두 맞혔어요! 밤하늘 박사예요."
        : correct >= QUIZ.length / 2 ? "잘했어요. 아래 오답 풀이로 틀린 문제를 확인해 보세요."
        : "괜찮아요. 아래 오답 풀이를 읽고 다시 도전해 보세요.";
      buildReview();
    }
    viewport.style.height = slides[current].offsetHeight + "px"; // 오답 풀이가 붙은 뒤 높이 다시 맞춤
  };

  nextBtn.addEventListener("click", () => {
    if (!answered[current]) return;
    current++;
    update();
  });

  retryBtn.addEventListener("click", () => {
    current = 0; correct = 0;
    answered.fill(false);
    chosen.fill(-1);
    slides.forEach((s) => {
      s.classList.remove("done");
      s.querySelectorAll(".opts button").forEach((b) => b.classList.remove("ok", "no"));
    });
    update();
  });

  addEventListener("resize", update);
  update();
}

// ---------- 효과음 (SFX) ----------
// 소리 파일 없이 브라우저에서 바로 만든다(Web Audio). 별이 하나씩 켜질 때 맑은 종소리가 난다.
const SFX = (() => {
  const KEY = "star-sfx-on";
  let ctx = null;
  let on = true;
  try { on = localStorage.getItem(KEY) !== "off"; } catch (e) { /* 저장소를 못 쓰면 켜진 상태로 */ }

  const audio = () => {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  };

  // 종소리 한 번: 기본음 + 한 옥타브 위 배음, 빠르게 울리고 천천히 사라진다
  const chime = (freq, when = 0, vol = 0.12) => {
    const a = audio();
    if (!a) return;
    const t = a.currentTime + when;
    const gain = a.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    gain.connect(a.destination);
    [[freq, "sine", 1], [freq * 2, "sine", 0.35], [freq * 3.01, "triangle", 0.12]].forEach(([f, type, v]) => {
      const osc = a.createOscillator();
      const g = a.createGain();
      osc.type = type; osc.frequency.setValueAtTime(f, t);
      g.gain.value = v;
      osc.connect(g); g.connect(gain);
      osc.start(t); osc.stop(t + 1);
    });
  };

  // 펜타토닉 음계(도 레 미 솔 라)를 올라가며 별 개수만큼 울린다
  const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];
  return {
    get on() { return on; },
    set on(v) { on = v; try { localStorage.setItem(KEY, v ? "on" : "off"); } catch (e) { /* 무시 */ } },
    // 별 n개가 step초 간격으로 켜지는 소리
    sparkle(n, step) {
      if (!on) return;
      const count = Math.min(n, 8); // 너무 길지 않게 최대 8음
      for (let i = 0; i < count; i++) chime(SCALE[i % SCALE.length], i * step, i === 0 ? 0.14 : 0.09);
      chime(SCALE[count % SCALE.length] * 2, count * step + 0.05, 0.05); // 마지막 반짝임
    },
    click() { if (on) chime(1046.5, 0, 0.06); }
  };
})();

// ---------- 별자리 팝업 (seasons.html) ----------
// 대표 별자리 이름(data-star)을 누르면 화면 가운데에 팝업을 열고, 별이 하나씩 켜진 뒤 선이 그려진다.
const starDialog = document.getElementById("star-dialog");
if (starDialog && window.CONSTELLATIONS && typeof starDialog.showModal === "function") {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.getElementById("star-dialog-svg");
  const soundBtn = starDialog.querySelector(".dialog-sound");
  const STEP = 0.09; // 별이 켜지는 간격(초)

  const svgEl = (tag, attrs) => {
    const n = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
    return n;
  };

  const openStar = (id) => {
    const c = window.CONSTELLATIONS[id];
    if (!c) return;
    document.getElementById("star-dialog-season").textContent = c.season;
    document.getElementById("star-dialog-title").textContent = c.name;
    svg.setAttribute("aria-label", `${c.name} 모양`);
    svg.replaceChildren();

    const starsDone = c.stars.length * STEP;
    (c.lines || []).forEach(([a, b], k) => {
      const [x1, y1] = c.stars[a], [x2, y2] = c.stars[b];
      const ln = svgEl("line", { x1, y1, x2, y2, pathLength: 1, class: "draw" });
      ln.style.animationDelay = `${starsDone + k * 0.06}s`;
      svg.appendChild(ln);
    });
    (c.guides || []).forEach(([a, b]) => {
      const [x1, y1] = c.stars[a], [x2, y2] = c.stars[b];
      const ln = svgEl("line", { x1, y1, x2, y2, class: "guide fade" });
      ln.style.animationDelay = `${starsDone + 0.3}s`;
      svg.appendChild(ln);
    });
    c.stars.forEach(([cx, cy, r, cls = ""], i) => {
      const dot = svgEl("circle", { cx, cy, r, class: `pop ${cls}`.trim() });
      dot.style.animationDelay = `${i * STEP}s`;
      dot.style.transformOrigin = `${cx}px ${cy}px`;
      svg.appendChild(dot);
    });
    (c.labels || []).forEach(([x, y, text]) => {
      const t = svgEl("text", { x, y, class: "fade" });
      t.textContent = text;
      t.style.animationDelay = `${starsDone}s`;
      svg.appendChild(t);
    });

    const ul = document.getElementById("star-dialog-facts");
    ul.replaceChildren(...c.facts.map((f) => { const li = document.createElement("li"); li.textContent = f; return li; }));

    starDialog.showModal();
    SFX.sparkle(c.stars.length, STEP);
  };

  window.openStar = openStar; // CBT 사이드바의 '별자리 그림 보기'에서 쓴다
  // CBT 문제가 있는 별자리(js/cbt-data.js)는 오른쪽 사이드바 시험 창을, 나머지는 가운데 팝업을 연다.
  document.querySelectorAll("[data-star]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.star;
      if (window.CBT && window.CBT.has(id)) window.CBT.open(id);
      else openStar(id);
    });
  });

  // 효과음 켜기/끄기
  const paintSound = () => {
    soundBtn.textContent = SFX.on ? "🔊" : "🔇";
    soundBtn.setAttribute("aria-pressed", SFX.on);
    soundBtn.setAttribute("aria-label", SFX.on ? "효과음 끄기" : "효과음 켜기");
  };
  soundBtn.addEventListener("click", () => { SFX.on = !SFX.on; paintSound(); SFX.click(); });
  paintSound();

  starDialog.querySelector(".dialog-close").addEventListener("click", () => starDialog.close());
  // 팝업 바깥(어두운 배경)을 누르면 닫힌다. Esc 키로도 닫힌다.
  starDialog.addEventListener("click", (e) => { if (e.target === starDialog) starDialog.close(); });
}