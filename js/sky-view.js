// 폰으로 하늘 보기 화면. 계산은 js/sky-math.js.
(function () {
  // ---- 폰 센서 → 뒷면(카메라) 방향 계산과 떨림 필터 (하늘 보기 안정화) ----
  const SkyOrient = (function () {
    const D = Math.PI / 180;
    const norm360 = (x) => ((x % 360) + 360) % 360;
    const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

    // W3C 표준: R = Rz(alpha) · Rx(beta) · Ry(gamma). 폰 좌표 → 땅 좌표(x 동, y 북, z 위).
    function rotation(alpha, beta, gamma) {
      const a = alpha * D, b = beta * D, g = gamma * D;
      const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
      return [
        [ca * cg - sa * sb * sg, -sa * cb, ca * sg + sa * sb * cg],
        [sa * cg + ca * sb * sg, ca * cb, sa * sg - ca * sb * cg],
        [-cb * sg, sb, cb * cg]
      ];
    }
    const mul = (R, v) => ({
      x: R[0][0] * v[0] + R[0][1] * v[1] + R[0][2] * v[2],
      y: R[1][0] * v[0] + R[1][1] * v[1] + R[1][2] * v[2],
      z: R[2][0] * v[0] + R[2][1] * v[1] + R[2][2] * v[2]
    });

    // 화면 위쪽이 폰 몸체의 어느 축인지. 센서 값은 세로로 든 기준이라, 화면이 돌면 보정한다.
    function screenUp(angle) {
      const a = ((Math.round(angle / 90) * 90) % 360 + 360) % 360;
      if (a === 90) return [1, 0, 0];
      if (a === 180) return [0, -1, 0];
      if (a === 270) return [-1, 0, 0];
      return [0, 1, 0];
    }

    // back: 뒷면(카메라)이 향한 방향, top: 화면 위쪽이 향한 방향. 둘 다 길이 1인 땅 좌표 벡터.
    function vectors(alpha, beta, gamma, screenAngle) {
      const R = rotation(alpha, beta, gamma);
      return { back: mul(R, [0, 0, -1]), top: mul(R, screenUp(screenAngle || 0)) };
    }

    // 벡터 → 방위·높이. 하늘 꼭대기(또는 땅 바닥)를 볼 때는 뒷면 방향의 좌우가 불안정해서
    // 화면 위쪽이 가리키는 쪽으로 방위를 잡는다.
    function azAlt(back, top) {
      const alt = Math.asin(clamp(back.z, -1, 1)) / D;
      const hz = Math.hypot(back.x, back.y);
      let az;
      if (hz > 0.25) az = Math.atan2(back.x, back.y) / D;
      else {
        const s = back.z > 0 ? -1 : 1;
        az = Math.atan2(s * top.x, s * top.y) / D;
      }
      return { az: norm360(az), alt };
    }

    const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
    const angleBetween = (a, b) => Math.acos(clamp(dot(a, b), -1, 1)) / D;
    const unit = (v) => { const l = Math.hypot(v.x, v.y, v.z) || 1; return { x: v.x / l, y: v.y / l, z: v.z / l }; };
    const mix = (a, b, k) => unit({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k });

    // 떨림 줄이기: ① 벡터를 부드럽게 따라가기(작은 움직임은 느리게, 큰 회전은 빠르게)
    // ② 1도 이내의 떨림은 아예 무시(데드밴드). 각도(0/360)가 아니라 벡터에 적용해서 경계에서 튀지 않는다.
    function createFilter(opt) {
      const o = Object.assign({ tauSlow: 0.12, tauFast: 0.02, fastFrom: 5, fastTo: 20, deadband: 1.0 }, opt || {});
      let sB = null, sT = null, dB = null, dT = null, last = 0;
      function dead(disp, target) {
        const ang = angleBetween(disp, target);
        if (ang <= o.deadband) return disp;
        return mix(disp, target, 1 - o.deadband / ang);
      }
      return {
        reset() { sB = sT = dB = dT = null; },
        ready() { return !!sB; },
        update(back, top, tSec) {
          if (!sB) { sB = dB = back; sT = dT = top; last = tSec; return azAlt(dB, dT); }
          const dt = clamp(tSec - last, 0.001, 0.1);
          last = tSec;
          const ang = angleBetween(sB, back);
          const f = clamp((ang - o.fastFrom) / (o.fastTo - o.fastFrom), 0, 1);
          const tau = o.tauSlow + (o.tauFast - o.tauSlow) * f;
          const k = 1 - Math.exp(-dt / tau);
          sB = mix(sB, back, k);
          sT = mix(sT, top, k);
          dB = dead(dB, sB);
          dT = dead(dT, sT);
          return azAlt(dB, dT);
        }
      };
    }

    const NAMES8 = ["북", "북동", "동", "남동", "남", "남서", "서", "북서"];
  const dirName8 = (az) => NAMES8[Math.round(norm360(az) / 45) % 8];
  const NAMES16 = ["북", "북북동", "북동", "동북동", "동", "동남동", "남동", "남남동", "남", "남남서", "남서", "서남서", "서", "서북서", "북서", "북북서"];
    const dirName = (az) => NAMES16[Math.round(norm360(az) / 22.5) % 16];

    return { rotation, vectors, azAlt, createFilter, angleBetween, dirName, dirName8, norm360, screenUp };
  })();

  const SO = SkyOrient;
  const M = window.SkyMath;
  if (!M) return;
  const params = new URLSearchParams(location.search);
  const canvas = document.getElementById("skyCanvas");
  const ctx = canvas.getContext("2d");
  const banner = document.getElementById("skyBanner");
  const statusEl = document.getElementById("skyStatus");
  const findEl = document.getElementById("skyFind");
  const card = document.getElementById("skyCard");
  const sensorBtn = document.getElementById("sensorBtn");
  const sensorNote = document.getElementById("sensorNote");
  const geoBtn = document.getElementById("geoBtn");
  const placesEl = document.getElementById("skyPlaces");
  const guide = document.getElementById("skyGuide");
  const compassHint = document.getElementById("skyCompassHint");
  const stage = document.getElementById("skyStage");
  const headingEl = document.getElementById("skyHeading");
  const headText = document.getElementById("skyHeadText");
  const aimNameEl = document.getElementById("skyAimName");
  if (!canvas || !stage) return;

  const CITIES = [
    ["서울", 37.5665, 126.9780], ["인천", 37.4563, 126.7052], ["수원", 37.2636, 127.0286],
    ["춘천", 37.8813, 127.7298], ["강릉", 37.7519, 128.8761], ["청주", 36.6424, 127.4890],
    ["대전", 36.3504, 127.3845], ["전주", 35.8242, 127.1480], ["광주", 35.1595, 126.8526],
    ["대구", 35.8714, 128.6014], ["울산", 35.5384, 129.3114], ["부산", 35.1796, 129.0756],
    ["창원", 35.2271, 128.6811], ["포항", 36.0190, 129.3435], ["목포", 34.8118, 126.3922],
    ["여수", 34.7604, 127.6622], ["제주", 33.4996, 126.5312]
  ].map(([name, lat, lon]) => ({ name, lat, lon }));
  const SEOUL = CITIES[0];
  const PLACE_KEY = "sky-place";
  const SENSOR_FAIL = "방향 센서를 쓸 수 없어요. 화면을 끌어 둘러보세요.";
  const SENSOR_DENY = "센서 권한이 없어요. 화면을 끌어 둘러보세요.";
  const GEO_FAIL = "위치를 가져오지 못했어요. 지역을 직접 선택해 주세요.";
  const findId = (params.get("find") || "").toLowerCase();
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const azQ = parseFloat(params.get("az"));
  const altQ = parseFloat(params.get("alt"));

  let place = { lat: SEOUL.lat, lon: SEOUL.lon };
  let placeName = "서울 하늘";
  let geoMode = "seoul";
  let sensorOn = false;
  let sensorTimer = null;
  let sensorListening = false;
  // 센서 줄기는 하나만 쓴다: "abs"(진짜 나침반) | "devabs"(absolute 표시가 있는 deviceorientation) | "ios"
  let streamMode = null;
  let absWait = true;
  let iosOfs = null;
  const stopTimers = [];
  const filter = SO.createFilter();
  const view = {
    az: Number.isFinite(azQ) ? azQ : 180,
    alt: Number.isFinite(altQ) ? altQ : 40
  };
  let drag = null;
  let moved = false;
  let userMoved = false;
  let aimKey = "";
  let aimedId = "";
  let dirty = true;
  let lastRenderMinute = "";

  const markDirty = () => { dirty = true; };

  const withObject = (name) => {
    const code = name.charCodeAt(name.length - 1);
    const batchim = code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 !== 0;
    return name + (batchim ? "을" : "를");
  };

  const clockFmt = new Intl.DateTimeFormat("ko-KR", {
    month: "long", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  });

  const now = () => {
    const raw = params.get("at");
    if (raw) {
      const d = new Date(raw);
      if (!Number.isNaN(d.getTime())) return d;
    }
    return new Date();
  };

  const wrap = (a, b) => ((b - a + 540) % 360) - 180;
  const smoothAngle = (prev, next, k) => (prev + wrap(prev, next) * k + 360) % 360;

  function setButtonLabel(btn, longText, shortText) {
    if (!btn) return;
    const longEl = btn.querySelector(".sky-long");
    const shortEl = btn.querySelector(".sky-short");
    if (longEl && shortEl) {
      longEl.textContent = longText;
      shortEl.textContent = shortText;
    } else {
      btn.textContent = longText;
    }
  }

  function syncToolStates() {
    if (sensorBtn) {
      sensorBtn.setAttribute("aria-pressed", sensorOn ? "true" : "false");
      sensorBtn.title = sensorOn ? "센서 끄기" : "센서 켜기";
      setButtonLabel(
        sensorBtn,
        sensorOn ? "센서 끄기" : "센서 켜기",
        sensorOn ? "센서 켬" : "센서"
      );
    }
    if (compassHint) {
      compassHint.hidden = !sensorOn;
    }
    if (geoBtn) {
      const usingHere = geoMode === "here";
      geoBtn.setAttribute("aria-pressed", usingHere ? "true" : "false");
      geoBtn.title = usingHere ? "서울 하늘로 돌아가기" : "내 위치 하늘로 보기";
      setButtonLabel(
        geoBtn,
        usingHere ? "서울 하늘 보기" : "내 위치 하늘로 보기",
        usingHere ? "서울로" : "내 위치"
      );
    }
  }

  function closeOverlays(except) {
    if (except !== "guide" && guide) guide.hidden = true;
    if (except !== "places" && placesEl) placesEl.hidden = true;
    if (except !== "card" && card) card.hidden = true;
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const r = stage.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
    canvas.style.width = r.width + "px";
    canvas.style.height = r.height + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    markDirty();
  }

  function fovX() {
    const w = stage.clientWidth || 1;
    const h = stage.clientHeight || 1;
    if (h > w * 1.05) return 72;
    const fovY = 96 * Math.PI / 180;
    const wide = 2 * Math.atan(Math.tan(fovY / 2) * (w / Math.max(h, 1))) * 180 / Math.PI;
    return Math.max(96, Math.min(130, wide));
  }

  function project(az, alt) {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    return M.project(az, alt, view, w, h, fovX());
  }

  function fitAlt() {
    const w = stage.clientWidth || 1;
    const h = stage.clientHeight || 1;
    if (h < w) return 40;
    const fov = fovX() * Math.PI / 180;
    const f = (w / 2) / Math.tan(fov / 2);
    const dy = h * 0.30;
    const alt = (dy / f) * (180 / Math.PI);
    return Math.max(40, Math.min(56, alt));
  }

  function aimIfNeeded(sky) {
    if (sensorOn || userMoved || Number.isFinite(azQ)) return;
    const key = `${(place ? place.lat : SEOUL.lat).toFixed(1)}:${now().getHours()}`;
    if (key === aimKey) return;
    aimKey = key;
    let bestAz = view.az;
    let best = -1;
    for (let az = 0; az < 360; az += 3) {
      let score = 0;
      const seen = new Set();
      sky.constellations.forEach((c) => {
        let n = 0;
        c.stars.forEach((s) => {
          if (s.alt < 10 || s.alt > 75 || s.mag > 3.6) return;
          const daz = Math.abs(wrap(az, s.az));
          if (daz > 42) return;
          score += (4.4 - Math.min(s.mag, 4)) * (1 - daz / 55);
          n++;
        });
        if (n) seen.add(c.id);
      });
      score += seen.size * 8;
      if (score > best) { best = score; bestAz = az; }
    }
    view.az = bestAz;
    view.alt = Number.isFinite(altQ) ? altQ : fitAlt();
  }

  function nearestConstellation(sky, w, h) {
    let best = null;
    let bestD = 1e9;
    sky.constellations.forEach((c) => {
      c.stars.forEach((s) => {
        if (s.alt < -2) return;
        const p = project(s.az, s.alt);
        if (!p) return;
        const dx = p.x - w / 2;
        const dy = p.y - h / 2;
        const d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; best = c; }
      });
    });
    return best;
  }

  // 화면 한가운데 조준 원. 폰·PC 모두 작은 원으로 두고, 이 안의 별자리를 가리킨 것으로 본다.
  function reticleRadius(w, h) {
    return Math.round(Math.max(22, Math.min(30, Math.min(w, h) * 0.068)));
  }

  function distToSegment(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    if (len2 < 1e-6) return Math.hypot(px - ax, py - ay);
    let t = ((px - ax) * dx + (py - ay) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  // 조준점에서 별자리 별·연결선까지의 가장 가까운 거리. 땅 아래이거나 화면 밖이면 큰 값.
  function constellationAimDist(c, cx, cy) {
    let best = 1e9;
    const pts = c.stars.map((s) => {
      if (s.alt < -2) return null;
      return project(s.az, s.alt);
    });
    pts.forEach((p) => {
      if (!p) return;
      best = Math.min(best, Math.hypot(p.x - cx, p.y - cy));
    });
    c.lines.forEach(([a, b]) => {
      const pa = pts[a];
      const pb = pts[b];
      if (!pa || !pb) return;
      best = Math.min(best, distToSegment(cx, cy, pa.x, pa.y, pb.x, pb.y));
    });
    return best;
  }

  // 원 안에 들어온 별자리를 우선하고, 없으면 가까운 별자리를 고른다. 너무 멀면 없음.
  function pickAimedConstellation(sky, w, h) {
    const cx = w / 2;
    const cy = h / 2;
    const r = reticleRadius(w, h);
    const nearLimit = Math.max(r * 3.8, 92);
    let inside = null;
    let insideD = 1e9;
    let nearest = null;
    let nearestD = 1e9;
    sky.constellations.forEach((c) => {
      const visible = c.stars.some((s) => s.alt > 0 && project(s.az, s.alt));
      if (!visible) return;
      const d = constellationAimDist(c, cx, cy);
      if (d < nearestD) { nearestD = d; nearest = c; }
      if (d <= r && d < insideD) { insideD = d; inside = c; }
    });
    let pick = inside || (nearest && nearestD <= nearLimit ? nearest : null);
    if (aimedId && pick) {
      const prev = sky.constellations.find((c) => c.id === aimedId);
      if (prev) {
        const pd = constellationAimDist(prev, cx, cy);
        const hold = inside ? r + 10 : nearLimit;
        const pickD = inside ? insideD : nearestD;
        if (pd <= hold && pd <= pickD + 16) pick = prev;
      }
    }
    aimedId = pick ? pick.id : "";
    return pick;
  }

  function drawReticle(w, h) {
    const cx = w / 2;
    const cy = h / 2;
    const r = reticleRadius(w, h);
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255, 217, 160, .7)";
    ctx.lineWidth = 1.35;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 1.6, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 217, 160, .72)";
    ctx.fill();
    ctx.restore();
    return r;
  }

  function placeAimName(aimed, w, h, r) {
    if (!aimNameEl) return;
    if (!aimed) {
      aimNameEl.hidden = true;
      aimNameEl.textContent = "";
      return;
    }
    const name = aimed.name;
    aimNameEl.hidden = false;
    if (aimNameEl.textContent !== name) aimNameEl.textContent = name;
    const below = h / 2 + r + 8;
    const above = h / 2 - r - 30;
    const statusTop = (() => {
      if (!statusEl || statusEl.hidden) return h;
      const base = stage.getBoundingClientRect();
      return statusEl.getBoundingClientRect().top - base.top;
    })();
    const headingBottom = (() => {
      if (!headingEl) return 0;
      const base = stage.getBoundingClientRect();
      return headingEl.getBoundingClientRect().bottom - base.top + BAND_H + 12;
    })();
    const mid = centroid(aimed);
    const midP = mid ? project(mid.az, mid.alt) : null;
    const findOpen = !!(findEl && !findEl.hidden);
    const guideOpen = !!(guide && !guide.hidden);
    // 찾기 화살표는 원 아래에 그려지므로 이름은 위에 둔다. 안내 카드가 위를 가리면 아래에 둔다.
    let useAbove = findOpen || (midP && midP.y > h / 2 + 8);
    if (guideOpen) useAbove = false;
    if (useAbove && above < headingBottom) useAbove = false;
    if (!useAbove && below + 22 > statusTop - 8 && above > headingBottom) useAbove = true;

    const base = stage.getBoundingClientRect();
    const blockers = [...stage.querySelectorAll(".sky-guide, .sky-card, .sky-places, .sky-banner, .sky-note, .sky-find, .sky-heading, .sky-tools, .sky-status")]
      .filter((el) => !el.hidden && el.getClientRects().length)
      .map((el) => {
        const r = el.getBoundingClientRect();
        return {
          l: r.left - base.left - 4,
          t: r.top - base.top - 4,
          r: r.right - base.left + 4,
          b: r.bottom - base.top + 4
        };
      });
    const nameBox = (top) => {
      const tw = Math.max(aimNameEl.offsetWidth, 72);
      const th = Math.max(aimNameEl.offsetHeight, 22);
      return { l: w / 2 - tw / 2, r: w / 2 + tw / 2, t: top, b: top + th };
    };
    const hits = (top) => {
      const box = nameBox(top);
      if (box.t < 4 || box.b > h - 4) return true;
      return blockers.some((z) => box.l < z.r && box.r > z.l && box.t < z.b && box.b > z.t);
    };
    let top = useAbove ? above : below;
    if (hits(top)) {
      const other = useAbove ? below : above;
      if (!hits(other)) top = other;
      else {
        aimNameEl.hidden = true;
        return;
      }
    }
    aimNameEl.style.top = `${top}px`;
  }

  function centroid(c) {
    let x = 0, y = 0, n = 0;
    // 밝은 별이 하나도 없는 별자리(물고기자리 등)는 더 어두운 별까지 써서 이름표 자리를 잡는다.
    const lim = c.stars.some((s) => s.mag <= 3.2) ? 3.2 : 4.8;
    c.stars.forEach((s) => {
      if (s.mag > lim) return;
      x += Math.cos(s.alt * Math.PI / 180) * Math.sin(s.az * Math.PI / 180);
      y += Math.cos(s.alt * Math.PI / 180) * Math.cos(s.az * Math.PI / 180);
      n++;
    });
    if (!n) {
      const s = c.stars[0];
      return s ? { az: s.az, alt: s.alt } : null;
    }
    const alt = Math.atan2(
      c.stars.reduce((a, s) => a + Math.sin(s.alt * Math.PI / 180), 0) / c.stars.length,
      Math.hypot(x, y) / n
    ) * 180 / Math.PI;
    let az = Math.atan2(x, y) * 180 / Math.PI;
    if (az < 0) az += 360;
    return { az, alt };
  }

  function horizonPoints(w, h) {
    const pts = [];
    const span = 150;
    for (let i = 0; i <= 48; i++) {
      const az = (view.az - span / 2 + (span * i) / 48 + 360) % 360;
      const p = project(az, 0);
      if (!p) continue;
      if (p.y < -h || p.y > h * 2) continue;
      pts.push(p);
    }
    return pts;
  }

  // 배경 별: 실제 밝은 별(js/sky-stars.js, 5등성 이하). "적경(시),적위(도),등급;..." 형식을 한 번만 읽어 둔다.
  const FIELD = (() => {
    const raw = typeof window.SKY_STARS === "string" ? window.SKY_STARS : "";
    return raw ? raw.split(";").map((row) => {
      const [ra, dec, mag] = row.split(",").map(Number);
      return { ra, dec, mag };
    }).filter((s) => Number.isFinite(s.ra) && Number.isFinite(s.dec) && Number.isFinite(s.mag)) : [];
  })();

  function drawField(date, lat, lon) {
    const lst = M.lst(date, lon);
    ctx.fillStyle = "#f4f7fb";
    FIELD.forEach((star) => {
      const body = M.radecToAltAz(star.ra, star.dec, lat, lst);
      if (body.alt < 1) return;
      const p = project(body.az, body.alt);
      if (!p) return;
      // 밝을수록 크고 또렷하게, 어두울수록 작고 흐리게
      ctx.globalAlpha = Math.max(0.2, 0.92 - star.mag * 0.15);
      ctx.beginPath();
      ctx.arc(p.x, p.y, star.mag < 2.5 ? 1.5 : star.mag < 3.5 ? 1.2 : star.mag < 4.5 ? 0.95 : 0.75, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  function drawHorizon(w, h) {
    const pts = horizonPoints(w, h);
    if (pts.length >= 2) {
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, pts[0].y + 8);
      pts.forEach((p, i) => {
        const hill = Math.sin(p.x * 0.011 + view.az * 0.015) * 9 + Math.sin(p.x * 0.027) * 5;
        const tree = i % 11 === 4 ? -18 : i % 17 === 7 ? -12 : 0;
        ctx.lineTo(p.x, p.y + hill + tree);
      });
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = "#0c0f18";
      ctx.fill();
    } else if (view.alt < 5) {
      ctx.fillStyle = "#0c0f18";
      ctx.fillRect(0, 0, w, h);
    }
    [["북", 0], ["동", 90], ["남", 180], ["서", 270]].forEach(([label, az]) => {
      const p = project(az, 2);
      if (!p || !frameLabels) return;
      frameLabels.push({
        text: label, x: p.x, y: p.y - 8, priority: 0.2, align: "center",
        font: "700 16px Pretendard, Apple SD Gothic Neo, Malgun Gothic, sans-serif",
        fill: "#d5dbe8"
      });
    });
    const under = project(view.az, -8);
    if (under && frameLabels) {
      frameLabels.push({
        text: "땅 아래", x: under.x, y: under.y, priority: 0.1, align: "center",
        font: "600 15px Pretendard, Apple SD Gothic Neo, Malgun Gothic, sans-serif",
        fill: "rgba(242, 242, 245, .75)"
      });
    }
  }

  function drawBody(body, label, fill, radius) {
    const p = project(body.az, body.alt);
    if (!p) return;
    ctx.globalAlpha = body.alt < 0 ? 0.35 : 1;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = "700 13px Pretendard, Apple SD Gothic Neo, Malgun Gothic, sans-serif";
    ctx.fillStyle = "#ffd9a0";
    ctx.textAlign = "left";
    if (frameLabels) {
      frameLabels.push({
        text: label, x: p.x + radius + 4, y: p.y + 4, priority: 0.3, align: "left",
        font: "700 13px Pretendard, Apple SD Gothic Neo, Malgun Gothic, sans-serif",
        fill: "#ffd9a0"
      });
    }
    ctx.globalAlpha = 1;
  }

  let frameLabels = null;
  let labelZones = [];

  function uiZones() {
    const base = stage.getBoundingClientRect();
    return [...stage.querySelectorAll(".sky-tools, .sky-heading, .sky-status, .sky-hint, .sky-note, .sky-banner, .sky-find, .sky-card, .sky-guide, .sky-places, .sky-aim-name")]
      .filter((el) => !el.hidden && el.getClientRects().length)
      .map((el) => {
        const r = el.getBoundingClientRect();
        return {
          l: r.left - base.left - 8,
          t: r.top - base.top - 6,
          r: r.right - base.left + 8,
          b: r.bottom - base.top + 6
        };
      })
      .filter((z) => z.r - z.l > 4 && z.b - z.t > 4);
  }

  function paintLabels(items, w, h) {
    const placed = [];
    const inZone = (bx) => labelZones.some((z) => bx.l < z.r && bx.r > z.l && bx.t < z.b && bx.b > z.t);
    items.slice().sort((a, b) => b.priority - a.priority).forEach((item) => {
      ctx.font = item.font;
      ctx.textAlign = item.align || "left";
      const tw = Math.ceil(ctx.measureText(item.text).width);
      const th = 18;
      let x = item.x;
      let y = item.y;
      const clamp = () => {
        if (item.align === "center") x = Math.max(tw / 2 + 8, Math.min(w - tw / 2 - 8, x));
        else x = Math.max(8, Math.min(w - tw - 8, x));
        y = Math.max(th, Math.min(h - 8, y));
      };
      const boxOf = () => {
        const left = item.align === "center" ? x - tw / 2 : x;
        return { l: left, t: y - th, r: left + tw, b: y + 4 };
      };
      const blocked = (bx) => inZone(bx) || placed.some((p) => bx.l < p.r + 4 && bx.r > p.l - 4 && bx.t < p.b + 4 && bx.b > p.t - 4);
      const shifts = [0, 22, 44, -22, -44, 66, -66];
      let box = null;
      let placedOk = false;
      for (const shift of shifts) {
        x = item.x;
        y = item.y + shift;
        clamp();
        box = boxOf();
        if (!blocked(box)) { placedOk = true; break; }
      }
      if (!placedOk) return;
      placed.push(box);
      ctx.lineWidth = item.lineWidth || 4;
      ctx.strokeStyle = "rgba(12, 8, 10, .82)";
      ctx.strokeText(item.text, x, y);
      ctx.fillStyle = item.fill;
      ctx.fillText(item.text, x, y);
    });
  }

  // 위쪽 나침반 띠: 북·동·남·서와 사이 방향. 하늘 높이와 상관없이 늘 같은 자리에 있다.
  const BAND_DY = 28;
  const BAND_H = 24;
  const BAND_SPAN = 140;
  const CARDINAL = { 0: "북", 90: "동", 180: "남", 270: "서" };
  const MIDDLE = { 45: "북동", 135: "남동", 225: "남서", 315: "북서" };
  const BAND_FONT = "Pretendard, Apple SD Gothic Neo, Malgun Gothic, sans-serif";

  function drawCompass(w) {
    if (!headingEl) return;
    const top = headingEl.offsetTop + BAND_DY;
    const bw = Math.min(w - 24, 520);
    const x0 = (w - bw) / 2;
    const pxPerDeg = bw / BAND_SPAN;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "rgba(23, 16, 32, .62)";
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x0, top, bw, BAND_H, 8);
    else ctx.rect(x0, top, bw, BAND_H);
    ctx.fill();
    ctx.clip();
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    const first = Math.floor((view.az - BAND_SPAN / 2) / 15) * 15;
    for (let a = first; a <= view.az + BAND_SPAN / 2 + 15; a += 15) {
      const deg = M.norm360(a);
      const x = w / 2 + (a - view.az) * pxPerDeg;
      // 글자는 띠 안에 통째로 들어올 때만 그린다(반쯤 잘린 글자는 그리지 않는다). 눈금은 가장자리까지 그린다.
      const fits = (text) => {
        const half = ctx.measureText(text).width / 2 + 3;
        return x - half >= x0 && x + half <= x0 + bw;
      };
      if (CARDINAL[deg]) {
        ctx.font = "800 17px " + BAND_FONT;
        ctx.fillStyle = deg === 0 ? "#BCA16F" : "#FAF7EF";
        if (fits(CARDINAL[deg])) ctx.fillText(CARDINAL[deg], x, top + 18);
      } else if (MIDDLE[deg]) {
        ctx.font = "700 12px " + BAND_FONT;
        ctx.fillStyle = "#cfc4d6";
        if (fits(MIDDLE[deg])) ctx.fillText(MIDDLE[deg], x, top + 16);
      } else {
        ctx.fillStyle = "rgba(250, 247, 239, .55)";
        ctx.fillRect(Math.round(x) - 0.5, top + BAND_H - 6, 1, 6);
      }
    }
    ctx.restore();
    // 지금 보는 곳(가운데) 표시
    ctx.fillStyle = "#BCA16F";
    ctx.beginPath();
    ctx.moveTo(w / 2, top + BAND_H + 1);
    ctx.lineTo(w / 2 - 5, top + BAND_H + 8);
    ctx.lineTo(w / 2 + 5, top + BAND_H + 8);
    ctx.closePath();
    ctx.fill();
  }

  function updateHeading() {
    if (!headText) return;
    const az = Math.round(M.norm360(view.az)) % 360;
    const alt = Math.round(view.alt);
    const altText = alt < 0 ? `땅 아래 ${-alt}°` : `높이 ${alt}°`;
    const text = `${SO.dirName8(view.az)} ${az}° · ${altText}`;
    if (headText.textContent !== text) headText.textContent = text;
  }

  function render() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    const date = now();
    const lat = place ? place.lat : SEOUL.lat;
    const lon = place ? place.lon : SEOUL.lon;
    const sky = M.skyNow(date, lat, lon, window.SKY_DATA);
    aimIfNeeded(sky);
    const target = sky.constellations.find((c) => c.id === findId) || null;
    const aimed = pickAimedConstellation(sky, w, h);
    const aimR = reticleRadius(w, h);

    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#171020");
    g.addColorStop(1, "#2c2238");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const labelQueue = [];
    frameLabels = labelQueue;
    if (target && findEl) {
      // 찾기 안내가 켜질 자리를 먼저 잡아, 조준 이름과 화살표가 겹치지 않게 한다.
      findEl.hidden = false;
    }
    placeAimName(aimed, w, h, aimR);
    labelZones = uiZones();
    labelZones.push({
      l: w / 2 - aimR - 10,
      t: h / 2 - aimR - 32,
      r: w / 2 + aimR + 10,
      b: h / 2 + aimR + 32
    });
    drawField(date, lat, lon);
    drawHorizon(w, h);
    sky.constellations.forEach((c) => {
      const hi = target && c.id === target.id && findCentered(target);
      const isAim = !!(aimed && c.id === aimed.id);
      const dim = !!(aimed && !isAim && !hi);
      c.lines.forEach(([a, b]) => {
        const sa = c.stars[a], sb = c.stars[b];
        if (!sa || !sb) return;
        const pa = project(sa.az, sa.alt), pb = project(sb.az, sb.alt);
        if (!pa || !pb) return;
        const under = sa.alt < 0 || sb.alt < 0;
        if (isAim || hi) {
          ctx.globalAlpha = under ? 0.42 : 0.96;
          ctx.strokeStyle = "#f6edd8";
          ctx.lineWidth = 2.25;
        } else if (dim) {
          ctx.globalAlpha = under ? 0.14 : 0.28;
          ctx.strokeStyle = "#9fb0cc";
          ctx.lineWidth = 1.15;
        } else {
          ctx.globalAlpha = under ? 0.28 : 0.6;
          ctx.strokeStyle = "#9fb0cc";
          ctx.lineWidth = 1.35;
        }
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
      c.stars.forEach((s) => {
        const p = project(s.az, s.alt);
        if (!p) return;
        const under = s.alt < 0;
        if (isAim || hi) ctx.globalAlpha = under ? 0.5 : 1;
        else if (dim) ctx.globalAlpha = under ? 0.2 : 0.42;
        else ctx.globalAlpha = under ? 0.38 : 1;
        const rad = Math.max(0.9, 2.7 - s.mag * 0.38) * (isAim || hi ? 1.12 : 1);
        ctx.fillStyle = "#f4f7fb";
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
        ctx.fill();
        if (s.name && s.mag < 2.2 && !under) {
          labelQueue.push({
            text: s.name,
            x: p.x + rad + 4,
            y: p.y - 2,
            priority: (isAim || hi ? 8 : 5) - s.mag,
            align: "left",
            font: "600 12px Pretendard, Apple SD Gothic Neo, Malgun Gothic, sans-serif",
            fill: dim ? "rgba(213, 219, 230, .42)" : "#d5dbe6"
          });
        }
      });
      const mid = centroid(c);
      if (mid && mid.alt > 8) {
        const p = project(mid.az, mid.alt);
        const onScreen = p && p.x > 28 && p.x < w - 28 && p.y > 36 && p.y < h - 36;
        const visibleStars = c.stars.filter((s) => s.alt > 0 && project(s.az, s.alt)).length;
        // 가리킨 별자리 이름은 조준 원 옆에 한 줄로 보여 주므로, 그림 위 이름표는 겹치지 않게 뺀다.
        if (onScreen && visibleStars >= 2 && !isAim) {
          labelQueue.push({
            text: c.name,
            x: p.x,
            y: p.y + 34,
            priority: hi ? 2.4 : 0.4,
            align: "center",
            font: hi
              ? "800 17px Pretendard, Apple SD Gothic Neo, Malgun Gothic, sans-serif"
              : "700 16px Pretendard, Apple SD Gothic Neo, Malgun Gothic, sans-serif",
            fill: dim ? "rgba(241, 230, 207, .38)" : (hi ? "#ffe9b8" : "#f1e6cf"),
            lineWidth: 5
          });
        }
      }
      ctx.globalAlpha = 1;
    });

    paintLabels(labelQueue, w, h);
    frameLabels = null;
    drawReticle(w, h);
    drawBody(sky.sun, "해", "#ffd9a0", 11);
    drawBody(sky.moon, "달", "#f4f1ff", 8);
    drawCompass(w);
    updateHeading();

    const day = sky.sun.alt > -6;
    const focus = target || nearestConstellation(sky, w, h);
    if (banner) {
      if (day && focus && !(guide && !guide.hidden)) {
        banner.hidden = false;
        banner.textContent = `지금은 해 때문에 눈에 안 보이지만, 이 방향에 ${focus.short}자리가 있어요`;
      } else {
        banner.hidden = true;
      }
    }

    if (target) paintFind(target);
    else if (findEl) findEl.hidden = true;

    const clockEl = document.getElementById("skyClock");
    const placeBtn = document.getElementById("skyPlace");
    if (clockEl && placeBtn) {
      clockEl.textContent = clockFmt.format(date);
      placeBtn.textContent = placeName;
    } else if (statusEl) {
      statusEl.textContent = `${clockFmt.format(date)} · ${placeName}`;
    }
  }

  function findCentered(c) {
    const mid = centroid(c);
    if (!mid) return false;
    const daz = Math.abs(wrap(view.az, mid.az));
    const dalt = Math.abs(mid.alt - view.alt);
    return daz < 12 && dalt < 12;
  }

  function paintFind(c) {
    const mid = centroid(c);
    if (!findEl) return;
    findEl.hidden = false;
    if (!mid) { findEl.textContent = `${withObject(c.name)} 찾고 있어요`; return; }
    const daz = wrap(view.az, mid.az);
    const dalt = mid.alt - view.alt;
    if (findCentered(c)) {
      findEl.textContent = `여기 있어요! ${c.name}`;
      return;
    }
    const bits = [`${withObject(c.name)} 찾고 있어요`];
    if (mid.alt < 0) bits.push("지금은 땅 아래예요");
    if (Math.abs(daz) >= 8) bits.push(daz > 0 ? "조금 더 오른쪽" : "조금 더 왼쪽");
    if (Math.abs(dalt) >= 8) bits.push(dalt > 0 ? "조금 더 위로" : "조금 더 아래로");
    findEl.textContent = bits.join(" · ");
    const ang = Math.atan2(-dalt, daz);
    ctx.save();
    ctx.translate(stage.clientWidth / 2, stage.clientHeight / 2);
    ctx.rotate(ang);
    ctx.fillStyle = "#ffd9a0";
    ctx.beginPath();
    ctx.moveTo(54, 0);
    ctx.lineTo(34, 12);
    ctx.lineTo(34, -12);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function hit(x, y) {
    const date = now();
    const lat = place ? place.lat : SEOUL.lat;
    const lon = place ? place.lon : SEOUL.lon;
    const sky = M.skyNow(date, lat, lon, window.SKY_DATA);
    let best = null;
    let bestD = 34 * 34;
    sky.constellations.forEach((c) => {
      c.stars.forEach((s) => {
        const p = project(s.az, s.alt);
        if (!p) return;
        const d = (p.x - x) ** 2 + (p.y - y) ** 2;
        if (d < bestD) { bestD = d; best = c; }
      });
    });
    return best;
  }

  function openCard(c) {
    closeOverlays("card");
    document.getElementById("skyCardName").textContent = c.name;
    document.getElementById("skyCardText").textContent = c.blurb;
    const link = document.getElementById("skyCardLink");
    if (c.story) {
      link.hidden = false;
      link.href = `stories.html#${c.story}`;
    } else link.hidden = true;
    card.hidden = false;
    markDirty();
  }

  function screenAngle() {
    if (window.screen && screen.orientation && typeof screen.orientation.angle === "number") return screen.orientation.angle;
    return typeof window.orientation === "number" ? window.orientation : 0;
  }

  function stopSensors() {
    if (sensorListening) {
      window.removeEventListener("deviceorientationabsolute", onAbs, true);
      window.removeEventListener("deviceorientation", onDev, true);
      sensorListening = false;
    }
    stopTimers.splice(0).forEach(clearTimeout);
    if (sensorTimer) {
      clearTimeout(sensorTimer);
      sensorTimer = null;
    }
    streamMode = null;
    iosOfs = null;
    filter.reset();
    sensorOn = false;
    syncToolStates();
    markDirty();
  }

  const isNum = (x) => typeof x === "number" && !Number.isNaN(x);

  // 폰 뒷면이 향한 방향(전체 alpha·beta·gamma 회전 + 화면 회전 보정) → 떨림 필터 → 화면 방향
  function handleSample(alpha, beta, gamma) {
    const v = SO.vectors(alpha, beta, gamma, screenAngle());
    const r = filter.update(v.back, v.top, performance.now() / 1000);
    view.az = r.az;
    view.alt = Math.max(-10, Math.min(89.5, r.alt));
    sensorOn = true;
    syncToolStates();
    if (sensorNote) sensorNote.hidden = true;
    if (sensorTimer) { clearTimeout(sensorTimer); sensorTimer = null; }
    markDirty();
  }

  function onAbs(e) {
    if (streamMode && streamMode !== "abs") return;
    if (!isNum(e.alpha) || !isNum(e.beta) || !isNum(e.gamma)) return;
    streamMode = "abs";
    handleSample(e.alpha, e.beta, e.gamma);
  }

  function onDev(e) {
    if (streamMode === "abs") return;
    if (!isNum(e.beta) || !isNum(e.gamma)) return;
    const ios = isNum(e.webkitCompassHeading);
    if (!streamMode) {
      if (ios) streamMode = "ios";
      else if (e.absolute === true && !absWait) streamMode = "devabs";
      else return;
    }
    if (streamMode === "devabs" && (e.absolute !== true || !isNum(e.alpha))) return;
    if (streamMode === "ios" && !ios) return;
    let alpha = e.alpha;
    if (streamMode === "ios") {
      // iOS의 alpha는 시작 방향 기준이라 나침반 값(webkitCompassHeading)으로 북쪽 기준을 맞춘다.
      const a0 = isNum(alpha) ? alpha : 0;
      const target = M.norm360(360 - e.webkitCompassHeading - a0);
      const usable = Math.abs(e.beta) < 20 || (e.beta > 60 && e.beta < 120);
      if (iosOfs == null) iosOfs = target;
      else if (usable) iosOfs = M.norm360(iosOfs + (((target - iosOfs + 540) % 360) - 180) * 0.05);
      alpha = M.norm360(a0 + iosOfs);
    }
    handleSample(alpha, e.beta, e.gamma);
  }

  function startListening() {
    if (sensorListening) return;
    streamMode = null;
    absWait = true;
    filter.reset();
    window.addEventListener("deviceorientationabsolute", onAbs, true);
    window.addEventListener("deviceorientation", onDev, true);
    sensorListening = true;
    // 1초 안에 진짜 나침반 신호가 없을 때만 다음 후보로 넘어간다.
    stopTimers.push(setTimeout(() => { absWait = false; }, 1000));
  }

  function showNote(text) {
    if (!sensorNote) {
      if (statusEl) statusEl.textContent = text;
      return;
    }
    sensorNote.textContent = text;
    sensorNote.hidden = false;
    markDirty();
  }

  function showSensorNote() {
    showNote(SENSOR_FAIL);
    sensorOn = false;
    syncToolStates();
  }

  function armSensorWatch() {
    if (sensorTimer) clearTimeout(sensorTimer);
    sensorTimer = setTimeout(() => {
      if (!sensorOn) showSensorNote();
    }, 3000);
  }

  async function enableSensors(fromTap) {
    if (fromTap) showNote("센서를 켜고 있어요…");
    if (typeof DeviceOrientationEvent === "undefined") {
      showSensorNote();
      return;
    }
    try {
      if (typeof DeviceOrientationEvent.requestPermission === "function") {
        const state = await DeviceOrientationEvent.requestPermission();
        if (state !== "granted") {
          showNote(SENSOR_DENY);
          sensorOn = false;
          syncToolStates();
          return;
        }
      }
    } catch (err) {
      showNote(SENSOR_DENY);
      sensorOn = false;
      syncToolStates();
      return;
    }
    startListening();
    if (fromTap) armSensorWatch();
  }

  const needsGesture = typeof DeviceOrientationEvent !== "undefined"
    && typeof DeviceOrientationEvent.requestPermission === "function";
  const phone = matchMedia("(pointer: coarse)").matches;
  if (sensorBtn) sensorBtn.hidden = !phone && !needsGesture;
  syncToolStates();
  if (!needsGesture && window.DeviceOrientationEvent) enableSensors(false);

  sensorBtn?.addEventListener("click", () => {
    if (sensorOn) {
      stopSensors();
      if (sensorNote) sensorNote.hidden = true;
      return;
    }
    closeOverlays(null);
    enableSensors(true);
  });

  const guideKey = "sky-guide-2";
  const hideGuide = () => {
    if (guide) guide.hidden = true;
    try { localStorage.setItem(guideKey, "1"); } catch (err) { /* 다음에 다시 보여 준다 */ }
    markDirty();
  };
  let guideSeen = false;
  try { guideSeen = localStorage.getItem(guideKey) === "1"; } catch (err) { guideSeen = false; }
  if (guide && !guideSeen) guide.hidden = false;
  document.getElementById("skyGuideOk")?.addEventListener("click", hideGuide);
  document.getElementById("skyHelp")?.addEventListener("click", () => {
    if (!guide) return;
    const nextHidden = !guide.hidden;
    closeOverlays("guide");
    guide.hidden = nextHidden;
    markDirty();
  });

  canvas.addEventListener("pointerdown", (e) => {
    if (e.target !== canvas) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, az: view.az, alt: view.alt };
    moved = false;
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag || sensorOn) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (dx * dx + dy * dy > 36) { moved = true; userMoved = true; }
    const deg = fovX() / stage.clientWidth;
    view.az = M.norm360(drag.az - dx * deg);
    view.alt = Math.max(-5, Math.min(85, drag.alt + dy * deg));
    markDirty();
  });
  canvas.addEventListener("pointerup", (e) => {
    if (!moved) {
      const r = canvas.getBoundingClientRect();
      const c = hit(e.clientX - r.left, e.clientY - r.top);
      if (c) openCard(c);
      else {
        if (card) card.hidden = true;
        if (placesEl) placesEl.hidden = true;
        markDirty();
      }
    }
    drag = null;
  });
  document.getElementById("skyCardX")?.addEventListener("click", () => {
    if (card) card.hidden = true;
    markDirty();
  });

  function cityByName(name) {
    return CITIES.find((city) => city.name === name) || null;
  }

  function nearestCity(lat, lon) {
    const inside = lat >= 33 && lat <= 38.8 && lon >= 124.5 && lon <= 132;
    if (!inside) return null;
    let best = null;
    let bestKm = 120;
    CITIES.forEach((city) => {
      const dLat = (city.lat - lat) * Math.PI / 180;
      const dLon = (city.lon - lon) * Math.PI / 180;
      const a = Math.sin(dLat / 2) ** 2
        + Math.cos(lat * Math.PI / 180) * Math.cos(city.lat * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
      const km = 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
      if (km < bestKm) { bestKm = km; best = city; }
    });
    return best;
  }

  function rememberPlace(data) {
    try { localStorage.setItem(PLACE_KEY, JSON.stringify(data)); } catch (err) { /* 이번 화면만 유지 */ }
  }

  function syncCityButtons(activeName) {
    if (!placesEl) return;
    placesEl.querySelectorAll("button").forEach((btn) => {
      btn.setAttribute("aria-pressed", btn.dataset.city === activeName ? "true" : "false");
    });
  }

  function applyCity(name, remember) {
    const city = cityByName(name) || SEOUL;
    place = { lat: city.lat, lon: city.lon };
    placeName = `${city.name} 하늘`;
    geoMode = city.name === "서울" ? "seoul" : "city";
    aimKey = "";
    if (remember) rememberPlace({ name: city.name });
    syncCityButtons(city.name);
    if (placesEl) placesEl.hidden = true;
    syncToolStates();
    markDirty();
  }

  function showPlaces() {
    if (!placesEl) return;
    closeOverlays("places");
    placesEl.hidden = false;
    markDirty();
  }

  try {
    const saved = JSON.parse(localStorage.getItem(PLACE_KEY) || "null");
    if (saved && cityByName(saved.name)) applyCity(saved.name, false);
    else if (saved && saved.kind === "here" && Number.isFinite(saved.lat)) {
      place = { lat: saved.lat, lon: saved.lon };
      placeName = saved.label || "내 위치 하늘";
      geoMode = "here";
      syncCityButtons("");
    }
  } catch (err) { /* 서울로 시작 */ }
  syncToolStates();

  document.getElementById("skyPlace")?.addEventListener("click", () => {
    if (!placesEl) return;
    if (!placesEl.hidden) {
      placesEl.hidden = true;
      markDirty();
      return;
    }
    showPlaces();
  });

  placesEl?.addEventListener("click", (event) => {
    const name = event.target.closest("button")?.dataset.city;
    if (name) applyCity(name, true);
  });

  if (geoBtn) {
    geoBtn.addEventListener("click", () => {
      if (geoMode === "here") {
        applyCity("서울", true);
        if (sensorNote) sensorNote.hidden = true;
        return;
      }
      if (!navigator.geolocation) {
        geoMode = "failed";
        syncToolStates();
        showNote(GEO_FAIL);
        showPlaces();
        return;
      }
      closeOverlays(null);
      geoBtn.disabled = true;
      setButtonLabel(geoBtn, "위치를 찾고 있어요…", "찾는 중");
      navigator.geolocation.getCurrentPosition((pos) => {
        const near = nearestCity(pos.coords.latitude, pos.coords.longitude);
        place = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        placeName = near ? `${near.name} 하늘` : "내 위치 하늘";
        geoMode = "here";
        aimKey = "";
        rememberPlace({ kind: "here", lat: place.lat, lon: place.lon, label: placeName });
        geoBtn.disabled = false;
        syncCityButtons("");
        syncToolStates();
        if (sensorNote) sensorNote.hidden = true;
        markDirty();
      }, () => {
        geoMode = "failed";
        geoBtn.disabled = false;
        syncToolStates();
        showNote(GEO_FAIL);
        showPlaces();
      }, { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 });
    });
  }

  addEventListener("resize", resize);
  resize();
  const loop = () => {
    const d = now();
    const minuteKey = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}-${d.getHours()}-${d.getMinutes()}`;
    if (minuteKey !== lastRenderMinute) {
      lastRenderMinute = minuteKey;
      dirty = true;
    }
    if (dirty) {
      render();
      dirty = false;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
})();
