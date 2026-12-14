// 별자리 스페이스 공통 스크립트: 별 배경, 퀴즈, 계절 표시

// 지금 계절 표시 (우리나라 기준: 봄 3~5월, 여름 6~8월, 가을 9~11월, 겨울 12~2월)
// '지금 계절' 배지는 현재 계절에만 붙인다. HTML에 여러 개 두지 않는다.
const month = new Date().getMonth() + 1;
const nowSeason = month >= 3 && month <= 5 ? "spring"
  : month >= 6 && month <= 8 ? "summer"
  : month >= 9 && month <= 11 ? "autumn" : "winter";
const seasonNames = { spring: "봄", summer: "여름", autumn: "가을", winter: "겨울" };

// 적경·적위를 평면에 놓아 별자리 모양을 만든다. 동쪽(큰 적경)이 왼쪽.
// 페가수스 카드에는 큰 네모만 그린다. 나머지 별까지 넣으면 네모가 가늘어 보인다.
const PEGASUS_SQUARE = {
  stars: [
    ["Markab", 23.08, 15.21, 2.5],
    ["Scheat", 23.06, 28.08, 2.4],
    ["Alpheratz", 0.14, 29.09, 2.1],
    ["Algenib", 0.22, 15.18, 2.8]
  ],
  lines: [[0, 1], [1, 2], [2, 3], [3, 0]]
};

function skyFigure(ids, custom) {
  const data = window.SKY_DATA && window.SKY_DATA.constellations;
  let rows;
  let lines;
  if (custom) {
    rows = custom.stars;
    lines = custom.lines;
  } else {
    if (!data || ids.some((id) => !data[id])) return null;
    rows = [];
    lines = [];
    ids.forEach((id) => {
      const base = rows.length;
      data[id].stars.forEach((s) => rows.push(s));
      data[id].lines.forEach(([a, b]) => lines.push([base + a, base + b]));
    });
  }
  const rad = (d) => d * Math.PI / 180;
  const ras = rows.map((s) => rad(s[1] * 15));
  const ra0 = Math.atan2(ras.reduce((sum, r) => sum + Math.sin(r), 0), ras.reduce((sum, r) => sum + Math.cos(r), 0));
  const dec0 = rad(rows.reduce((sum, s) => sum + s[2], 0) / rows.length);
  const pts = rows.map((s) => {
    const ra = rad(s[1] * 15);
    const dec = rad(s[2]);
    const dRa = Math.atan2(Math.sin(ra - ra0), Math.cos(ra - ra0));
    const cosDec = Math.cos(dec);
    const z = Math.sin(dec) * Math.sin(dec0) + cosDec * Math.cos(dec0) * Math.cos(dRa);
    return {
      x: -(cosDec * Math.sin(dRa) / z),
      y: -(Math.sin(dec) * Math.cos(dec0) - cosDec * Math.sin(dec0) * Math.cos(dRa)) / z,
      mag: s[3]
    };
  });
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const span = Math.max(maxX - minX, maxY - minY, 0.001);
  return { pts, lines, minX, minY, maxX, maxY, span };
}

function skySvg(ids, kind) {
  const custom = kind === "mini" && ids.length === 1 && ids[0] === "pegasus" ? PEGASUS_SQUARE : null;
  const fig = skyFigure(ids, custom);
  if (!fig) return null;
  const NS = "http://www.w3.org/2000/svg";
  const pad = fig.span * (kind === "hero" ? 0.22 : 0.14);
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `${fig.minX - pad} ${fig.minY - pad} ${fig.maxX - fig.minX + pad * 2} ${fig.maxY - fig.minY + pad * 2}`);
  svg.setAttribute("preserveAspectRatio", kind === "hero" ? "xMaxYMid meet" : "xMidYMid meet");
  svg.setAttribute("aria-hidden", "true");
  fig.lines.forEach(([a, b]) => {
    const ln = document.createElementNS(NS, "line");
    ln.setAttribute("x1", fig.pts[a].x); ln.setAttribute("y1", fig.pts[a].y);
    ln.setAttribute("x2", fig.pts[b].x); ln.setAttribute("y2", fig.pts[b].y);
    svg.appendChild(ln);
  });
  fig.pts.forEach((p, i) => {
    const bright = Math.max(0, Math.min(1, (4.2 - p.mag) / 4.5));
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", p.x); c.setAttribute("cy", p.y);
    c.setAttribute("r", fig.span * (kind === "hero" ? 0.045 + bright * 0.055 : 0.02 + bright * 0.028));
    c.style.animationDelay = `${(i % 6) * 0.32}s`;
    svg.appendChild(c);
  });
  return svg;
}

// 첫 화면: 이번 계절 별자리를 실제 적경·적위로 하늘 빈자리에 얹는다.
// 그림에 그려진 점선은 그대로 두고, 누르는 별은 이 그림만 해당한다.
(() => {
  const btn = document.getElementById("heroConst");
  if (!btn) return;
  const note = document.getElementById("heroNote");
  const noteName = document.getElementById("heroNoteName");
  const noteLink = document.getElementById("heroNoteLink");
  const seasons = {
    winter: { ids: ["orion"], name: "오리온자리", href: "stories.html?read=winter" },
    spring: { ids: ["ursa-major"], name: "큰곰자리", href: "stories.html?read=spring" },
    summer: { ids: ["lyra", "aquila"], name: "거문고자리 · 독수리자리", href: "stories.html?read=summer" },
    autumn: { ids: ["andromeda"], name: "안드로메다자리", href: "stories.html?read=autumn" }
  };
  const spec = seasons[nowSeason];
  const svg = spec && skySvg(spec.ids, "hero");
  if (!svg) return;
  btn.appendChild(svg);
  btn.setAttribute("aria-label", spec.name);
  btn.hidden = false;
  noteName.textContent = spec.name;
  noteLink.href = spec.href;
  const hint = document.getElementById("heroTap");
  const seenKey = "hero-const-tapped";
  let seen = false;
  try { seen = localStorage.getItem(seenKey) === "1"; } catch (err) { seen = false; }
  if (hint && !seen) {
    hint.hidden = false;
    setTimeout(() => { hint.hidden = true; }, 7000);
  }
  const shareBtn = document.getElementById("heroShare");
  if (shareBtn) {
    shareBtn.addEventListener("click", () => {
      if (typeof sharePlace !== "function") return;
      const url = new URL(spec.href, location.href).href;
      sharePlace({ title: "오늘밤 별", text: `${spec.name} 이야기`, url });
    });
  }
  btn.addEventListener("click", () => {
    const on = !btn.classList.contains("is-on");
    btn.classList.toggle("is-on", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    note.hidden = !on;
    if (hint) hint.hidden = true;
    try { localStorage.setItem(seenKey, "1"); } catch (err) { /* 저장 못 해도 힌트만 숨긴다 */ }
  });
})();

(() => {
  const slot = document.getElementById("nightNews");
  if (!slot || !window.NightNews) return;
  const item = window.NightNews.news(new Date());
  slot.replaceChildren();
  if (item.href) {
    const a = document.createElement("a");
    a.href = item.href;
    a.textContent = item.text;
    slot.append(a);
  } else {
    slot.textContent = item.text;
  }
})();

(() => {
  const card = document.getElementById("installHint");
  if (!card) return;
  const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  let dismissed = false;
  try { dismissed = localStorage.getItem("install-dismissed") === "1"; } catch (err) { dismissed = false; }
  if (standalone || dismissed) return;
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const iosNote = document.getElementById("installIos");
  const addBtn = document.getElementById("installBtn");
  if (ios && iosNote) iosNote.hidden = false;
  card.hidden = false;
  document.getElementById("installDismiss")?.addEventListener("click", () => {
    card.hidden = true;
    try { localStorage.setItem("install-dismissed", "1"); } catch (err) { /* 다음에 다시 보여 준다 */ }
  });
  let promptEvent = null;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    promptEvent = event;
    if (addBtn) addBtn.hidden = false;
  });
  addBtn?.addEventListener("click", async () => {
    if (!promptEvent) return;
    promptEvent.prompt();
    await promptEvent.userChoice;
    promptEvent = null;
    addBtn.hidden = true;
  });
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
})();
document.querySelectorAll(`[data-season="${nowSeason}"]`).forEach((el) => {
  el.classList.add("is-now");
  const slot = el.querySelector(".season-card-top, .story-kicker, :scope > .season");
  if (!slot || slot.querySelector(".now-badge")) return;
  const badge = document.createElement("span");
  badge.className = "now-badge";
  badge.textContent = "지금 계절";
  slot.append(badge);
});

// 이야기 페이지: 이번 계절 카드를 맨 앞에 두고, 안내 한 줄을 보여 준다.
const storyList = document.querySelector(".story-list");
if (storyList) {
  const currentStory = storyList.querySelector(`.story-card[data-season="${nowSeason}"]`);
  if (currentStory) storyList.prepend(currentStory);
  const storyNow = document.getElementById("storyNow");
  if (storyNow) {
    storyNow.hidden = false;
    storyNow.textContent = `지금은 ${seasonNames[nowSeason]}이에요.`;
  }
}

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
      g.addColorStop(0, "rgba(255, 217, 160, .55)");
      g.addColorStop(1, "rgba(255, 217, 160, 0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(st.x, st.y, glow, 0, Math.PI * 2); ctx.fill();
      // 십자 빛줄기 (밝을 때만)
      if (wave > 0.6) {
        const len = st.r * 6 * wave;
        ctx.globalAlpha = a * 0.7;
        ctx.strokeStyle = "#ffd9a0"; ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(st.x - len, st.y); ctx.lineTo(st.x + len, st.y);
        ctx.moveTo(st.x, st.y - len); ctx.lineTo(st.x, st.y + len);
        ctx.stroke();
        ctx.globalAlpha = a;
      }
      ctx.fillStyle = "#ffe6c2";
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

// 퀴즈: 게임형 '별 징검다리 점프'는 js/quiz-game.js에 있다(문제는 data/quiz.csv → js/quiz-data.js).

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

  // 8비트 게임 소리 한 번 (퀴즈 게임용): 사각파, 주파수를 from → to로 미끄러뜨린다
  const blip = (from, to, when = 0, dur = 0.12, vol = 0.05, type = "square") => {
    const a = audio();
    if (!a) return;
    const t = a.currentTime + when;
    const osc = a.createOscillator();
    const g = a.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(a.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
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
    click() { if (on) chime(1046.5, 0, 0.06); },
    // 퀴즈 게임 8비트 소리
    jump() { if (on) blip(300, 760, 0, 0.16, 0.045); },
    coin() { if (on) { blip(988, 988, 0, 0.07, 0.04); blip(1319, 1319, 0.07, 0.22, 0.04); } },
    fail() { if (on) { blip(392, 330, 0, 0.14, 0.05); blip(330, 147, 0.15, 0.38, 0.05, "triangle"); } },
    win() { if (on) [523, 659, 784, 1047].forEach((f, i) => blip(f, f, i * 0.11, i === 3 ? 0.35 : 0.1, 0.04)); }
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

  const openStar = (id, opts = {}) => {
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

    if (starDialog.open) starDialog.close();
    starDialog.showModal();
    if (opts.sound !== false) SFX.sparkle(c.stars.length, STEP);
  };

  document.querySelectorAll("[data-star]").forEach((btn) => {
    btn.addEventListener("click", () => openStar(btn.dataset.star));
  });
  // 이야기 페이지의 '그림 보기'는 ?star=별자리id#계절 로 같은 팝업을 연다. 소리만 자동 재생하지 않는다.
  const linkedStar = new URLSearchParams(location.search).get("star");
  if (linkedStar) openStar(linkedStar, { sound: false });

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
// 첫 페이지 '대표 별자리 모양': 카드를 누르면 별이 순서대로 이어진다. 다시 누르면 처음부터 다시 그린다.
document.querySelectorAll(".draw-card").forEach((card) => {
  const hint = card.querySelector(".draw-hint");
  const lines = card.querySelectorAll("svg line").length;
  const draw = () => {
    card.classList.remove("drawn");
    void card.offsetWidth; // 애니메이션을 처음부터 다시 시작
    card.classList.add("drawn");
    card.setAttribute("aria-pressed", "true");
    if (hint) hint.textContent = "↺ 다시 이어 보기";
    if (typeof SFX !== "undefined") SFX.sparkle(lines, 0.2);
  };
  card.addEventListener("click", draw);
  card.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); draw(); }
  });
});
// 이야기에서 넘어온 #shape-orion 같은 주소는 해당 카드를 바로 이어 보여 준다.
if (location.hash) {
  const linkedCard = document.getElementById(location.hash.slice(1));
  if (linkedCard?.classList.contains("draw-card") && !linkedCard.classList.contains("drawn")) {
    linkedCard.classList.add("drawn");
    linkedCard.setAttribute("aria-pressed", "true");
    const hint = linkedCard.querySelector(".draw-hint");
    if (hint) hint.textContent = "↺ 다시 이어 보기";
  }
}

// 첫 페이지 '별자리 찾는 법' 길찾기 경로: 화면을 내리면 경로선이 차오르고, 지나온 단계가 켜진다.
// ③ 북극성 단계에 닿으면 '두 별 → 5배 화살표 → 북극성' 애니메이션이 한 번 재생된다(다시 보기 버튼으로 재생).
(() => {
  const route = document.getElementById("route");
  if (!route) return;
  const fill = route.querySelector(".route-fill");
  const items = [...route.querySelectorAll(".route-list > li")];
  const map = route.querySelector(".polaris-map");
  const replay = route.querySelector(".polaris-replay");
  let played = false, ticking = false;

  const playPolaris = () => {
    if (!map) return;
    map.classList.remove("play");
    void map.getBoundingClientRect(); // 애니메이션을 처음부터 다시
    map.classList.add("play");
    played = true;
    if (typeof SFX !== "undefined") SFX.sparkle(6, 0.36);
  };

  const update = () => {
    ticking = false;
    const line = innerHeight * 0.62; // 화면 위에서 62% 지점을 넘은 단계를 지나온 것으로 본다
    const r = route.getBoundingClientRect();
    fill.style.height = `${Math.max(0, line - r.top - 20)}px`;
    items.forEach((li) => {
      const dot = li.querySelector(".route-dot").getBoundingClientRect();
      const passed = dot.top + dot.height / 2 < line;
      li.classList.toggle("passed", passed);
      if (passed && li.id === "route-polaris" && !played) playPolaris();
    });
  };
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll);
  update();
  replay?.addEventListener("click", playPolaris);
})();

// 첫 화면 '오늘 밤 하늘': 서울, 오늘 21시(KST)에 지평선 위로 잘 보이는 별자리 3개.
(() => {
  const list = document.getElementById("tonightList");
  if (!list || !window.SkyMath || !window.SKY_DATA) return;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const get = (t) => parts.find((p) => p.type === t).value;
  const when = new Date(`${get("year")}-${get("month")}-${get("day")}T12:00:00Z`);
  const sky = window.SkyMath.skyNow(when, 37.5665, 126.978, window.SKY_DATA);
  const top = sky.constellations.map((c) => {
    const up = c.stars.filter((s) => s.alt > 12);
    const score = up.reduce((sum, s) => sum + Math.max(0, 4 - s.mag), 0);
    return { c, score };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 3);
  if (!top.length) return;
  list.replaceChildren(...top.map(({ c }) => {
    const card = document.createElement("article");
    card.className = "tonight-card";
    const copy = document.createElement("div");
    copy.className = "tonight-copy";
    const h = document.createElement("h3");
    h.textContent = c.name;
    const p = document.createElement("p");
    p.textContent = c.blurb;
    copy.append(h, p);
    const fig = skySvg([c.id], "mini");
    if (fig) fig.classList.add("tonight-fig");
    const actions = document.createElement("div");
    actions.className = "tonight-actions";
    const skyLink = document.createElement("a");
    skyLink.className = "btn";
    skyLink.href = `sky.html?find=${encodeURIComponent(c.id)}`;
    skyLink.textContent = "하늘 보기";
    const d3 = document.createElement("a");
    d3.className = "btn ghost";
    d3.href = `constellation-3d.html?focus=${encodeURIComponent(c.id)}`;
    d3.textContent = "3D로 보기";
    actions.append(skyLink, d3);
    card.append(copy, ...(fig ? [fig] : []), actions);
    return card;
  }));
})();
