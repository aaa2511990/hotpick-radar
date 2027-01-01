// HotPick Radar — 2027-01-01 신규 30번째 상품 '우양 추억의 핫도그 (냉동), 80g, 2개, 5개입' 검증
//   · 단위가격 계산(개당 · 100g당) · 링크 상품(쿠팡 8584800667 · itemId 24892924854)과 대조 · 단축링크 원형 유지
// 실행: /workspace/.runtime/bin/node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { buildUnitLabels } from "../lib/compare.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");
const itemsJson = JSON.parse(read("data/items.json"));
const item = itemsJson.items.find((it) => it.id === "grocery-hotdog");

test("추억의 핫도그 단위가격 — 80g×5개입×2개(800g·10개)와 확인가 9,990원으로만 계산한다", () => {
  // 9,990원 / 10개 = 999 → 개당 약 999원 · 9,990원 / 800g × 100g = 1,248.75 → 100g당 약 1,249원
  assert.deepEqual(buildUnitLabels(item), ["개당 약 999원", "100g당 약 1,249원"]);
  // 규격·가격이 빠지면 계산하지 않는다
  assert.deepEqual(buildUnitLabels({ ...item, price: null }), []);
  assert.deepEqual(buildUnitLabels({ ...item, unitPrice: { count: 0, gramsEach: 80, perGrams: 100 } }), []);
  assert.deepEqual(buildUnitLabels({ ...item, unitPrice: { count: 10, gramsEach: 0, perGrams: 100 } }), ["개당 약 999원"]);
  assert.deepEqual(buildUnitLabels(null), []);
});

test("신규 추억의 핫도그 — 이름·수량·가격·확인일·단축링크가 대표 제공값 그대로", () => {
  assert.ok(item, "grocery-hotdog 항목 존재");
  assert.equal(item.category, "grocery");
  assert.equal(item.order, 9);
  assert.equal(item.name, "우양 추억의 핫도그 (냉동), 80g, 2개, 5개입");
  assert.equal(item.price, 9990);
  assert.equal(item.checkedAt, "2027-01-01");
  assert.equal(item.priceVerified, true);
  assert.equal(item.affiliateUrl, "https://link.coupang.com/a/jW0cnoCGtg", "단축링크 1글자도 바꾸지 않음");
  assert.equal(item.unitPrice.count, 10);
  assert.equal(item.unitPrice.gramsEach, 80);
  assert.equal(item.unitPrice.perGrams, 100);
  // 네이버 링크 없음 → 듀얼 비교 바 대상(6종)에 끼지 않는다
  assert.equal(item.naverUrl, undefined);
  // 가격 출처 기록
  assert.ok(String(item.priceSource).includes("lowchart.com"));
  assert.ok(String(item.priceSource).includes("8584800667"));
  // 상품 30종 · 장보기 카테고리 9종 · 중복 0
  assert.equal(itemsJson.items.length, 30);
  assert.equal(itemsJson.items.filter((it) => it.category === "grocery").length, 9);
  assert.equal(itemsJson.items.filter((it) => /핫도그/.test(it.name)).length, 1);
  assert.equal(new Set(itemsJson.items.map((it) => it.affiliateUrl)).size, 30);
  // 카드 안내줄은 2열 폭에서 잘리지 않게 짧게 유지
  assert.ok(item.point.length <= 28, `point 길이 ${item.point.length}`);
  assert.ok(item.priceNote.length <= 30, `priceNote 길이 ${item.priceNote.length}`);
});
