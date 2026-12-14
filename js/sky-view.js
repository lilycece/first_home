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
  const camBtn = document.getElementById("camBtn");
  const video = document.getElementById("skyCam");
  const stage = document.getElementById("skyStage");
  if (!canvas || !stage) return;

  const SEOUL = { lat: 37.5665, lon: 126.9780 };
  const findId = (params.get("find") || "").toLowerCase();
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const azQ = parseFloat(params.get("az"));
  const altQ = parseFloat(params.get("alt"));

  let place = null;
  let fallback = false;
  let geoSettled = false;
  let sensorOn = false;
  let camOn = false;
  let stream = null;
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

  const FOV_X = 96;

  function project(az, alt) {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    return M.project(az, alt, view, w, h, FOV_X);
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
    view.alt = Number.isFinite(altQ) ? altQ : 40;
  }

  function starColor(star) {
    if (star.color === "red") return "#ff9a6b";
    if (star.color === "orange") return "#ffb86b";
    if (star.color === "blue") return "#a8c8ff";
    if (star.color === "white") return "#fff6d8";
    return "#ffe9a8";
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

  function drawHorizon(w, h) {
    const pts = horizonPoints(w, h);
    if (pts.length >= 2) {
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(pts[0].x, pts[0].y);
      pts.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.lineTo(w, h);
      ctx.closePath();
      const top = Math.min(...pts.map((p) => p.y));
      const gnd = ctx.createLinearGradient(0, top, 0, h);
      gnd.addColorStop(0, "rgba(74, 56, 48, .42)");
      gnd.addColorStop(1, "rgba(32, 22, 20, .78)");
      ctx.fillStyle = gnd;
      ctx.fill();
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.strokeStyle = "rgba(255, 233, 168, .95)";
      ctx.lineWidth = 2.5;
      ctx.stroke();
    } else if (view.alt < 5) {
      ctx.fillStyle = "rgba(32, 22, 20, .78)";
      ctx.fillRect(0, 0, w, h);
    }
    ctx.font = "700 16px Pretendard, Apple SD Gothic Neo, Malgun Gothic, sans-serif";
    ctx.textAlign = "center";
    [["북", 0], ["동", 90], ["남", 180], ["서", 270]].forEach(([label, az]) => {
      const p = project(az, 2);
      if (!p || p.x < 14 || p.x > w - 14 || p.y < 16 || p.y > h - 16) return;
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(12, 8, 10, .8)";
      ctx.strokeText(label, p.x, p.y - 8);
      ctx.fillStyle = "#ffe9a8";
      ctx.fillText(label, p.x, p.y - 8);
    });
    const under = project(view.az, -8);
    if (under && under.y > 36 && under.y < h - 90) {
      ctx.fillStyle = "rgba(242, 242, 245, .75)";
      ctx.font = "600 15px Pretendard, Apple SD Gothic Neo, Malgun Gothic, sans-serif";
      ctx.fillText("땅 아래", under.x, under.y);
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
    ctx.fillStyle = "#ffe9a8";
    ctx.textAlign = "left";
    ctx.fillText(label, p.x + radius + 4, p.y + 4);
    ctx.globalAlpha = 1;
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

    if (!camOn) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#1a1428");
      g.addColorStop(1, "#120e10");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.clearRect(0, 0, w, h);
    }

    drawHorizon(w, h);

    sky.constellations.forEach((c) => {
      const hi = target && c.id === target.id && findCentered(target);
      c.lines.forEach(([a, b]) => {
        const sa = c.stars[a], sb = c.stars[b];
        if (!sa || !sb) return;
        const pa = project(sa.az, sa.alt), pb = project(sb.az, sb.alt);
        if (!pa || !pb) return;
        const under = sa.alt < 0 || sb.alt < 0;
        ctx.globalAlpha = under ? 0.32 : 1;
        ctx.strokeStyle = hi ? "#ffe9a8" : "#e4d6ff";
        ctx.lineWidth = hi ? 3.4 : 2.4;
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
        const rad = Math.max(2.8, 6.4 - s.mag * 0.9);
        ctx.fillStyle = starColor(s);
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
        ctx.fill();
        if (s.name && s.mag < 2.2 && !under) {
          ctx.font = "700 15px Pretendard, Apple SD Gothic Neo, Malgun Gothic, sans-serif";
          ctx.textAlign = "left";
          ctx.lineWidth = 4;
          ctx.strokeStyle = "rgba(12, 8, 10, .82)";
          ctx.strokeText(s.name, p.x + rad + 4, p.y - 2);
          ctx.fillStyle = "#fff6d8";
          ctx.fillText(s.name, p.x + rad + 4, p.y - 2);
        }
      });
      const mid = centroid(c);
      if (mid && mid.alt > 8) {
        const p = project(mid.az, mid.alt);
        const onScreen = p && p.x > 28 && p.x < w - 28 && p.y > 36 && p.y < h - 36;
        const visibleStars = c.stars.filter((s) => s.alt > 0 && project(s.az, s.alt)).length;
        if (onScreen && visibleStars >= 2) {
          ctx.globalAlpha = 1;
          ctx.font = "700 17px Pretendard, Apple SD Gothic Neo, Malgun Gothic, sans-serif";
          ctx.textAlign = "center";
          ctx.lineWidth = 5;
          ctx.strokeStyle = "rgba(12, 8, 10, .88)";
          ctx.strokeText(c.name, p.x, p.y + 34);
          ctx.fillStyle = "#ffe9a8";
          ctx.fillText(c.name, p.x, p.y + 34);
        }
      }
      ctx.globalAlpha = 1;
    });

    drawBody(sky.sun, "해", "#ffe9a8", 11);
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

    const where = fallback || !place
      ? "위치를 못 찾아 서울 하늘로 보여 줘요"
      : "지금 서 있는 곳의 하늘이에요";
    const pending = !geoSettled ? "위치를 찾고 있어요…" : where;
    statusEl.textContent = `${clockFmt.format(date)} · ${pending}`;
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
    ctx.fillStyle = "#ffe9a8";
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
    } else if (e.absolute === true && typeof e.alpha === "number") {
      heading = (360 - e.alpha) % 360;
    }
    if (heading == null || typeof e.beta !== "number") return;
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
  }

  async function enableSensors() {
    try {
      if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
        const state = await DeviceOrientationEvent.requestPermission();
        if (state !== "granted") return;
      }
    } catch (err) {
      return;
    }
    window.addEventListener("deviceorientationabsolute", onOrient, true);
    window.addEventListener("deviceorientation", onOrient, true);
  }

  const needsGesture = typeof DeviceOrientationEvent !== "undefined"
    && typeof DeviceOrientationEvent.requestPermission === "function";
  const phone = matchMedia("(pointer: coarse)").matches;
  // 아이폰은 버튼을 눌러야 권한이 열린다. 갤럭시는 먼저 듣고, 방향이 오면 버튼을 숨긴다.
  sensorBtn.hidden = !phone && !needsGesture;
  if (!needsGesture && window.DeviceOrientationEvent) enableSensors();

  sensorBtn.addEventListener("click", enableSensors);
  camBtn.addEventListener("click", async () => {
    if (camOn && stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
      video.srcObject = null;
      video.hidden = true;
      camOn = false;
      camBtn.setAttribute("aria-pressed", "false");
      camBtn.textContent = "카메라 겨지기";
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      statusEl.textContent = "이 폰에서는 카메라를 쓸 수 없어요";
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" } }
      });
      video.srcObject = stream;
      video.hidden = false;
      await video.play();
      camOn = true;
      camBtn.setAttribute("aria-pressed", "true");
      camBtn.textContent = "카메라 끄기";
    } catch (err) {
      statusEl.textContent = "카메라를 켜지 못했어요. 별만 봐도 괜찮아요";
    }
  });

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, az: view.az, alt: view.alt };
    moved = false;
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag || sensorOn) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (dx * dx + dy * dy > 36) { moved = true; userMoved = true; }
    const deg = FOV_X / stage.clientWidth;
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

  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition((pos) => {
      place = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      fallback = false;
      geoSettled = true;
    }, () => {
      place = { ...SEOUL };
      fallback = true;
      geoSettled = true;
    }, { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 });
  } else {
    place = { ...SEOUL };
    fallback = true;
    geoSettled = true;
  }

  addEventListener("resize", resize);
  resize();
  const loop = () => { render(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
})();
