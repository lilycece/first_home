// 폰으로 하늘 보기 화면. 계산은 js/sky-math.js.
(function () {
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
  const stage = document.getElementById("skyStage");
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
  const PICK_CITIES = ["서울", "부산", "대구", "광주", "대전", "제주"];
  const PLACE_KEY = "sky-place";
  const SENSOR_FAIL = "방향 센서를 쓸 수 없어요. 화면을 끌어 둘러보세요.";
  const SENSOR_DENY = "센서 권한이 없어요. 화면을 끌어 둘러보세요.";
  const GEO_FAIL = "위치를 가져오지 못했어요. 서울 하늘로 보여 드릴게요.";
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
  let smoothAz = null;
  let smoothAlt = null;
  const view = {
    az: Number.isFinite(azQ) ? azQ : 180,
    alt: Number.isFinite(altQ) ? altQ : 40
  };
  let drag = null;
  let moved = false;
  let userMoved = false;
  let aimKey = "";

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

  const wrap = (a, b) => {
    let d = ((b - a + 540) % 360) - 180;
    return d;
  };
  const smoothAngle = (prev, next, k) => (prev + wrap(prev, next) * k + 360) % 360;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const r = stage.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
    canvas.style.width = r.width + "px";
    canvas.style.height = r.height + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function fovX() {
    const w = stage.clientWidth || 1;
    const h = stage.clientHeight || 1;
    // 폰은 가로 약 70°. 넓은 화면은 세로로 약 96°를 보여, 황소 하나만 화면을 채우지 않는다.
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

  // 세로 화면은 세로 시야가 넓어 땅 아래가 반을 차지한다. 지평선이 아래쪽에 오도록 고도를 올린다.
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

  // 센서 전·데스크톱: 지평선 위 별이 가장 많은 방위를 화면 중앙(고도 약 40°)에 둔다.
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

  function starColor(star) {
    if (star.color === "red") return "#ff9a6b";
    if (star.color === "orange") return "#ffb86b";
    if (star.color === "blue") return "#a8c8ff";
    if (star.color === "white") return "#ffe6c2";
    return "#ffd9a0";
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

  function centroid(c) {
    let x = 0, y = 0, n = 0;
    c.stars.forEach((s) => {
      if (s.mag > 3.2) return;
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

  const FIELD = (() => {
    let seed = 20261214;
    const rnd = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const stars = [];
    for (let i = 0; i < 240; i++) {
      stars.push({ ra: rnd() * 24, dec: rnd() * 120 - 45, mag: 4.4 + rnd() * 2 });
    }
    return stars;
  })();

  function drawField(date, lat, lon) {
    const lst = M.lst(date, lon);
    ctx.fillStyle = "#f4f7fb";
    FIELD.forEach((star) => {
      const body = M.radecToAltAz(star.ra, star.dec, lat, lst);
      if (body.alt < 1) return;
      const p = project(body.az, body.alt);
      if (!p) return;
      ctx.globalAlpha = Math.max(0.12, 0.55 - star.mag * 0.07);
      ctx.beginPath();
      ctx.arc(p.x, p.y, star.mag < 5 ? 0.9 : 0.6, 0, Math.PI * 2);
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
    return [...stage.querySelectorAll(".sky-tools, .sky-status, .sky-hint, .sky-note, .sky-banner, .sky-find, .sky-card, .sky-guide, .sky-places")]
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

  const FIGURES = [
    // 올린 팔 어깨=베텔게우스, 방패 어깨=벨라트릭스, 왼쪽 발=리겔
    { id: "orion", src: "images/figures/orion.webp", anchors: [[0, 495, 345], [1, 245, 915], [2, 300, 380]] },
    // 눈=알데바란, 오른쪽 뿔 끝=엘나스, 왼쪽 뿔 끝=제타
    { id: "taurus", src: "images/figures/taurus.webp", anchors: [[0, 175, 400], [1, 325, 275], [2, 120, 275]] },
    // 코=에니프, 날개 뿌리=셰아트, 몸=마르카브
    { id: "pegasus", src: "images/figures/pegasus.webp", anchors: [[4, 690, 400], [1, 420, 430], [0, 480, 560]] },
    // 오른쪽 머리=카스토르, 왼쪽 머리=폴룩스, 왼쪽 발=알헤나
    { id: "gemini", src: "images/figures/gemini.webp", anchors: [[0, 500, 185], [5, 250, 900], [1, 280, 180]] }
  ];
  const figureImgs = new Map();
  let figuresOn = true;
  try { figuresOn = localStorage.getItem("sky-figures") !== "0"; } catch (err) { figuresOn = true; }

  function figureImage(src) {
    let img = figureImgs.get(src);
    if (!img) {
      img = new Image();
      img.decoding = "async";
      img.src = src;
      figureImgs.set(src, img);
    }
    return img;
  }

  function paintFigure(img, pts) {
    const [a, b, c] = pts;
    const ix = b.ix - a.ix, iy = b.iy - a.iy, il = Math.hypot(ix, iy);
    const sx = b.sx - a.sx, sy = b.sy - a.sy, sl = Math.hypot(sx, sy);
    if (il < 8 || sl < 12) return;
    const scale = sl / il;
    const iux = ix / il, iuy = iy / il, ipx = -iy / il, ipy = ix / il;
    let flip = 1;
    if (c) {
      const ic = ix * (c.iy - a.iy) - iy * (c.ix - a.ix);
      const sc = sx * (c.sy - a.sy) - sy * (c.sx - a.sx);
      if (ic * sc < 0) flip = -1;
    }
    const sux = sx / sl, suy = sy / sl, spx = -suy * flip, spy = sux * flip;
    const A = scale * (iux * sux + ipx * spx);
    const C = scale * (iuy * sux + ipy * spx);
    const B = scale * (iux * suy + ipx * spy);
    const D = scale * (iuy * suy + ipy * spy);
    const e = a.sx - A * a.ix - C * a.iy;
    const f = a.sy - B * a.ix - D * a.iy;
    if (c) {
      const err = Math.hypot(A * c.ix + C * c.iy + e - c.sx, B * c.ix + D * c.iy + f - c.sy);
      const reach = Math.hypot(c.sx - a.sx, c.sy - a.sy);
      if (reach > 8 && err / reach > 1.15) return;
    }
    if ((sl / il) * img.naturalHeight > (stage.clientHeight || 1) * 2.2) return;
    ctx.save();
    ctx.globalAlpha = 0.3;
    ctx.globalCompositeOperation = "source-over";
    ctx.transform(A, B, C, D, e, f);
    ctx.drawImage(img, 0, 0);
    ctx.restore();
  }

  function drawFigures(sky) {
    if (!figuresOn) return;
    FIGURES.forEach((fig) => {
      const group = sky.constellations.find((item) => item.id === fig.id);
      if (!group) return;
      const img = figureImage(fig.src);
      if (!img.complete || !img.naturalWidth) return;
      const pts = fig.anchors.map(([index, ix, iy]) => {
        const star = group.stars[index];
        if (!star) return null;
        const p = project(star.az, star.alt);
        if (!p) return null;
        return { ix, iy, sx: p.x, sy: p.y, alt: star.alt };
      });
      if (pts.some((p) => !p) || pts.filter((p) => p.alt > -4).length < 2) return;
      paintFigure(img, pts);
    });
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

    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#131a2a");
    g.addColorStop(1, "#252c40");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const labelQueue = [];
    frameLabels = labelQueue;
    labelZones = uiZones();
    drawField(date, lat, lon);
    drawHorizon(w, h);
    drawFigures(sky);
    sky.constellations.forEach((c) => {
      const hi = target && c.id === target.id && findCentered(target);
      c.lines.forEach(([a, b]) => {
        const sa = c.stars[a], sb = c.stars[b];
        if (!sa || !sb) return;
        const pa = project(sa.az, sa.alt), pb = project(sb.az, sb.alt);
        if (!pa || !pb) return;
        const under = sa.alt < 0 || sb.alt < 0;
        ctx.globalAlpha = under ? 0.28 : 0.6;
        ctx.strokeStyle = hi ? "#f1e6cf" : "#9fb0cc";
        ctx.lineWidth = hi ? 2.1 : 1.35;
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
        ctx.globalAlpha = under ? 0.38 : 1;
        const rad = Math.max(0.9, 2.7 - s.mag * 0.38);
        ctx.fillStyle = "#f4f7fb";
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
        ctx.fill();
        if (s.name && s.mag < 2.2 && !under) {
          labelQueue.push({
            text: s.name,
            x: p.x + rad + 4,
            y: p.y - 2,
            priority: 5 - s.mag,
            align: "left",
            font: "600 12px Pretendard, Apple SD Gothic Neo, Malgun Gothic, sans-serif",
            fill: "#d5dbe6"
          });
        }
      });
      const mid = centroid(c);
      if (mid && mid.alt > 8) {
        const p = project(mid.az, mid.alt);
        const onScreen = p && p.x > 28 && p.x < w - 28 && p.y > 36 && p.y < h - 36;
        const visibleStars = c.stars.filter((s) => s.alt > 0 && project(s.az, s.alt)).length;
        if (onScreen && visibleStars >= 2) {
          labelQueue.push({
            text: c.name,
            x: p.x,
            y: p.y + 34,
            priority: 0.4,
            align: "center",
            font: "700 16px Pretendard, Apple SD Gothic Neo, Malgun Gothic, sans-serif",
            fill: "#f1e6cf",
            lineWidth: 5
          });
        }
      }
      ctx.globalAlpha = 1;
    });

    paintLabels(labelQueue, w, h);
    frameLabels = null;
    drawBody(sky.sun, "해", "#ffd9a0", 11);
    drawBody(sky.moon, "달", "#f4f1ff", 8);

    const day = sky.sun.alt > -6;
    const focus = target || nearestConstellation(sky, w, h);
    if (day && focus) {
      banner.hidden = false;
      banner.textContent = `지금은 해 때문에 눈에 안 보이지만, 이 방향에 ${focus.short}자리가 있어요`;
    } else {
      banner.hidden = true;
    }

    if (target) paintFind(target);
    else findEl.hidden = true;

    const clockEl = document.getElementById("skyClock");
    const placeBtn = document.getElementById("skyPlace");
    if (clockEl && placeBtn) {
      clockEl.textContent = clockFmt.format(date);
      placeBtn.textContent = placeName;
    } else {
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
    document.getElementById("skyCardName").textContent = c.name;
    document.getElementById("skyCardText").textContent = c.blurb;
    const link = document.getElementById("skyCardLink");
    if (c.story) {
      link.hidden = false;
      link.href = `stories.html#${c.story}`;
    } else link.hidden = true;
    card.hidden = false;
  }

  function onOrient(e) {
    let heading = null;
    if (typeof e.webkitCompassHeading === "number" && !Number.isNaN(e.webkitCompassHeading)) {
      heading = e.webkitCompassHeading;
    } else if (typeof e.alpha === "number" && !Number.isNaN(e.alpha)) {
      heading = (360 - e.alpha) % 360;
    }
    if (heading == null || typeof e.beta !== "number" || Number.isNaN(e.beta)) return;
    const alt = Math.max(-5, Math.min(88, 90 - e.beta));
    const k = reduce ? 1 : 0.18;
    if (smoothAz == null) { smoothAz = heading; smoothAlt = alt; }
    else {
      smoothAz = smoothAngle(smoothAz, heading, k);
      smoothAlt = smoothAlt + (alt - smoothAlt) * k;
    }
    view.az = smoothAz;
    view.alt = smoothAlt;
    sensorOn = true;
    sensorBtn.hidden = true;
    if (sensorNote) sensorNote.hidden = true;
    if (sensorTimer) { clearTimeout(sensorTimer); sensorTimer = null; }
  }

  function showNote(text) {
    if (!sensorNote) {
      statusEl.textContent = text;
      return;
    }
    sensorNote.textContent = text;
    sensorNote.hidden = false;
  }

  function showSensorNote() {
    showNote(SENSOR_FAIL);
    sensorBtn.hidden = false;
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
          sensorBtn.hidden = false;
          return;
        }
      }
    } catch (err) {
      showNote(SENSOR_DENY);
      sensorBtn.hidden = false;
      return;
    }
    if (!sensorListening) {
      window.addEventListener("deviceorientationabsolute", onOrient, true);
      window.addEventListener("deviceorientation", onOrient, true);
      sensorListening = true;
    }
    if (fromTap) armSensorWatch();
  }

  const needsGesture = typeof DeviceOrientationEvent !== "undefined"
    && typeof DeviceOrientationEvent.requestPermission === "function";
  const phone = matchMedia("(pointer: coarse)").matches;
  // 아이폰은 버튼을 눌러야 권한이 열린다. 갤럭시는 먼저 듣고, 방향이 오면 버튼을 숨긴다.
  sensorBtn.hidden = !phone && !needsGesture;
  if (!needsGesture && window.DeviceOrientationEvent) enableSensors();

  sensorBtn.addEventListener("click", () => enableSensors(true));
  const figBtn = document.getElementById("figBtn");
  if (figBtn) {
    figBtn.setAttribute("aria-pressed", figuresOn ? "true" : "false");
    figBtn.addEventListener("click", () => {
      figuresOn = !figuresOn;
      figBtn.setAttribute("aria-pressed", figuresOn ? "true" : "false");
      try { localStorage.setItem("sky-figures", figuresOn ? "1" : "0"); } catch (err) { /* 이번 화면만 바꾼다 */ }
    });
  }

  const guide = document.getElementById("skyGuide");
  const guideKey = "sky-guide";
  const hideGuide = () => {
    if (guide) guide.hidden = true;
    try { localStorage.setItem(guideKey, "1"); } catch (err) { /* 다음에 다시 보여 준다 */ }
  };
  let guideSeen = false;
  try { guideSeen = localStorage.getItem(guideKey) === "1"; } catch (err) { guideSeen = false; }
  if (guide && !guideSeen) guide.hidden = false;
  document.getElementById("skyGuideOk")?.addEventListener("click", hideGuide);
  document.getElementById("skyHelp")?.addEventListener("click", () => {
    if (guide) guide.hidden = false;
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
  });
  canvas.addEventListener("pointerup", (e) => {
    if (!moved) {
      const r = canvas.getBoundingClientRect();
      const c = hit(e.clientX - r.left, e.clientY - r.top);
      if (c) openCard(c);
      else card.hidden = true;
    }
    drag = null;
  });
  document.getElementById("skyCardX").addEventListener("click", () => { card.hidden = true; });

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

  function applyCity(name, remember) {
    const city = cityByName(name) || SEOUL;
    place = { lat: city.lat, lon: city.lon };
    placeName = `${city.name} 하늘`;
    geoMode = "city";
    if (remember) rememberPlace({ name: city.name });
    const places = document.getElementById("skyPlaces");
    if (places) {
      places.hidden = true;
      places.querySelectorAll("button").forEach((btn) => {
        btn.setAttribute("aria-pressed", btn.dataset.city === city.name ? "true" : "false");
      });
    }
  }

  function showPlaces() {
    const places = document.getElementById("skyPlaces");
    if (places) places.hidden = false;
  }

  try {
    const saved = JSON.parse(localStorage.getItem(PLACE_KEY) || "null");
    if (saved && cityByName(saved.name)) applyCity(saved.name, false);
    else if (saved && saved.kind === "here" && Number.isFinite(saved.lat)) {
      place = { lat: saved.lat, lon: saved.lon };
      placeName = saved.label || "내 위치 하늘";
      geoMode = "here";
    }
  } catch (err) { /* 서울로 시작 */ }

  document.getElementById("skyPlace")?.addEventListener("click", showPlaces);
  document.getElementById("skyPlaces")?.addEventListener("click", (event) => {
    const name = event.target.closest("button")?.dataset.city;
    if (name) applyCity(name, true);
  });

  if (geoBtn) {
    geoBtn.addEventListener("click", () => {
      if (!navigator.geolocation) {
        geoMode = "failed";
        showNote(GEO_FAIL);
        showPlaces();
        return;
      }
      geoBtn.disabled = true;
      const geoLong = geoBtn.querySelector(".sky-long");
      const geoShort = geoBtn.querySelector(".sky-short");
      if (geoLong && geoShort) { geoLong.textContent = "위치를 찾고 있어요…"; geoShort.textContent = "찾는 중"; }
      else geoBtn.textContent = "위치를 찾고 있어요…";
      navigator.geolocation.getCurrentPosition((pos) => {
        const near = nearestCity(pos.coords.latitude, pos.coords.longitude);
        place = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        placeName = near ? `${near.name} 하늘` : "내 위치 하늘";
        geoMode = "here";
        rememberPlace({ kind: "here", lat: place.lat, lon: place.lon, label: placeName });
        geoBtn.hidden = true;
      }, () => {
        geoMode = "failed";
        geoBtn.disabled = false;
        showNote(GEO_FAIL);
        showPlaces();
        const backLong = geoBtn.querySelector(".sky-long");
        const backShort = geoBtn.querySelector(".sky-short");
        if (backLong && backShort) { backLong.textContent = "내 위치 하늘로 보기"; backShort.textContent = "내 위치"; }
        else geoBtn.textContent = "내 위치 하늘로 보기";
      }, { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 });
    });
  }

  addEventListener("resize", resize);
  resize();
  const loop = () => { render(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
})();
