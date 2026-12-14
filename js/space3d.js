// 별자리 3D 우주 공간 (constellation-3d.html)
// Three.js로 하늘을 커다란 공(천구) 안쪽에서 바라보는 장면을 만든다.
//   - 별자리 별: js/sky-data.js의 실제 하늘 좌표
//   - 설명 문구: js/constellations.js (계절 페이지 팝업과 같은 내용)
//   - 배경 별 수천 개, 은하수, 황도, 은하·성운 빛 번짐
// 조작: 드래그로 둘러보기, 휠/두 손가락으로 확대, 별자리 이름을 누르면 그쪽으로 날아가 설명을 보여 준다.
(() => {
  const host = document.getElementById("space3d");
  if (!host) return;

  const msg = host.querySelector(".space-msg");
  const fail = (text) => { host.classList.add("is-error"); msg.textContent = text; };

  if (!window.THREE) { fail("3D 라이브러리를 불러오지 못했어요. 인터넷 연결을 확인한 뒤 새로고침해 주세요."); return; }
  if (!window.SKY_DATA) { fail("별 데이터(js/sky-data.js)를 불러오지 못했어요."); return; }

  const THREE = window.THREE;
  const DATA = window.SKY_DATA;
  const INFO = window.CONSTELLATIONS || {};
  const REDUCE = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // 효과음은 js/main.js의 SFX를 같이 쓴다 (main.js가 나중에 불러와지므로 누를 때 찾는다)
  const sfx = () => (typeof SFX !== "undefined" ? SFX : null);
  const DEG = Math.PI / 180;
  const R = 100; // 천구 반지름

  const SEASONS = {
    spring: { label: "봄", color: new THREE.Color(0x9be7a0) },
    summer: { label: "여름", color: new THREE.Color(0x7cc8ff) },
    autumn: { label: "가을", color: new THREE.Color(0xffb86b) },
    winter: { label: "겨울", color: new THREE.Color(0xf2a7c3) }
  };
  const STAR_COLORS = {
    red: new THREE.Color(0xff8a5c), orange: new THREE.Color(0xffc27a),
    blue: new THREE.Color(0xa9c8ff), white: new THREE.Color(0xffffff), "": new THREE.Color(0xffd9a0)
  };

  // ---------- 좌표 변환 ----------
  // 적경(시)·적위(도) → 3D 위치. 안쪽에서 볼 때 동쪽이 왼쪽에 오도록 맞춘다.
  const radec = (raH, decD, r = R) => {
    const ra = raH * 15 * DEG, dec = decD * DEG;
    return new THREE.Vector3(r * Math.cos(dec) * Math.cos(ra), r * Math.sin(dec), -r * Math.cos(dec) * Math.sin(ra));
  };
  // 적도 직교좌표 (x, y, z) → 3D 위치
  const eqVec = (x, y, z, r = R) => new THREE.Vector3(x * r, z * r, -y * r);
  // 은하 좌표(l, b) → 3D 위치 (은하수 배치용, J2000 변환 행렬)
  const galVec = (l, b, r) => {
    const g = [Math.cos(b) * Math.cos(l), Math.cos(b) * Math.sin(l), Math.sin(b)];
    const T = [[-0.0548755604, -0.8734370902, -0.4838350155],
               [ 0.4941094279, -0.4448296300,  0.7469822445],
               [-0.8676661490, -0.1980763734,  0.4559837762]];
    const x = T[0][0] * g[0] + T[1][0] * g[1] + T[2][0] * g[2];
    const y = T[0][1] * g[0] + T[1][1] * g[1] + T[2][1] * g[2];
    const z = T[0][2] * g[0] + T[1][2] * g[1] + T[2][2] * g[2];
    return eqVec(x, y, z, r);
  };

  // ---------- 장면 ----------
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  } catch (e) {
    fail("이 브라우저에서는 3D(WebGL)를 쓸 수 없어요.");
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x070e22, 1);
  host.querySelector(".space-canvas").appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);

  // 별을 점으로 그리는 셰이더: 가운데는 또렷하고 바깥은 번지며, 천천히 반짝인다.
  const makePointMaterial = (soft) => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uScale: { value: 1 }, uTwinkle: { value: REDUCE ? 0 : 1 } },
    vertexShader: `
      attribute float aSize; attribute float aPhase; attribute vec3 aColor;
      uniform float uTime; uniform float uScale; uniform float uTwinkle;
      varying vec3 vColor; varying float vAlpha;
      void main() {
        vColor = aColor;
        float tw = 0.5 + 0.5 * sin(uTime * (0.8 + aPhase * 1.6) + aPhase * 6.2831);
        vAlpha = 1.0 - uTwinkle * 0.45 * tw;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uScale;
      }`,
    fragmentShader: soft ? `
      varying vec3 vColor; varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        gl_FragColor = vec4(vColor, exp(-d * d * 14.0) * vAlpha);
      }` : `
      varying vec3 vColor; varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float core = smoothstep(0.2, 0.0, d);
        float glow = exp(-d * d * 16.0);
        gl_FragColor = vec4(vColor * (0.75 + core), (core + glow * 0.7) * vAlpha);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });

  const materials = [];
  const makePoints = (list, soft) => {
    const n = list.length;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const size = new Float32Array(n), phase = new Float32Array(n);
    list.forEach((p, i) => {
      pos.set([p.v.x, p.v.y, p.v.z], i * 3);
      col.set([p.c.r, p.c.g, p.c.b], i * 3);
      size[i] = p.s; phase[i] = Math.random();
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
    geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    geo.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
    const mat = makePointMaterial(soft);
    materials.push(mat);
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    return pts;
  };

  // 1) 배경 별: 어두운 별일수록 많게 (등급 3.5 ~ 6.5)
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const fieldPalette = [STAR_COLORS[""], STAR_COLORS[""], STAR_COLORS.white, STAR_COLORS.blue, STAR_COLORS.orange, STAR_COLORS.red];
  const field = [];
  for (let i = 0; i < 7000; i++) {
    const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2;
    const k = Math.sqrt(1 - u * u);
    const mag = 6.5 - 3 * Math.pow(Math.random(), 4);
    field.push({ v: new THREE.Vector3(k * Math.cos(t) * R * 1.02, u * R * 1.02, k * Math.sin(t) * R * 1.02),
      c: pick(fieldPalette).clone().multiplyScalar(0.55 + (6.5 - mag) * 0.15), s: Math.max(1.4, (7 - mag) * 1.5) });
  }
  makePoints(field, false);

  // 2) 은하수: 은하 평면을 따라 촘촘한 별 + 넓게 번지는 빛
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  const milkyStars = [], milkyHaze = [];
  for (let i = 0; i < 22000; i++) {
    const l = Math.random() * Math.PI * 2;
    if (Math.random() > 0.35 + 0.65 * Math.pow(Math.cos(l / 2), 2)) continue; // 은하 중심(궁수자리 쪽)이 더 짙게
    const b = gauss() * 9 * DEG;
    const c = new THREE.Color().setHSL(0.62 + Math.random() * 0.12, 0.35, 0.55 + Math.random() * 0.3);
    milkyStars.push({ v: galVec(l, b, R * 1.04), c: c.multiplyScalar(0.45), s: 0.8 + Math.random() * 1.4 });
  }
  for (let i = 0; i < 1600; i++) {
    const l = Math.random() * Math.PI * 2;
    const b = gauss() * 7 * DEG;
    const near = Math.pow(Math.cos(l / 2), 2);
    const c = new THREE.Color().setHSL(0.7 + Math.random() * 0.1, 0.4, 0.6);
    milkyHaze.push({ v: galVec(l, b, R * 1.06), c: c.multiplyScalar(0.035 + near * 0.05), s: 40 + Math.random() * 70 });
  }
  const milky = [makePoints(milkyStars, false), makePoints(milkyHaze, true)];

  // 3) 은하·성운 빛 번짐
  const deep = (DATA.deepSky || []).map((d) => ({ v: radec(d.ra, d.dec, R * 1.01), c: new THREE.Color(...d.color).multiplyScalar(0.35), s: d.size }));
  if (deep.length) makePoints(deep, true);

  // 4) 별자리 별과 선
  const groups = [];
  const brightStars = [];
  const starLabels = [];
  const labelLayer = host.querySelector(".space-labels");

  Object.entries(DATA.constellations).forEach(([id, c]) => {
    const season = SEASONS[c.season];
    const vecs = c.stars.map(([, ra, dec]) => radec(ra, dec));
    vecs.forEach((v, i) => {
      const [name, , , mag, color = ""] = c.stars[i];
      brightStars.push({ v, c: STAR_COLORS[color] || STAR_COLORS[""], s: Math.max(4, (6.5 - mag) * 3.4) });
      if (name) addStarLabel(name, v);
    });

    const pos = [];
    c.lines.forEach(([a, b]) => {
      const va = vecs[a].clone().multiplyScalar(0.995), vb = vecs[b].clone().multiplyScalar(0.995);
      pos.push(va.x, va.y, va.z, vb.x, vb.y, vb.z);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({ color: season.color.clone(), transparent: true, opacity: 0.5, depthWrite: false });
    const lines = new THREE.LineSegments(geo, mat);
    scene.add(lines);

    const center = vecs.reduce((s, v) => s.add(v), new THREE.Vector3()).normalize();
    const title = (INFO[id] && INFO[id].name) || id;
    const label = document.createElement("button");
    label.type = "button";
    label.className = "sky-label";
    label.textContent = title.replace(/\s*\(.*\)/, "");
    label.style.setProperty("--season", `#${season.color.getHexString()}`);
    label.addEventListener("click", () => select(id));
    labelLayer.appendChild(label);

    groups.push({ id, season: c.season, mat, lines, center, label, title, count: c.stars.length });
  });

  (DATA.extras || []).forEach((e) => {
    const v = radec(e.ra, e.dec);
    brightStars.push({ v, c: STAR_COLORS[e.color] || STAR_COLORS[""], s: Math.max(4, (6.5 - e.mag) * 3.4) });
    addStarLabel(e.name, v);
  });
  (DATA.deepSky || []).forEach((d) => addStarLabel(d.name, radec(d.ra, d.dec), "deep"));
  makePoints(brightStars, false);

  // 5) 황도: 해가 1년 동안 지나는 길 (점선)
  const ecl = [];
  const eps = 23.44 * DEG;
  for (let i = 0; i <= 256; i++) {
    const lam = (i / 256) * Math.PI * 2;
    ecl.push(eqVec(Math.cos(lam), Math.sin(lam) * Math.cos(eps), Math.sin(lam) * Math.sin(eps), R * 0.99));
  }
  const eclGeo = new THREE.BufferGeometry().setFromPoints(ecl);
  const ecliptic = new THREE.Line(eclGeo, new THREE.LineDashedMaterial({ color: 0xffd9a0, dashSize: 1.2, gapSize: 1.6, transparent: true, opacity: 0.35 }));
  ecliptic.computeLineDistances();
  scene.add(ecliptic);
  const eclLabel = addStarLabel("황도", eqVec(Math.cos(1.2), Math.sin(1.2) * Math.cos(eps), Math.sin(1.2) * Math.sin(eps)), "guide");

  function addStarLabel(text, v, kind = "star") {
    const el = document.createElement("span");
    el.className = `star-name ${kind}`;
    el.textContent = text;
    labelLayer.appendChild(el);
    const item = { el, v, kind };
    starLabels.push(item);
    return item;
  }

  // ---------- 시점 조작 ----------
  let yaw = 0, pitch = 0, fov = 60;
  let vYaw = 0, vPitch = 0;
  let fly = null; // { yaw, pitch, fov }
  const pointers = new Map();
  let pinchDist = 0;

  const dirFrom = (y, p) => new THREE.Vector3(Math.cos(p) * Math.cos(y), Math.sin(p), -Math.cos(p) * Math.sin(y));
  const angleOf = (v) => ({ yaw: Math.atan2(-v.z, v.x), pitch: Math.asin(Math.max(-1, Math.min(1, v.y))) });
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const clampPitch = () => { pitch = Math.max(-1.5, Math.min(1.5, pitch)); };
  const clampFov = () => { fov = Math.max(18, Math.min(100, fov)); };
  const isUi = (t) => t.closest(".sky-label, .space-ui, .space-card, .space-list, .space-hint");

  host.addEventListener("pointerdown", (e) => {
    if (isUi(e.target)) return;
    host.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    fly = null; vYaw = vPitch = 0;
    host.classList.add("is-dragging");
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });
  host.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId)) return;
    const prev = pointers.get(e.pointerId);
    const cur = { x: e.clientX, y: e.clientY };
    pointers.set(e.pointerId, cur);
    if (pointers.size === 1) {
      const k = (fov * DEG) / host.clientHeight;
      vYaw = (cur.x - prev.x) * k;
      vPitch = (cur.y - prev.y) * k;
      yaw += vYaw; pitch += vPitch; clampPitch();
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDist) { fov *= pinchDist / d; clampFov(); }
      pinchDist = d;
    }
  });
  const endPointer = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchDist = 0;
    if (!pointers.size) host.classList.remove("is-dragging");
  };
  host.addEventListener("pointerup", endPointer);
  host.addEventListener("pointercancel", endPointer);
  host.addEventListener("wheel", (e) => {
    e.preventDefault();
    fly = null;
    fov *= 1 + Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 100) * 0.0012;
    clampFov();
  }, { passive: false });

  // 키보드: 화살표로 둘러보기, +/- 로 확대
  host.tabIndex = 0;
  host.addEventListener("keydown", (e) => {
    const step = 4 * DEG * (fov / 60);
    if (e.key === "ArrowLeft") yaw += step;
    else if (e.key === "ArrowRight") yaw -= step;
    else if (e.key === "ArrowUp") pitch += step;
    else if (e.key === "ArrowDown") pitch -= step;
    else if (e.key === "+" || e.key === "=") fov *= 0.9;
    else if (e.key === "-") fov *= 1.1;
    else return;
    e.preventDefault(); fly = null; clampPitch(); clampFov();
  });

  // ---------- 화면 위 버튼 (계절, 표시 켜기/끄기) ----------
  const state = { season: "all", lines: true, names: true, milky: true, ecliptic: true, rotate: !REDUCE, selected: null };

  const ui = host.querySelector(".space-ui");
  ui.querySelectorAll("[data-season-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.season = btn.dataset.seasonFilter;
      ui.querySelectorAll("[data-season-filter]").forEach((b) => b.setAttribute("aria-pressed", b === btn));
      if (state.season !== "all") {
        const g = groups.filter((x) => x.season === state.season);
        const v = g.reduce((s, x) => s.add(x.center), new THREE.Vector3()).normalize();
        flyTo(v, 75);
      }
      sfx()?.click();
      applyStyles();
    });
  });
  ui.querySelectorAll("[data-toggle]").forEach((btn) => {
    const key = btn.dataset.toggle;
    btn.setAttribute("aria-pressed", state[key]);
    btn.addEventListener("click", () => {
      state[key] = !state[key];
      btn.setAttribute("aria-pressed", state[key]);
      sfx()?.click();
      applyStyles();
    });
  });

  const moreBtn = ui.querySelector(".space-more");
  const morePanel = ui.querySelector(".space-more-panel");
  if (moreBtn && morePanel) {
    moreBtn.addEventListener("click", () => {
      const open = morePanel.hidden;
      morePanel.hidden = !open;
      moreBtn.setAttribute("aria-expanded", open ? "true" : "false");
      sfx()?.click();
    });
  }

  const soundBtn = ui.querySelector(".space-sound");
  const paintSound = () => { const s = sfx(); soundBtn.setAttribute("aria-pressed", !!(s && s.on)); };
  soundBtn.addEventListener("click", () => { const s = sfx(); if (!s) return; s.on = !s.on; paintSound(); s.click(); });
  window.addEventListener("load", paintSound); // main.js(SFX)까지 다 불러온 뒤 표시

  function applyStyles() {
    groups.forEach((g) => {
      const inSeason = state.season === "all" || g.season === state.season;
      const sel = state.selected === g.id;
      g.lines.visible = state.lines;
      g.mat.opacity = sel ? 1 : inSeason ? 0.5 : 0.07;
      g.mat.color.copy(SEASONS[g.season].color);
      if (sel) g.mat.color.lerp(new THREE.Color(0xffffff), 0.45);
      g.label.hidden = !state.names || !inSeason;
      g.label.classList.toggle("is-selected", sel);
    });
    milky.forEach((m) => { m.visible = state.milky; });
    ecliptic.visible = state.ecliptic;
    eclLabel.el.hidden = !state.ecliptic || !state.names;
    starLabels.forEach((s) => { if (s.kind !== "guide") s.el.hidden = !state.names; });
  }

  // ---------- 별자리 선택 → 날아가기 + 설명 카드 ----------
  const card = host.querySelector(".space-card");
  const cardSeason = card.querySelector(".space-card-season");
  const cardTitle = card.querySelector("h2");
  const cardFacts = card.querySelector("ul");
  const cardLink = card.querySelector(".space-card-link");

  function flyTo(v, targetFov) {
    const a = angleOf(v);
    fly = { yaw: yaw + wrap(a.yaw - yaw), pitch: a.pitch, fov: targetFov };
    vYaw = vPitch = 0;
  }

  function select(id) {
    const g = groups.find((x) => x.id === id);
    if (!g) return;
    state.selected = id;
    flyTo(g.center, 42);
    const info = INFO[id] || {};
    cardSeason.textContent = info.season || SEASONS[g.season].label;
    cardTitle.textContent = g.title;
    cardFacts.replaceChildren(...(info.facts || []).map((f) => { const li = document.createElement("li"); li.textContent = f; return li; }));
    cardLink.href = `stories.html#${g.season}`;
    card.hidden = false;
    card.style.setProperty("--season", `#${SEASONS[g.season].color.getHexString()}`);
    sfx()?.sparkle(g.count, 0.07);
    applyStyles();
  }
  function closeCard() {
    card.hidden = true;
    state.selected = null;
    applyStyles();
  }
  card.querySelector(".space-card-close").addEventListener("click", closeCard);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !card.hidden) closeCard(); });

  // 별자리 목록 (화면 아래 빠른 이동)
  const list = host.querySelector(".space-list");
  if (list) {
    Object.keys(SEASONS).forEach((s) => {
      groups.filter((g) => g.season === s).forEach((g) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = g.label.textContent;
        b.style.setProperty("--season", `#${SEASONS[s].color.getHexString()}`);
        b.addEventListener("click", () => select(g.id));
        list.appendChild(b);
      });
    });
  }

  // ---------- 크기 맞춤 ----------
  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(host);
  resize();

  // ---------- 처음 시점: 지금 계절 하늘 ----------
  const m = new Date().getMonth() + 1;
  const nowSeason = m >= 3 && m <= 5 ? "spring" : m >= 6 && m <= 8 ? "summer" : m >= 9 && m <= 11 ? "autumn" : "winter";
  const start = groups.filter((g) => g.season === nowSeason).reduce((s, g) => s.add(g.center), new THREE.Vector3()).normalize();
  const a0 = angleOf(start);
  yaw = a0.yaw + 0.6; pitch = a0.pitch - 0.15; fov = 80;
  const focusId = new URLSearchParams(location.search).get("focus");
  if (focusId && groups.some((g) => g.id === focusId)) select(focusId);
  else flyTo(start, 65); // 살짝 떨어진 곳에서 천천히 다가가며 시작
  applyStyles();

  // ---------- 그리기 ----------
  const tmp = new THREE.Vector3();
  const placeLabel = (el, v, dx = 0, dy = 0) => {
    if (el.hidden) return;
    tmp.copy(v).project(camera);
    const visible = tmp.z < 1 && Math.abs(tmp.x) < 1.05 && Math.abs(tmp.y) < 1.05 && v.dot(camDir) > 0;
    el.classList.toggle("is-off", !visible);
    if (!visible) return;
    const x = (tmp.x * 0.5 + 0.5) * host.clientWidth + dx;
    const y = (-tmp.y * 0.5 + 0.5) * host.clientHeight + dy;
    el.style.transform = `translate(${x}px, ${y}px)`;
  };

  const camDir = new THREE.Vector3();
  let last = performance.now();
  host.classList.add("is-ready");

  const loop = (now) => {
    requestAnimationFrame(loop);
    if (document.hidden) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;

    if (fly) {
      const k = 1 - Math.pow(0.04, dt); // 부드럽게 따라가기
      yaw += (fly.yaw - yaw) * k;
      pitch += (fly.pitch - pitch) * k;
      fov += (fly.fov - fov) * k;
      if (Math.abs(fly.yaw - yaw) < 0.001 && Math.abs(fly.pitch - pitch) < 0.001 && Math.abs(fly.fov - fov) < 0.05) fly = null;
    } else if (!pointers.size) {
      // 손을 뗀 뒤 관성
      yaw += vYaw; pitch += vPitch;
      vYaw *= 0.92; vPitch *= 0.92;
      if (Math.abs(vYaw) < 1e-5) vYaw = 0;
      if (Math.abs(vPitch) < 1e-5) vPitch = 0;
      if (state.rotate && !vYaw && !vPitch && !state.selected) yaw += 0.018 * dt; // 하늘이 천천히 도는 느낌
      clampPitch();
    }

    camera.fov = fov;
    camera.updateProjectionMatrix();
    camDir.copy(dirFrom(yaw, pitch));
    camera.position.set(0, 0, 0);
    camera.lookAt(camDir);

    const scale = renderer.getPixelRatio() * Math.pow(60 / fov, 0.75);
    materials.forEach((mat) => { mat.uniforms.uTime.value = now / 1000; mat.uniforms.uScale.value = scale; });

    renderer.render(scene, camera);

    groups.forEach((g) => placeLabel(g.label, g.center.clone().multiplyScalar(R)));
    starLabels.forEach((s) => placeLabel(s.el, s.v, 8, -6));
  };
  requestAnimationFrame(loop);
})();
