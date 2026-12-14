import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { moonIllumination, news, seoulEvening } = require("./night-news.js");

const dec9 = moonIllumination(seoulEvening(2026, 12, 9));
const dec24 = moonIllumination(seoulEvening(2026, 12, 24));
assert.ok(dec9 < 0.08, `Dec 9 illumination ${dec9} should be a new moon`);
assert.ok(dec24 > 0.95, `Dec 24 illumination ${dec24} should be a full moon`);

assert.match(news(seoulEvening(2026, 12, 14)).text, /쌍둥이자리 유성우/);
assert.match(news(seoulEvening(2026, 12, 9)).text, /별 보기 좋은 밤/);
assert.match(news(seoulEvening(2026, 12, 24)).text, /보름달/);
assert.match(news(seoulEvening(2026, 1, 3)).text, /사분의자리 유성우/);
assert.match(news(seoulEvening(2026, 8, 12)).text, /페르세우스자리 유성우/);
assert.equal(news(seoulEvening(2026, 4, 10)).href, "sky.html?find=ursa-major");
assert.match(news(seoulEvening(2026, 6, 20)).text, /베가/);

console.log("night-news ok", { dec9: dec9.toFixed(4), dec24: dec24.toFixed(4) });
