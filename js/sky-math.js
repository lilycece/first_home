// 폰으로 하늘 보기: 시간·위치에서 고도·방위각을 구하고, 밝은 별 목록을 붙인다.
// 적경은 시간(h), 적위·위도·경도·고도·방위각은 도. 방위각 0은 북쪽, 동쪽은 90.
(function (root) {
  const DEG = Math.PI / 180;

  const norm360 = (x) => ((x % 360) + 360) % 360;

  const julianDate = (date) => date.getTime() / 86400000 + 2440587.5;

  // 그리니치 평균 항성시 (도). Meeus.
  const gmst = (date) => {
    const d = julianDate(date) - 2451545.0;
    return norm360(280.46061837 + 360.98564736629 * d);
  };

  // 지방 항성시 (도). 경도는 동경이 양수.
  const lst = (date, lonDeg) => norm360(gmst(date) + lonDeg);

  // 적경·적위 → 고도·방위각. 시간각이 음수면 자오선의 동쪽.
  function radecToAltAz(raHours, decDeg, latDeg, lstDeg) {
    const ha = (lstDeg - raHours * 15) * DEG;
    const dec = decDeg * DEG;
    const lat = latDeg * DEG;
    const sinAlt = Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(lat) * Math.cos(ha);
    const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
    const cosAlt = Math.cos(alt);
    if (Math.abs(cosAlt) < 1e-6) return { alt: alt / DEG, az: 0 };
    const sinAz = -Math.cos(dec) * Math.sin(ha) / cosAlt;
    const cosAz = (Math.sin(dec) - Math.sin(alt) * Math.sin(lat)) / (cosAlt * Math.cos(lat));
    return { alt: alt / DEG, az: norm360(Math.atan2(sinAz, cosAz) / DEG) };
  }

  // 태양 적경(시간)·적위(도). Paul Schlyter 근사.
  function sunRaDec(date) {
    const d = julianDate(date) - 2451543.5;
    const M = norm360(356.0470 + 0.9856002585 * d) * DEG;
    const w = norm360(282.9404 + 4.70935e-5 * d) * DEG;
    const e = 0.016709 - 1.151e-9 * d;
    const E = M + e * Math.sin(M) * (1 + e * Math.cos(M));
    const xv = Math.cos(E) - e;
    const yv = Math.sqrt(1 - e * e) * Math.sin(E);
    const lon = Math.atan2(yv, xv) + w;
    const obl = (23.4393 - 3.563e-7 * d) * DEG;
    let ra = Math.atan2(Math.sin(lon) * Math.cos(obl), Math.cos(lon)) / DEG / 15;
    if (ra < 0) ra += 24;
    const dec = Math.asin(Math.sin(obl) * Math.sin(lon)) / DEG;
    return { ra, dec };
  }

  // 달 적경(시간)·적위(도). 섭동을 포함한 Schlyter 근사.
  function moonRaDec(date) {
    const d = julianDate(date) - 2451543.5;
    const N = norm360(125.1228 - 0.0529538083 * d) * DEG;
    const i = 5.1454 * DEG;
    const w = norm360(318.0634 + 0.1643573223 * d) * DEG;
    const e = 0.0549;
    const M = norm360(115.3654 + 13.0649929509 * d) * DEG;
    const E = M + e * Math.sin(M) * (1 + e * Math.cos(M));
    const xv = 60.2666 * (Math.cos(E) - e);
    const yv = 60.2666 * Math.sqrt(1 - e * e) * Math.sin(E);
    const v = Math.atan2(yv, xv);
    const r = Math.hypot(xv, yv);
    const xh = r * (Math.cos(N) * Math.cos(v + w) - Math.sin(N) * Math.sin(v + w) * Math.cos(i));
    const yh = r * (Math.sin(N) * Math.cos(v + w) + Math.cos(N) * Math.sin(v + w) * Math.cos(i));
    const zh = r * (Math.sin(v + w) * Math.sin(i));
    let lon = Math.atan2(yh, xh);
    let lat = Math.atan2(zh, Math.hypot(xh, yh));
    const Ls = norm360(282.9404 + 4.70935e-5 * d + 356.0470 + 0.9856002585 * d) * DEG;
    const Ms = norm360(356.0470 + 0.9856002585 * d) * DEG;
    const Lm = N + w + M;
    const D = Lm - Ls;
    const F = Lm - N;
    lon += DEG * (-1.274 * Math.sin(M - 2 * D) + 0.658 * Math.sin(2 * D) - 0.186 * Math.sin(Ms)
      - 0.059 * Math.sin(2 * M - 2 * D) - 0.057 * Math.sin(M - 2 * D + Ms) + 0.053 * Math.sin(M + 2 * D)
      + 0.046 * Math.sin(2 * D - Ms) + 0.041 * Math.sin(M - Ms) - 0.035 * Math.sin(D)
      - 0.031 * Math.sin(M + Ms) - 0.015 * Math.sin(2 * F - 2 * D) + 0.011 * Math.sin(M - 4 * D));
    lat += DEG * (-0.173 * Math.sin(F - 2 * D) - 0.055 * Math.sin(M - F - 2 * D)
      - 0.046 * Math.sin(M + F - 2 * D) + 0.033 * Math.sin(F + 2 * D) + 0.017 * Math.sin(2 * M + F));
    const obl = (23.4393 - 3.563e-7 * d) * DEG;
    let ra = Math.atan2(Math.sin(lon) * Math.cos(obl) - Math.tan(lat) * Math.sin(obl), Math.cos(lon)) / DEG / 15;
    if (ra < 0) ra += 24;
    const dec = Math.asin(Math.sin(lat) * Math.cos(obl) + Math.cos(lat) * Math.sin(obl) * Math.sin(lon)) / DEG;
    return { ra, dec };
  }

  // 3D 페이지에 없는 별자리. 적경(시), 적위(도), 등급.
  // 마차부·양·물병·염소·케페우스·고래·궁수는 별 좌표(Yale 밝은별 목록, J2000)와 선(d3-celestial 별자리 선)에서 가져왔다.
  // 물고기자리는 3D 페이지 데이터(sky-data.js)를 그대로 쓴다.
  const EXTRA = {
    "ursa-minor": {
      stars: [
        ["북극성", 2.53, 89.26, 2.0, "white"],
        ["", 17.54, 86.59, 4.4],
        ["", 16.77, 82.04, 4.2],
        ["", 15.73, 77.79, 4.3],
        ["코카브", 14.85, 74.16, 2.1, "orange"],
        ["", 15.35, 71.83, 3.0],
        ["", 16.29, 75.76, 4.9]
      ],
      lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]]
    },
    gemini: {
      stars: [
        ["카스토르", 7.58, 31.89, 1.6, "white"],
        ["폴룩스", 7.76, 28.03, 1.1, "orange"],
        ["", 6.73, 25.13, 3.0],
        ["", 6.38, 22.51, 2.9],
        ["", 7.34, 21.98, 3.5],
        ["알헤나", 6.63, 16.40, 1.9, "white"]
      ],
      lines: [[0, 1], [0, 2], [2, 3], [1, 4], [4, 5]]
    },
    perseus: {
      stars: [
        ["미르팍", 3.41, 49.86, 1.8, "white"],
        ["알골", 3.14, 40.96, 2.1],
        ["", 3.08, 53.51, 2.9],
        ["", 3.72, 47.79, 3.0],
        ["", 3.97, 40.01, 2.9],
        ["", 3.91, 31.88, 2.9]
      ],
      lines: [[2, 0], [0, 3], [0, 1], [1, 4], [4, 5]]
    },
    auriga: {
      stars: [
        ["", 5.992, 44.95, 1.9],
        ["카펠라", 5.278, 46, 0.08],
        ["", 5.109, 41.23, 3.18],
        ["", 4.95, 33.17, 2.69],
        ["", 5.438, 28.61, 1.65],
        ["", 5.995, 37.21, 2.65],
        ["", 5.992, 54.28, 3.72],
        ["", 5.033, 43.82, 3.03],
        ["", 5.041, 41.08, 3.69]
      ],
      lines: [[0,1],[1,2],[2,3],[3,4],[4,5],[0,5],[0,6],[1,6],[1,7],[7,8]]
    },
    aries: {
      stars: [
        ["", 2.833, 27.26, 3.61],
        ["하말", 2.12, 23.46, 2.01],
        ["", 1.911, 20.81, 2.64],
        ["", 1.892, 19.29, 3.88]
      ],
      lines: [[0,1],[1,2],[2,3]]
    },
    aquarius: {
      stars: [
        ["", 20.795, -9.5, 3.78],
        ["", 20.878, -8.98, 4.73],
        ["", 21.526, -5.57, 2.9],
        ["", 22.096, -0.32, 2.95],
        ["", 22.361, -1.39, 3.86],
        ["", 22.481, -0.02, 3.65],
        ["", 22.589, -0.12, 4.04],
        ["", 22.877, -7.58, 3.73],
        ["", 23.298, -9.18, 4.41],
        ["", 23.157, -21.17, 3.68],
        ["", 22.107, -13.87, 4.29],
        ["", 22.281, -7.78, 4.17],
        ["", 22.421, 1.38, 4.8],
        ["", 23.383, -20.1, 3.96],
        ["", 23.696, -17.82, 4.82]
      ],
      lines: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,8],[8,9],[2,10],[3,11],[5,12],[8,13],[8,14]]
    },
    capricornus: {
      stars: [
        ["", 20.294, -12.51, 4.3],
        ["", 20.35, -14.78, 3.05],
        ["", 20.481, -17.81, 4.77],
        ["", 20.768, -25.27, 4.13],
        ["", 20.864, -26.92, 4.12],
        ["", 21.444, -22.41, 3.77],
        ["", 21.784, -16.13, 2.85],
        ["", 21.668, -16.66, 3.69],
        ["", 21.371, -16.83, 4.28],
        ["", 21.099, -17.23, 4.08]
      ],
      lines: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,8],[8,9],[0,9]]
    },
    cepheus: {
      stars: [
        ["", 20.493, 62.99, 4.21],
        ["", 20.755, 61.84, 3.41],
        ["", 21.31, 62.59, 2.45],
        ["", 21.725, 58.78, 4.23],
        ["", 22.251, 57.04, 4.18],
        ["", 22.181, 58.2, 3.39],
        ["", 22.486, 58.42, 4.07],
        ["", 22.828, 66.2, 3.5],
        ["", 23.656, 77.63, 3.21],
        ["", 21.478, 70.56, 3.23]
      ],
      lines: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,8],[8,9],[2,9],[7,9]]
    },
    cetus: {
      stars: [
        ["", 2.722, 3.24, 3.47],
        ["", 2.598, 5.59, 4.87],
        ["", 2.469, 8.46, 4.3],
        ["", 2.749, 10.11, 4.27],
        ["", 2.995, 8.91, 4.71],
        ["", 3.038, 4.09, 2.54],
        ["", 2.658, 0.33, 4.08],
        ["", 1.858, -10.34, 3.74],
        ["", 1.734, -15.94, 3.49],
        ["", 0.726, -17.99, 2.04],
        ["", 0.324, -8.82, 3.56],
        ["", 1.143, -10.18, 3.46],
        ["", 1.4, -8.18, 3.6]
      ],
      lines: [[0,1],[1,2],[2,3],[3,4],[4,5],[0,5],[0,6],[6,7],[7,8],[8,9],[9,10],[10,11],[11,12],[7,12]]
    },
    sagittarius: {
      stars: [
        ["", 18.294, -36.76, 3.1],
        ["", 18.403, -34.38, 1.79],
        ["", 18.35, -29.83, 2.72],
        ["", 18.466, -25.42, 2.82],
        ["", 18.229, -21.06, 3.84],
        ["", 19.377, -44.46, 3.96],
        ["", 19.398, -40.62, 3.96],
        ["", 19.044, -29.88, 2.6],
        ["", 18.761, -26.99, 3.17],
        ["", 19.921, -41.87, 4.12],
        ["", 19.996, -35.28, 4.37],
        ["", 19.931, -26.3, 4.7],
        ["", 19.612, -24.88, 4.59],
        ["", 19.421, -24.51, 5.02],
        ["", 19.259, -25.26, 4.86],
        ["", 18.921, -26.3, 2.05],
        ["", 18.097, -30.42, 2.98],
        ["", 19.116, -27.67, 3.32],
        ["", 19.078, -21.74, 3.76],
        ["", 19.163, -21.02, 2.88],
        ["", 19.294, -18.95, 4.88],
        ["", 19.361, -17.85, 3.92],
        ["", 19.362, -15.96, 4.52],
        ["", 18.962, -21.11, 3.52],
        ["", 18.903, -22.74, 4.86]
      ],
      lines: [[0,1],[1,2],[2,3],[3,4],[5,6],[6,7],[7,8],[3,8],[9,10],[10,11],[11,12],[12,13],[13,14],[14,15],[8,15],[2,8],[2,16],[1,16],[1,7],[7,17],[15,17],[15,18],[18,19],[19,20],[20,21],[21,22],[18,23],[23,24],[15,24]]
    }
  };

  const META = {
    "ursa-major": { name: "큰곰자리", short: "큰곰", blurb: "국자처럼 생긴 북두칠성이에요. 국자 끝을 따라가면 북극성이 나와요.", story: "spring" },
    "ursa-minor": { name: "작은곰자리", short: "작은곰", blurb: "아기 곰의 꼬리 끝이 북극성이에요. 북쪽 하늘에서 거의 안 움직여요.", story: "spring" },
    cassiopeia: { name: "카시오페이아자리", short: "카시오페이아", blurb: "별 다섯 개가 W 모양으로 앉아 있어요.", story: null },
    orion: { name: "오리온자리", short: "오리온", blurb: "허리에 나란한 별 세 개가 있는 사냥꾼이에요.", story: "winter" },
    "canis-major": { name: "큰개자리", short: "큰개", blurb: "시리우스가 있는 큰개예요. 밤하늘 별 중에서 가장 밝아요.", story: null },
    "canis-minor": { name: "작은개자리", short: "작은개", blurb: "프로키온이 빛나는 작은개예요.", story: null },
    gemini: { name: "쌍둥이자리", short: "쌍둥이", blurb: "카스토르와 폴룩스, 쌍둥이 별이 나란히 있어요.", story: null },
    taurus: { name: "황소자리", short: "황소", blurb: "붉은 알데바란과 조그만 별 뭉치 플레이아데스가 있어요.", story: null },
    leo: { name: "사자자리", short: "사자", blurb: "물음표처럼 생긴 머리 끝에 레굴루스가 있어요.", story: null },
    bootes: { name: "목동자리", short: "목동", blurb: "주황색으로 빛나는 아르크투루스가 가장 밝아요.", story: null },
    virgo: { name: "처녀자리", short: "처녀", blurb: "봄 남쪽 하늘에서 푸른 스피카를 찾아요.", story: null },
    scorpius: { name: "전갈자리", short: "전갈", blurb: "붉게 빛나는 안타레스가 전갈의 심장이에요.", story: null },
    lyra: { name: "거문고자리", short: "거문고", blurb: "여름에 아주 밝은 베가, 바로 직녀성이에요.", story: "summer" },
    cygnus: { name: "백조자리", short: "백조", blurb: "십자가처럼 생겼어요. 꼬리의 밝은 별이 데네브예요.", story: null },
    aquila: { name: "독수리자리", short: "독수리", blurb: "알타이르는 견우성이에요. 양옆에 작은 별이 하나예요.", story: "summer" },
    andromeda: { name: "안드로메다자리", short: "안드로메다", blurb: "가을의 큰 네모에서 이어지는 공주의 별이에요.", story: "autumn" },
    pegasus: { name: "페가수스자리", short: "페가수스", blurb: "가을 하늘 높이 뜨는 큰 네모예요.", story: null },
    perseus: { name: "페르세우스자리", short: "페르세우스", blurb: "밝은 미르팍을 먼저 찾으면 영웅의 별자리가 보여요.", story: null },
    auriga: { name: "마차부자리", short: "마차부", blurb: "아주 밝은 카펠라가 있는 오각형 모양이에요. 겨울 밤 높은 하늘에서 찾아요.", story: null },
    aries: { name: "양자리", short: "양", blurb: "밝은 하말에서 별 몇 개가 휜 막대처럼 이어져요. 황소자리 서쪽 옆에 있어요.", story: null },
    pisces: { name: "물고기자리", short: "물고기", blurb: "물고기 두 마리를 끈으로 묶은 모양이에요. 별이 어두워서 깜깜한 곳에서 찾아요.", story: null },
    aquarius: { name: "물병자리", short: "물병", blurb: "물병에서 물이 흘러내리는 모양이에요. 별이 어두워서 깜깜한 곳에서 찾아요.", story: null },
    capricornus: { name: "염소자리", short: "염소", blurb: "가을 남쪽 낮은 하늘에서 삼각형처럼 이어진 별을 찾아요.", story: null },
    cepheus: { name: "케페우스자리", short: "케페우스", blurb: "집 모양처럼 보이는 북쪽 하늘의 별자리예요. 카시오페이아 옆에 있어요.", story: null },
    cetus: { name: "고래자리", short: "고래", blurb: "가을 남쪽 하늘에 길게 누운 커다란 별자리예요. 머리는 양자리 남쪽 아래에 있어요.", story: null },
    sagittarius: { name: "궁수자리", short: "궁수", blurb: "여름 남쪽 낮은 하늘에서 찻주전자 모양을 찾아요.", story: null }
  };

  const ORDER = Object.keys(META);

  function starOf(row) {
    return { name: row[0] || "", ra: row[1], dec: row[2], mag: row[3], color: row[4] || "" };
  }

  function buildCatalog(skyData) {
    const src = (skyData && skyData.constellations) || {};
    return ORDER.map((id) => {
      const raw = src[id] || EXTRA[id];
      const meta = META[id];
      if (!raw || !meta) return null;
      return {
        id,
        name: meta.name,
        short: meta.short,
        blurb: meta.blurb,
        story: meta.story,
        stars: raw.stars.map(starOf),
        lines: raw.lines || []
      };
    }).filter(Boolean);
  }

  function skyNow(date, lat, lon, skyData) {
    const lstDeg = lst(date, lon);
    const place = (ra, dec) => radecToAltAz(ra, dec, lat, lstDeg);
    const constellations = buildCatalog(skyData).map((c) => ({
      ...c,
      stars: c.stars.map((s) => ({ ...s, ...place(s.ra, s.dec) }))
    }));
    const sunEq = sunRaDec(date);
    const moonEq = moonRaDec(date);
    return {
      lst: lstDeg,
      constellations,
      sun: { name: "해", ...sunEq, ...place(sunEq.ra, sunEq.dec) },
      moon: { name: "달", ...moonEq, ...place(moonEq.ra, moonEq.dec) }
    };
  }

  // 화면 중앙이 바라보는 방향. fovXDeg는 가로 시야각(도). 초점거리는 가로에 맞춰
  // 세로로 긴 폰에서도 별이 화면 밖으로 줌인되지 않게 한다. 뒤에 있으면 null.
  function project(az, alt, view, w, h, fovXDeg) {
    const fov = (fovXDeg || 96) * DEG;
    const sx = Math.cos(alt * DEG) * Math.sin(az * DEG);
    const sy = Math.cos(alt * DEG) * Math.cos(az * DEG);
    const sz = Math.sin(alt * DEG);
    const fx = Math.cos(view.alt * DEG) * Math.sin(view.az * DEG);
    const fy = Math.cos(view.alt * DEG) * Math.cos(view.az * DEG);
    const fz = Math.sin(view.alt * DEG);
    let rx = fy;
    let ry = -fx;
    const rl = Math.hypot(rx, ry) || 1;
    rx /= rl; ry /= rl;
    const ux = ry * fz;
    const uy = -rx * fz;
    const uz = rx * fy - ry * fx;
    const depth = sx * fx + sy * fy + sz * fz;
    if (depth <= 0.02) return null;
    const f = (w / 2) / Math.tan(fov / 2);
    return {
      x: w / 2 + ((sx * rx + sy * ry) / depth) * f,
      y: h / 2 - ((sx * ux + sy * uy + sz * uz) / depth) * f,
      depth
    };
  }

  root.SkyMath = {
    norm360, julianDate, gmst, lst, radecToAltAz, sunRaDec, moonRaDec,
    buildCatalog, skyNow, project, META
  };
})(typeof window !== "undefined" ? window : globalThis);
