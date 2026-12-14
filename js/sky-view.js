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
    az: Number.isFinite(azQ) ? azQ : 140,
    alt: Number.isFinite(altQ) ? altQ : 32
  };
  let drag = null;
  let moved = false;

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

  function project(az, alt) {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    return M.project(az, alt, view, w, h, 64);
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

  function drawHorizon(w, h) {
    ctx.beginPath();
    let started = false;
    for (let i = 0; i <= 24; i++) {
      const az = view.az - 80 + (160 * i) / 24;
      const p = project((az + 360) % 360, 0);
      if (!p) { started = false; continue; }
      if (!started) { ctx.moveTo(p.x, p.y); started = true; }
      else ctx.lineTo(p.x, p.y);
    }
    ctx.strokeStyle = "rgba(255, 233, 168, .35)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
    const below = project(view.az, Math.min(-8, view.alt - 18));
    if (below && view.alt < 22 && below.y < h - 110) {
      ctx.fillStyle = "rgba(203, 189, 189, .85)";
      ctx.font = "600 14px Pretendard, Apple SD Gothic Neo, Malgun Gothic, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("땅 아래", below.x, Math.min(h - 28, below.y));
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
        ctx.globalAlpha = under ? 0.28 : (hi ? 1 : 0.75);
        ctx.strokeStyle = hi ? "#ffe9a8" : "rgba(201, 182, 255, .9)";
        ctx.lineWidth = hi ? 2.4 : 1.3;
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
        ctx.globalAlpha = under ? 0.3 : 1;
        const rad = Math.max(1.4, 3.4 - s.mag * 0.55);
        ctx.fillStyle = starColor(s);
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
        ctx.fill();
        if (s.name && s.mag < 1.6 && !under) {
          ctx.font = "12px Pretendard, Apple SD Gothic Neo, Malgun Gothic, sans-serif";
          ctx.fillStyle = "rgba(242, 242, 245, .8)";
          ctx.textAlign = "left";
          ctx.fillText(s.name, p.x + rad + 3, p.y - rad);
        }
      });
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
    if (dx * dx + dy * dy > 36) moved = true;
    const deg = 64 / stage.clientHeight;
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
