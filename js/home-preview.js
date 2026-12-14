// 첫 화면 3D 카드. 별 데이터만 쓰고, 카드가 보일 때만 천천히 돌린다.
(() => {
  const card = document.querySelector(".home-3d");
  const canvas = document.querySelector(".home-3d-sky");
  const data = window.SKY_DATA && window.SKY_DATA.constellations;
  if (!card || !canvas || !data) return;
  const ids = ["orion", "taurus", "ursa-major", "cassiopeia", "leo", "scorpius"];
  const groups = ids.map((id) => data[id]).filter(Boolean);
  const FIELD = (() => {
    let seed = 20261214;
    const rnd = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const stars = [];
    for (let i = 0; i < 70; i++) stars.push({ ra: rnd() * 24, dec: rnd() * 110 - 40, mag: rnd() });
    return stars;
  })();
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ctx = canvas.getContext("2d");
  let yaw = -1.45;
  let frame = 0;
  let on = false;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, innerWidth < 768 ? 1 : 1.25);
    const w = canvas.clientWidth || 320;
    const h = canvas.clientHeight || 188;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function place(ra, dec) {
    const a = ra * 15 * Math.PI / 180 + yaw;
    const d = dec * Math.PI / 180;
    return {
      x: Math.cos(d) * Math.sin(a),
      y: Math.sin(d),
      z: Math.cos(d) * Math.cos(a)
    };
  }

  function draw() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    ctx.clearRect(0, 0, w, h);
    const cx = Math.min(w * 0.74, w - h * 0.42);
    const cy = h * 0.52;
    const scale = h * 0.72;
    ctx.fillStyle = "rgba(223, 228, 238, .35)";
    FIELD.forEach((star) => {
      const p = place(star.ra, star.dec);
      if (p.z < 0.05) return;
      ctx.globalAlpha = 0.22 + (1 - star.mag) * 0.15;
      ctx.beginPath();
      ctx.arc(cx + p.x * scale, cy - p.y * scale, 0.7, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    groups.forEach((group) => {
      const pts = group.stars.map((star) => place(star[1], star[2]));
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = "rgba(159, 176, 204, .6)";
      ctx.beginPath();
      group.lines.forEach(([i, j]) => {
        const a = pts[i];
        const b = pts[j];
        if (!a || !b || a.z < 0.02 || b.z < 0.02) return;
        ctx.moveTo(cx + a.x * scale, cy - a.y * scale);
        ctx.lineTo(cx + b.x * scale, cy - b.y * scale);
      });
      ctx.stroke();
      pts.forEach((p, i) => {
        if (!p || p.z < 0.02) return;
        const mag = group.stars[i][3];
        ctx.fillStyle = "#f4f7fb";
        ctx.beginPath();
        ctx.arc(cx + p.x * scale, cy - p.y * scale, Math.max(1.3, 3.1 - mag * 0.4), 0, Math.PI * 2);
        ctx.fill();
      });
    });
  }

  function tick() {
    frame = 0;
    if (!on) return;
    if (!reduce) yaw += 0.0045;
    draw();
    if (!reduce) frame = requestAnimationFrame(tick);
  }

  function start() {
    if (on) return;
    on = true;
    resize();
    tick();
  }

  function stop() {
    on = false;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }

  const watch = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) start();
    else stop();
  }, { rootMargin: "60px" });
  watch.observe(card);
  addEventListener("resize", () => { if (on) { resize(); draw(); } });
})();
