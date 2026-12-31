// HotPick Radar — 2026-12-31 신규 상품 '탐사 고양이 간식 순살 닭가슴살 20g, 50개' 검증
//   · 단위가격 계산(개당 · 10g당) · 실물 사진 썸네일 파일 · 대표 제공 단축링크 원형 유지
// 실행: /workspace/.runtime/bin/node --test tests/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { buildUnitLabels } from "../lib/compare.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");
const itemsJson = JSON.parse(read("data/items.json"));
const item = itemsJson.items.find((it) => it.id === "pet-cat-treat");

test("단위가격 안내 문구 — 확인된 규격(50개 · 20g)과 확인가로만 계산한다", () => {
  // 13,990원 / 50개 = 279.8 → 개당 약 280원 · 13,990원 / 1,000g × 10g = 139.9 → 10g당 약 140원
  assert.deepEqual(buildUnitLabels(item), ["개당 약 280원", "10g당 약 140원"]);
  // 기존 상품(unitPrice 없음)은 빈 배열 — 단위가격을 지어내지 않는다
  const existing = itemsJson.items.find((it) => it.id === "newyear-strawberry");
  assert.deepEqual(buildUnitLabels(existing), []);
  // 규격·가격이 빠지면 계산하지 않는다
  assert.deepEqual(buildUnitLabels({ ...item, price: null }), []);
  assert.deepEqual(buildUnitLabels({ ...item, unitPrice: { count: 0, gramsEach: 20, perGrams: 10 } }), []);
  assert.deepEqual(buildUnitLabels({ ...item, unitPrice: { gramsEach: 20, perGrams: 10 } }), []);
  assert.deepEqual(buildUnitLabels({ ...item, unitPrice: { count: 50, gramsEach: 0, perGrams: 10 } }), ["개당 약 280원"]);
  assert.deepEqual(buildUnitLabels(null), []);
});

test("신규 반려동물 상품 — 이름·가격·확인일·단축링크가 대표 제공값 그대로", () => {
  assert.ok(item, "pet-cat-treat 항목 존재");
  assert.equal(item.category, "pet");
  assert.equal(item.order, 1);
  assert.equal(item.name, "탐사 고양이 간식 순살 닭가슴살 20g, 50개");
  assert.equal(item.price, 13990);
  assert.equal(item.checkedAt, "2026-12-31");
  assert.equal(item.affiliateUrl, "https://link.coupang.com/a/jVT6SWcILs");
  assert.equal(item.unitPrice.count, 50);
  assert.equal(item.unitPrice.gramsEach, 20);
  assert.equal(item.unitPrice.perGrams, 10);
  // 네이버 링크 없음 → 듀얼 비교 바 대상(6종)에 끼지 않는다
  assert.equal(item.naverUrl, undefined);
  // 반려동물 카테고리가 탭에 등록됨
  const cat = itemsJson.categories.find((c) => c.id === "pet");
  assert.ok(cat);
  assert.equal(cat.label, "반려동물");
  // 단일 카테고리 상품 1종
  assert.equal(itemsJson.items.filter((it) => it.category === "pet").length, 1);
});

test("실물 사진 썸네일 — assets/thumbs/pet-cat-treat.webp (320px WebP · 60KB 미만)", () => {
  assert.equal(item.thumb, "assets/thumbs/pet-cat-treat.webp");
  const abs = path.join(ROOT, item.thumb);
  assert.ok(existsSync(abs), `파일 존재 ${item.thumb}`);
  const buf = readFileSync(abs);
  assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF", "RIFF 헤더");
  assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP", "WEBP 헤더");
  const kb = statSync(abs).size / 1024;
  assert.ok(kb > 1 && kb < 60, `모바일용 용량(현재 ${kb.toFixed(1)}KB)`);
});

test("반려동물 탭·단위가격 스타일이 app.js·styles.css에 반영된다", () => {
  const appJs = read("app.js");
  assert.ok(appJs.includes("pet: \"반려동물\""), "탭 짧은 이름");
  assert.ok(appJs.includes("pet: \"🐱\""), "카테고리 이모지");
  assert.ok(appJs.includes("unit-price"), "단위가격 클래스 렌더");
  assert.ok(appJs.includes("thumb--photo"), "실물 사진 썸네일 클래스 렌더");

  const css = read("styles.css");
  assert.match(css, /\.unit-price\s*\{/, ".unit-price 스타일");
  assert.match(css, /\.thumb--photo\s*\{/, ".thumb--photo 스타일");
  assert.match(css, /@media \(min-width: 860px\)[\s\S]*\.tabs \{ grid-template-columns: repeat\(8, minmax\(0, 1fr\)\);/, "데스크톱 탭 8열");
});
