// 오늘 밤 소식. 서울 날짜로 유성우, 달의 밝기, 계절 안내를 고른다.
// 달의 밝기는 2026-12-09 00:52 UTC 그믐(USNO)을 기준으로 한 회합월 근사다.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.NightNews = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const SYNODIC_MS = 29.530588853 * 86400000;
  const NEW_MOON_MS = Date.parse("2026-12-09T00:52:00Z");
  const SHOWERS = [
    { month: 1, days: [3, 4], text: "오늘은 사분의자리 유성우가 가장 많이 떨어지는 무렵이에요." },
    { month: 4, days: [22], text: "오늘은 거문고자리 유성우가 가장 많이 떨어지는 무렵이에요." },
    { month: 5, days: [6], text: "오늘은 물병자리 에타 유성우가 가장 많이 떨어지는 무렵이에요." },
    { month: 8, days: [12, 13], text: "오늘은 페르세우스자리 유성우가 가장 많이 떨어지는 무렵이에요." },
    { month: 10, days: [21], text: "오늘은 오리온자리 유성우가 가장 많이 떨어지는 무렵이에요." },
    { month: 11, days: [17], text: "오늘은 사자자리 유성우가 가장 많이 떨어지는 무렵이에요." },
    { month: 12, days: [13, 14], text: "오늘은 쌍둥이자리 유성우가 가장 많이 떨어지는 무렵이에요." }
  ];
  const SEASONS = [
    { months: [12, 1, 2], text: "오늘 밤은 오리온 허리띠를 찾아 보세요.", href: "sky.html?find=orion" },
    { months: [3, 4, 5], text: "오늘 밤은 북두칠성으로 북쪽을 찾아 보세요.", href: "sky.html?find=ursa-major" },
    { months: [6, 7, 8], text: "오늘 밤은 머리 위의 베가를 찾아 보세요.", href: "sky.html?find=lyra" },
    { months: [9, 10, 11], text: "오늘 밤은 페가수스의 큰 네모를 찾아 보세요.", href: "sky.html?find=pegasus" }
  ];

  function seoulParts(date) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(date);
    const get = (type) => Number(parts.find((p) => p.type === type).value);
    return { year: get("year"), month: get("month"), day: get("day") };
  }

  // 그 서울 날짜의 저녁 9시.
  function seoulEvening(year, month, day) {
    return new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  }

  function moonIllumination(date) {
    let age = (date.getTime() - NEW_MOON_MS) % SYNODIC_MS;
    if (age < 0) age += SYNODIC_MS;
    const phase = (2 * Math.PI * age) / SYNODIC_MS;
    return (1 - Math.cos(phase)) / 2;
  }

  function news(date) {
    const when = date || new Date();
    const { year, month, day } = seoulParts(when);
    const shower = SHOWERS.find((s) => s.month === month && s.days.includes(day));
    if (shower) return { text: shower.text, href: "" };
    const light = moonIllumination(seoulEvening(year, month, day));
    if (light >= 0.9) return { text: "오늘은 보름달이 밝아서 밝은 별만 보여요.", href: "" };
    if (light <= 0.12) return { text: "그믐에 가까워 별 보기 좋은 밤이에요.", href: "" };
    const season = SEASONS.find((s) => s.months.includes(month));
    return { text: season.text, href: season.href };
  }

  return { seoulParts, seoulEvening, moonIllumination, news };
});
