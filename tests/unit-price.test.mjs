// HotPick Radar — 쿠팡·네이버 단위가격 비교 계산 · 표시 규칙 테스트
// 실행: /workspace/.runtime/bin/node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { buildComparison, unitPriceOf, PER_CONFIG } from "../lib/compare.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");
const itemsJson = JSON.parse(read("data/items.json"));
const itemById = Object.fromEntries(itemsJson.items.map((it) => [it.id, it]));

const dualItems = itemsJson.items.filter((it) => typeof it.naverUrl === "string" && it.naverUrl.trim() !== "");

/* ── 1. 단위가격 순수 함수 ── */
test("unitPriceOf — 100g·1kg·개 배율과 잘못된 입력 방어", () => {
  assert.deepEqual(Object.keys(PER_CONFIG).sort(), ["100g", "1kg", "개"].sort());
  assert.equal(unitPriceOf(16080, 1715, "100g"), (16080 / 1715) * 100);
  assert.equal(unitPriceOf(22200, 15000, "1kg"), 1480);
  assert.equal(unitPriceOf(6970, 6, "개"), 6970 / 6);
  assert.equal(unitPriceOf(0, 6, "개"), null);
  assert.equal(unitPriceOf(6970, 0, "개"), null);
  assert.equal(unitPriceOf(6970, -1, "개"), null);
  assert.equal(unitPriceOf(6970, "abc", "개"), null);
  assert.equal(unitPriceOf(6970, 6, "2kg"), null);
});

/* ── 2. 듀얼 링크 6종 전수 검증값 ── */
test("듀얼 링크 6종 — items.json 명시 규격으로만 단위가격을 계산한다", () => {
  assert.equal(dualItems.length, 6);
  for (const it of dualItems) {
    assert.ok(it.compare, `${it.id}: compare 메타 있음`);
    assert.ok(it.compare.coupangQty > 0 && it.compare.naverQty > 0, `${it.id}: 양쪽 규격 수량 확인`);
    const c = buildComparison(it);
    assert.equal(c.status, "unit", `${it.id}: 규격 확인 → 단위가격 계산`);
    assert.notEqual(c.winner, null);
  }

  const expect = (id, winner, badge, cUnit, nUnit) => {
    const c = buildComparison(itemById[id]);
    assert.equal(c.winner, winner, id);
    assert.equal(c.badge, badge, id);
    assert.ok(Math.abs(c.coupang.unit - cUnit) < 1e-6, `${id} 쿠팡 단위가격 ${c.coupang.unit}`);
    assert.ok(Math.abs(c.naver.unit - nUnit) < 1e-6, `${id} 네이버 단위가격 ${c.naver.unit}`);
  };

  // 비비고 왕교자: 100g당 938원 vs 906원 → 네이버 3% 저렴
  expect("newyear-dumpling", "naver", "네이버 유리 · 3% 저렴", (16080 / 1715) * 100, (38050 / 4200) * 100);
  // 비비고 사골곰탕: 개당 1,162원 vs 1,183원 → 쿠팡 2% 저렴
  expect("newyear-sagol", "coupang", "쿠팡 유리 · 2% 저렴", 6970 / 6, 21290 / 18);
  // 커피믹스(대체 브랜드): 개당 110원 vs 170원 → 쿠팡 36% 저렴
  expect("grocery-coffee-mix", "coupang", "쿠팡 유리 · 36% 저렴", 36240 / 330, 35800 / 210);
  // 신라면: 개당 739원 vs 720원 → 네이버 3% 저렴
  expect("grocery-shin-ramen", "naver", "네이버 유리 · 3% 저렴", 22180 / 30, 28790 / 40);
  // 설탕 15kg 동일 규격: 1kg당 1,480원 vs 1,860원 → 쿠팡 20% 저렴
  expect("grocery-sugar", "coupang", "쿠팡 유리 · 20% 저렴", 1480, 1860);
  // 벡셀 AA: 단축링크 상품(쿠팡 4737370566) 1개입×50개 15,970원 → 개당 319원 vs 523원 → 쿠팡 39% 저렴
  expect("living-battery", "coupang", "쿠팡 유리 · 39% 저렴", 15970 / 50, 20900 / 40);

  // 대체 상품 표시: 커피믹스만 브랜드가 다름
  assert.equal(buildComparison(itemById["grocery-coffee-mix"]).sameProduct, false);
  assert.match(buildComparison(itemById["grocery-coffee-mix"]).note, /대체 상품/);
  for (const id of ["newyear-dumpling", "newyear-sagol", "grocery-shin-ramen", "grocery-sugar", "living-battery"]) {
    assert.equal(buildComparison(itemById[id]).sameProduct, true, id);
  }
});

/* ── 3. 규격 미확인 → 단위가격을 지어내지 않고 '규격 확인 필요' ── */
test("규격이 확인되지 않으면 단위가격 없이 '규격 확인 필요'로 남긴다", () => {
  const base = itemById["living-battery"];

  const noCompare = { ...base, compare: undefined };
  let c = buildComparison(noCompare);
  assert.equal(c.status, "unknown");
  assert.equal(c.badge, "규격 확인 필요");
  assert.equal(c.winner, null);
  assert.equal(c.coupang.unit, null);
  assert.equal(c.naver.unit, null);
  assert.equal(c.coupang.price, base.price);
  assert.equal(c.naver.price, base.naverMeta.price);

  const zeroQty = { ...base, compare: { ...base.compare, naverQty: 0 } };
  c = buildComparison(zeroQty);
  assert.equal(c.status, "unknown");
  assert.equal(c.badge, "규격 확인 필요");
  assert.equal(c.winner, null);

  const badPer = { ...base, compare: { ...base.compare, per: "100ml" } };
  assert.equal(buildComparison(badPer).status, "unknown");

  // 네이버 링크 없는 상품은 비교 바 자체를 그리지 않는다
  assert.equal(buildComparison(itemById["newyear-strawberry"]), null);
  assert.equal(buildComparison({ ...base, naverUrl: "" }), null);
});

/* ── 4. 화면·문구 제약 ── */
test("내부 수수료 필드는 UI에 없다 · 고지문·naver.me 링크 원형 유지", () => {
  const uiSources = ["index.html", "app.js", "lib/compare.js", "styles.css"].map(read).join("\n");
  for (const word of ["예상 수익", "수수료 18%", "추가 3%", "고수수료", "수수료율", "extraRate", "expected"]) {
    assert.ok(!uiSources.includes(word), `UI 소스에 '${word}' 없음`);
  }
  // app.js가 내부 수수료 필드(rate/expected)를 렌더에 쓰지 않는다
  const appJs = read("app.js");
  assert.ok(!/\.rate\b/.test(appJs));
  assert.ok(!/\.expected\b/.test(appJs));

  // 공식 고지문 원문 유지
  const html = read("index.html");
  assert.ok(html.includes("이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다."));
  assert.ok(html.includes("이 포스팅은 네이버 쇼핑 커넥트 활동의 일환으로, 판매 발생 시 수수료를 제공받습니다."));
  assert.equal(itemsJson.disclosure, "이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.");
  assert.equal(itemsJson.naver.disclosure, "이 포스팅은 네이버 쇼핑 커넥트 활동의 일환으로, 판매 발생 시 수수료를 제공받습니다.");

  // naver.me 링크에 UTM 등 쿼리 문자열을 붙이지 않는다
  for (const it of dualItems) assert.match(it.naverUrl, /^https:\/\/naver\.me\/[A-Za-z0-9]+$/, it.id);
  assert.equal(itemsJson.naver.picks.length, 8);
  for (const p of itemsJson.naver.picks) assert.match(p.url, /^https:\/\/naver\.me\/[A-Za-z0-9]+$/, p.id);
});
