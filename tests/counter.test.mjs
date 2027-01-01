// HotPick Radar 자체 카운터 로컬 테스트 (의존성 0 — Node 내장 node:test + Mock KV)
// 실행: /workspace/.runtime/bin/node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { onRequest as eventHandler } from "../functions/api/event.js";
import { onRequest as statsHandler } from "../functions/api/stats.js";
import {
  kstDateString,
  shiftDate,
  dateRangeKst,
  cleanRef,
  isBotUA,
  validateEvent
} from "../functions/_lib/counter.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const itemsJson = JSON.parse(readFileSync(path.join(ROOT, "data/items.json"), "utf8"));
const itemById = Object.fromEntries(itemsJson.items.map((it) => [it.id, it]));
const comboById = Object.fromEntries(itemsJson.combos.map((c) => [c.id, c]));

const SITE = "https://hotpick-radar.pages.dev";
const UA = "Mozilla/5.0 (Linux; Android 14; SM-S928N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

class MockKV {
  constructor() {
    this.map = new Map();
    this.getCalls = 0;
    this.putCalls = 0;
  }
  async get(key, type) {
    this.getCalls++;
    const entry = this.map.get(key);
    if (!entry) return null;
    if (entry.expiresAt && entry.expiresAt <= Date.now()) {
      this.map.delete(key);
      return null;
    }
    if (type === "json") {
      try { return JSON.parse(entry.value); } catch (_) { return null; }
    }
    return entry.value;
  }
  async put(key, value, opts = {}) {
    this.putCalls++;
    const expiresAt = opts.expirationTtl ? Date.now() + opts.expirationTtl * 1000 : null;
    this.map.set(key, { value: String(value), expiresAt });
  }
  async delete(key) { this.map.delete(key); }
  snapshot() { return Object.fromEntries([...this.map].map(([k, v]) => [k, v.value])); }
}

const mockAssets = {
  async fetch() {
    return new Response(JSON.stringify(itemsJson), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  }
};

async function callEvent(env, body, opts = {}) {
  const headers = {
    "Content-Type": opts.contentType || "application/json",
    "User-Agent": opts.ua === undefined ? UA : opts.ua,
    "Origin": opts.origin === undefined ? SITE : opts.origin
  };
  for (const k of Object.keys(opts.headers || {})) headers[k] = opts.headers[k];
  const raw = opts.raw !== undefined ? opts.raw : JSON.stringify(body);
  const req = new Request(SITE + "/api/event", {
    method: opts.method || "POST",
    headers,
    body: (opts.method || "POST") === "GET" || opts.method === "HEAD" ? undefined : raw
  });
  const res = await eventHandler({ request: req, env });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null, headers: res.headers };
}

async function callStats(env, query = "", opts = {}) {
  const headers = {};
  if (opts.ua) headers["User-Agent"] = opts.ua;
  if (opts.origin) headers["Origin"] = opts.origin;
  if (opts.auth) headers["Authorization"] = opts.auth;
  const req = new Request(SITE + "/api/stats" + query, { method: opts.method || "GET", headers });
  const res = await statsHandler({ request: req, env });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null, headers: res.headers };
}

const todayKst = () => kstDateString(Date.now());
const dayKey = (date) => "day:" + date;

function seedDay(kv, date, data) {
  return kv.put(dayKey(date), JSON.stringify(data));
}

/* ────────────────────────────── 1. KV 미바인딩 fallback ────────────────────────────── */
test("KV 바인딩 전에도 사이트가 깨지지 않는다 — graceful fallback", async () => {
  const env = {};
  const ev = await callEvent(env, { event: "visit", ref: "threads" });
  assert.equal(ev.status, 200);
  assert.equal(ev.json.ok, false);
  assert.equal(ev.json.reason, "kv_not_bound");

  const st = await callStats(env, "?days=7");
  assert.equal(st.status, 200);
  assert.equal(st.json.ok, false);
  assert.equal(st.json.reason, "kv_not_bound");
  assert.equal(st.json.kvBound, false);
  assert.equal(st.json.totalVisits, 0);
  assert.equal(st.json.totalClicks, 0);
  assert.deepEqual(st.json.byRef, {});
  assert.deepEqual(st.json.topProducts, []);
  assert.deepEqual(st.json.topCombos, []);
  assert.equal(st.json.daily.length, 7);
  assert.ok(st.json.daily.every((d) => d.visits === 0 && d.clicks === 0));
});

/* ────────────────────────────── 2. visit + ref 정규화 + 세션 중복 ────────────────────────────── */
test("visit 기록 · ?ref/utm_source 정규화 · 같은 세션(sid) 중복 방지", async () => {
  const kv = new MockKV();
  const env = { HOTPICK_EVENTS: kv };

  let r = await callEvent(env, { event: "visit", ref: "Threads" });
  assert.equal(r.status, 200); assert.equal(r.json.ok, true);
  r = await callEvent(env, { event: "visit", ref: "  yt_short01 " });
  assert.equal(r.json.ok, true);
  r = await callEvent(env, { event: "visit", utm_source: "instagram" });
  assert.equal(r.json.ok, true);
  r = await callEvent(env, { event: "visit", ref: "<script>alert(1)</script>" });
  assert.equal(r.json.ok, true);
  r = await callEvent(env, { event: "visit" });
  assert.equal(r.json.ok, true);

  r = await callEvent(env, { event: "visit", ref: "kakao", sid: "sess_abc12345" });
  assert.equal(r.json.ok, true);
  assert.equal(r.json.dedup, undefined);

  r = await callEvent(env, { event: "visit", ref: "kakao", sid: "sess_abc12345" });
  assert.equal(r.status, 200);
  assert.equal(r.json.ok, true);
  assert.equal(r.json.dedup, true);

  const day = await kv.get(dayKey(todayKst()), "json");
  assert.equal(day.total, 6);
  assert.deepEqual(day.refs, { threads: 1, yt_short01: 1, instagram: 1, direct: 2, kakao: 1 });
  assert.ok(kv.map.has("sess:sess_abc12345"));
});

test("봇·빈 UA·짧은 UA는 방문과 클릭 모두 세지 않는다", async () => {
  const kv = new MockKV();
  const env = { HOTPICK_EVENTS: kv };

  for (const ua of ["Googlebot/2.1 (+http://www.google.com/bot.html)", "", "x", "curl/8.5.0", "Mozilla/5.0 HeadlessChrome/131.0.0.0"]) {
    const r = await callEvent(env, { event: "visit", ref: "threads" }, { ua });
    assert.equal(r.status, 200);
    assert.equal(r.json.ok, false);
    assert.equal(r.json.reason, "ignored_bot");
  }
  const click = await callEvent(env, { event: "product_click", id: "winter-hotpack", category: "winter" }, { ua: "python-urllib/3.12" });
  assert.equal(click.json.reason, "ignored_bot");

  assert.equal(kv.map.size, 0, "봇 요청은 KV에 아무것도 쓰지 않는다");
});

/* ────────────────────────────── 3. 클릭 누적 + 엄격 검증 ────────────────────────────── */
test("product_click · combo_click 누적 + 잘못된 입력 필터", async () => {
  const kv = new MockKV();
  const env = { HOTPICK_EVENTS: kv };

  assert.equal((await callEvent(env, { event: "visit", ref: "threads" })).json.ok, true);
  assert.equal((await callEvent(env, { event: "product_click", id: "newyear-tteokguk", category: "newyear", ref: "threads" })).json.ok, true);
  assert.equal((await callEvent(env, { event: "product_click", id: "newyear-tteokguk", category: "newyear", ref: "threads" })).json.ok, true);
  assert.equal((await callEvent(env, { event: "product_click", id: "winter-hotpack", category: "winter" })).json.ok, true);
  assert.equal((await callEvent(env, { event: "combo_click", comboId: "newyear-table", itemId: "newyear-tteokguk", ref: "threads" })).json.ok, true);
  assert.equal((await callEvent(env, { event: "combo_click", comboId: "newyear-table", ref: "threads" })).json.ok, true);

  const day = await kv.get(dayKey(todayKst()), "json");
  assert.equal(day.total, 1);
  assert.equal(day.clicks, 5);
  assert.deepEqual(day.products, { "newyear-tteokguk": 2, "winter-hotpack": 1 });
  assert.deepEqual(day.combos, { "newyear-table": 2 });
  assert.deepEqual(day.categories, { newyear: 2, winter: 1 });
  assert.deepEqual(day.refs, { threads: 1 });
  assert.deepEqual(day.clickRefs, { threads: 4, direct: 1 });

  // 화이트리스트 위반 · 형식 오류
  const badCases = [
    [{ event: "hack" }, 400, "bad_event"],
    [{ event: "product_click" }, 400, "bad_id"],
    [{ event: "product_click", id: "Bad ID!" }, 400, "bad_id"],
    [{ event: "product_click", id: "a".repeat(65) }, 400, "bad_id"],
    [{ event: "combo_click" }, 400, "bad_combo_id"],
    [{ event: "combo_click", comboId: "UPPER" }, 400, "bad_combo_id"],
    [{ event: "visit", sid: "!!" }, 400, "bad_sid"]
  ];
  for (const [body, status, reason] of badCases) {
    const r = await callEvent(env, body);
    assert.equal(r.status, status, JSON.stringify(body));
    assert.equal(r.json.ok, false);
    assert.equal(r.json.reason, reason, JSON.stringify(body));
  }

  // 본문 오류
  assert.equal((await callEvent(env, null, { raw: "not-json" })).json.reason, "bad_json");
  assert.equal((await callEvent(env, null, { raw: "[]" })).status, 400);
  assert.equal((await callEvent(env, null, { raw: "   " })).json.reason, "empty_body");
  const big = await callEvent(env, null, { raw: JSON.stringify({ event: "visit", pad: "x".repeat(3000) }) });
  assert.equal(big.status, 413);
  assert.equal(big.json.reason, "body_too_large");

  // 메서드 · Origin
  assert.equal((await callEvent(env, null, { method: "GET" })).status, 405);
  assert.equal((await callEvent(env, null, { method: "PUT" })).status, 405);
  const evil = await callEvent(env, { event: "visit", ref: "threads" }, { origin: "https://evil.example" });
  assert.equal(evil.status, 403);
  assert.equal(evil.json.reason, "forbidden_origin");

  // CORS: 허용 origin만 ACAO, 다른 origin은 헤더 없음
  const optOk = await callEvent(env, null, { method: "OPTIONS", origin: SITE });
  assert.equal(optOk.status, 204);
  assert.equal(optOk.headers.get("Access-Control-Allow-Origin"), SITE);
  const optEvil = await callEvent(env, null, { method: "OPTIONS", origin: "https://evil.example" });
  assert.equal(optEvil.status, 204);
  assert.equal(optEvil.headers.get("Access-Control-Allow-Origin"), null);
  const preview = await callEvent(env, { event: "visit", ref: "threads" }, { origin: "https://abc123.hotpick-radar.pages.dev" });
  assert.equal(preview.status, 200);
  assert.equal(preview.headers.get("Access-Control-Allow-Origin"), "https://abc123.hotpick-radar.pages.dev");

  // 잘못된 요청들은 카운트에 들어가지 않았다
  const after = await kv.get(dayKey(todayKst()), "json");
  assert.equal(after.total, 2, "성공한 방문(1) + 미리보기 origin 방문(1)만");
  assert.equal(after.clicks, 5);
});

/* ────────────────────────────── 4. stats 7일 집계 + 스키마 ────────────────────────────── */
test("GET /api/stats — 7일 집계·daily·byRef·topProducts·topCombos·스키마", async () => {
  const kv = new MockKV();
  const env = { HOTPICK_EVENTS: kv, ASSETS: mockAssets };
  const today = todayKst();

  // 오늘 데이터는 실제 이벤트 핸들러로 적재
  await callEvent(env, { event: "visit", ref: "threads" });
  await callEvent(env, { event: "visit", ref: "threads" });
  await callEvent(env, { event: "visit" });
  await callEvent(env, { event: "product_click", id: "newyear-tteokguk", category: "newyear", ref: "threads" });
  await callEvent(env, { event: "product_click", id: "newyear-tteokguk", category: "newyear", ref: "threads" });
  await callEvent(env, { event: "product_click", id: "winter-hotpack", category: "winter", ref: "direct" });
  await callEvent(env, { event: "combo_click", comboId: "newyear-table", itemId: "newyear-tteokguk", ref: "threads" });
  await callEvent(env, { event: "combo_click", comboId: "newyear-table", itemId: "newyear-tteokguk", ref: "threads" });

  // 과거 날짜 시드
  await seedDay(kv, shiftDate(today, -1), {
    total: 4, clicks: 2, refs: { threads: 4 }, products: { "winter-hotpack": 2 }, combos: {},
    categories: { winter: 2 }, clickRefs: { threads: 2 }, updatedAt: new Date().toISOString()
  });
  await seedDay(kv, shiftDate(today, -3), { total: 1, refs: { ig: 1 } });
  await seedDay(kv, shiftDate(today, -7), { total: 99, refs: { evil: 99 } }); // 7일 창 밖

  const st = await callStats(env);
  assert.equal(st.status, 200);
  const j = st.json;
  assert.equal(j.ok, true);
  assert.equal(j.kvBound, true);
  assert.equal(j.days, 7);
  assert.equal(j.from, shiftDate(today, -6));
  assert.equal(j.to, today);
  assert.equal(j.totalVisits, 8);
  assert.equal(j.totalClicks, 7);
  assert.equal(j.productClicks, 5);
  assert.equal(j.comboClicks, 2);
  assert.deepEqual(j.byRef, { threads: 6, direct: 1, ig: 1 });
  assert.deepEqual(j.clicksByRef, { threads: 6, direct: 1 });
  assert.deepEqual(j.byCategory, { newyear: 2, winter: 3 });
  assert.equal(j.daily.length, 7);
  assert.equal(j.daily[6].date, today);
  assert.deepEqual(j.daily[6], { date: today, visits: 3, clicks: 5, productClicks: 3, comboClicks: 2 });
  assert.equal(j.daily[5].date, shiftDate(today, -1));
  assert.equal(j.daily[5].visits, 4);
  assert.equal(j.daily[5].clicks, 2);
  assert.equal(j.daily[0].visits, 0);
  for (let i = 1; i < j.daily.length; i++) assert.ok(j.daily[i - 1].date < j.daily[i].date, "daily는 오름차순");

  assert.equal(j.topProducts.length, 2);
  assert.deepEqual(j.topProducts[0], {
    id: "winter-hotpack",
    name: itemById["winter-hotpack"].name,
    category: "winter",
    clicks: 3
  });
  assert.equal(j.topProducts[1].id, "newyear-tteokguk");
  assert.equal(j.topProducts[1].clicks, 2);
  assert.equal(j.topProducts[1].name, itemById["newyear-tteokguk"].name);
  assertEquals(j.topCombos[0], { id: "newyear-table", title: comboById["newyear-table"].title, clicks: 2 });
  // 이름은 ASSETS 없이도 id로 대체
  const noAssets = await callStats({ HOTPICK_EVENTS: kv }, "?days=7");
  assert.equal(noAssets.json.topProducts[0].name, "winter-hotpack");
  assert.equal(noAssets.json.topCombos[0].title, "newyear-table");

  // days 파라미터 경계
  assert.equal((await callStats(env, "?days=1")).json.daily.length, 1);
  assert.equal((await callStats(env, "?days=0")).json.days, 1);
  assert.equal((await callStats(env, "?days=999")).json.days, 30);
  assert.equal((await callStats(env, "?days=abc")).json.days, 7);

  // 개인정보 미저장·미반환
  const serialized = JSON.stringify(j);
  assert.ok(!serialized.includes("Mozilla/"));
  assert.ok(!serialized.includes("127.0.0.1"));
  assert.ok(!/userAgent|\bip\b|sid/i.test(serialized));
  const snap = JSON.stringify(kv.snapshot());
  assert.ok(!snap.includes("Mozilla/"));
  assert.ok(!snap.includes("127.0.0.1"));

  // 메서드 · Origin
  assert.equal((await callStats(env, "", { method: "POST" })).status, 405);
  assert.equal((await callStats(env, "", { origin: "https://evil.example" })).status, 403);
});

function assertEquals(actual, expected) { assert.deepEqual(actual, expected); }

/* ────────────────────────────── 5. 동시 클릭 (read-modify-write 직렬화) ────────────────────────────── */
test("같은 날짜 동시 클릭 20건이 유실되지 않는다", async () => {
  const kv = new MockKV();
  const env = { HOTPICK_EVENTS: kv };
  const results = await Promise.all(
    Array.from({ length: 20 }, () =>
      callEvent(env, { event: "product_click", id: "winter-hotpack", category: "winter", ref: "threads" })
    )
  );
  assert.ok(results.every((r) => r.json.ok === true));
  const st = await callStats(env, "?days=1");
  assert.equal(st.json.totalClicks, 20);
  assert.equal(st.json.topProducts[0].clicks, 20);
});

/* ────────────────────────────── 6. STATS_KEY 인증 ────────────────────────────── */
test("STATS_KEY 미설정이면 공개, 설정되면 헤더/쿼리 키 검증", async () => {
  const kv = new MockKV();
  const open = await callStats({ HOTPICK_EVENTS: kv }, "?days=7");
  assert.equal(open.status, 200);
  assert.equal(open.json.kvBound, true);

  const env = { HOTPICK_EVENTS: kv, STATS_KEY: "s3cret-key" };
  assert.equal((await callStats(env)).status, 401);
  assert.equal((await callStats(env, "", { auth: "Bearer wrong" })).status, 401);
  assert.equal((await callStats(env, "?key=wrong")).status, 401);

  const viaHeader = await callStats(env, "?days=7", { auth: "Bearer s3cret-key" });
  assert.equal(viaHeader.status, 200);
  assert.equal(viaHeader.json.ok, true);
  const viaQuery = await callStats(env, "?days=7&key=s3cret-key");
  assert.equal(viaQuery.status, 200);
  assert.equal(viaQuery.json.ok, true);
});

/* ────────────────────────────── 7. 순수 함수 · KST 날짜 ────────────────────────────── */
test("KST 날짜 경계와 입력 정규화 함수", () => {
  assert.equal(kstDateString(Date.UTC(2026, 11, 28, 14, 59, 59)), "2026-12-28");
  assert.equal(kstDateString(Date.UTC(2026, 11, 28, 15, 0, 0)), "2026-12-29");
  assert.deepEqual(dateRangeKst(7, Date.UTC(2026, 11, 28, 12, 0, 0)), [
    "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28"
  ]);
  assert.equal(cleanRef(" Threads "), "threads");
  assert.equal(cleanRef("한글"), "");
  assert.equal(cleanRef("<b>"), "");
  assert.equal(isBotUA(UA), false);
  assert.equal(isBotUA("Googlebot/2.1"), true);
  assert.equal(isBotUA(""), true);
  assert.equal(validateEvent(null).reason, "bad_json");
  assert.equal(validateEvent({ event: "visit", ref: "threads" }).ok, true);
});

/* ────────────────────────────── 8. items.json 교정 검증 ────────────────────────────── */
test("items.json — 30종 · 쿠팡 링크 30/30 유일 · 2026-12-28 교정 매핑 + 12-31 반려동물 1종·차량/한파 3종 + 2027-01-01 추억의 핫도그", () => {
  assert.equal(itemsJson.items.length, 30);
  const urls = itemsJson.items.map((it) => it.affiliateUrl);
  assert.ok(urls.every((u) => typeof u === "string" && u.startsWith("https://link.coupang.com/a/")));
  assert.equal(new Set(urls).size, 30, "중복 링크 0");
  assert.equal(new Set(itemsJson.items.map((it) => it.name)).size, 30, "중복 상품명 0 (가습기 카드 1장만)");

  const short = (id) => itemById[id].affiliateUrl.split("/").pop();
  // newyear 5종 역순 교정
  assert.equal(short("newyear-strawberry"), "jQKd6y0VS8");
  assert.equal(short("newyear-tangerine"), "jQKcm7Qcs8");
  assert.equal(short("newyear-tteokguk"), "jQJ8RDHnum");
  assert.equal(short("newyear-dumpling"), "jQKaFGBzIy");
  assert.equal(short("newyear-sagol"), "jQJ6HKqmvB");
  // grocery 유지 3종
  assert.equal(short("grocery-green-onion"), "jQJAGunemW");
  assert.equal(short("grocery-coffee-mix"), "jQJFI4wPgy");
  assert.equal(short("grocery-shin-ramen"), "jQJLWGYtky");
  assert.equal(short("grocery-gas-hwal"), "jQJPV4iugC");
  assert.equal(short("grocery-sugar"), "jQJTNFLMtM");
  // 신규 3종
  assert.equal(short("grocery-samho-eomuk"), "jQK8cKNhq8");
  assert.equal(short("grocery-sweet-potato"), "jQLlB3skHA");
  assert.equal(short("grocery-pepsi-zero"), "jQLGJWNIw8");
  // 2026-12-31 신규 반려동물 1종 (대표 제공 단축링크 그대로)
  assert.equal(short("pet-cat-treat"), "jVT6SWcILs");
  // 2026-12-31 신규 차량·한파 3종 (대표 제공 단축링크 그대로)
  assert.equal(short("winter-frost-cover"), "jVUZLIycAS");
  assert.equal(short("winter-ice-scraper"), "jVU157gC5I");
  assert.equal(short("winter-washer-fluid"), "jVU4brPawe");
  // 2027-01-01 신규 30번째 상품 — 추억의 핫도그 (대표 제공 단축링크 그대로)
  assert.equal(short("grocery-hotdog"), "jW0cnoCGtg");
  assert.equal(itemById["grocery-hotdog"].affiliateUrl, "https://link.coupang.com/a/jW0cnoCGtg");
  assert.equal(itemById["grocery-hotdog"].category, "grocery");
  assert.equal(itemById["grocery-hotdog"].order, 9);
  assert.equal(itemById["grocery-hotdog"].name, "우양 추억의 핫도그 (냉동), 80g, 2개, 5개입");
  assert.equal(itemById["grocery-hotdog"].price, 9990);
  assert.equal(itemById["grocery-hotdog"].checkedAt, "2027-01-01");
  assert.equal(itemById["grocery-hotdog"].priceVerified, true);
  assert.equal(itemById["grocery-hotdog"].unitPrice.count, 10);
  assert.equal(itemById["grocery-hotdog"].unitPrice.gramsEach, 80);
  assert.equal(itemById["grocery-hotdog"].unitPrice.perGrams, 100);
  assert.ok(String(itemById["grocery-hotdog"].priceSource).includes("lowchart.com"), "핫도그 출처");
  assert.equal(itemById["grocery-hotdog"].naverUrl, undefined, "네이버 링크 없음(듀얼 비교 대상 아님)");
  // 2026-12-31 홈플래닛 가습기: 기존 링크(jwdLiw8C28) → 대표 제공 새 링크로 교체 (같은 상품, 카드 1장)
  assert.equal(short("winter-humidifier"), "jVU5St4kWi");
  assert.ok(!urls.some((u) => u.endsWith("/jwdLiw8C28")), "가습기 옛 링크 제거");
  assert.equal(itemsJson.items.filter((it) => it.name === "홈플래닛 초음파 가습기 4L").length, 1);

  // 2026-12-31 추가 3종 · 가습기 갱신 값
  for (const [id, name, price] of [
    ["winter-frost-cover", "탐사 차량용 성에방지 커버", 7590],
    ["winter-ice-scraper", "엑스핏 차량용 성에제거기", 6790],
    ["winter-washer-fluid", "불스원 레인OK 워셔액 2개", 7730]
  ]) {
    assert.equal(itemById[id].name, name);
    assert.equal(itemById[id].price, price);
    assert.equal(itemById[id].category, "winter");
    assert.equal(itemById[id].checkedAt, "2026-12-31");
  }
  assert.equal(itemById["winter-washer-fluid"].unitPrice.count, 2);
  assert.equal(itemById["winter-frost-cover"].unitPrice, undefined);
  assert.equal(itemById["winter-ice-scraper"].unitPrice, undefined);
  assert.equal(itemById["winter-humidifier"].price, 23690);
  assert.equal(itemById["winter-humidifier"].checkedAt, "2026-12-31");

  assert.equal(itemById["grocery-coffee-mix"].name, "모카씨엔티 골드 마일드 커피믹스 12g 330개입");
  assert.equal(itemById["grocery-coffee-mix"].price, 36240);
  assert.equal(itemById["grocery-shin-ramen"].name, "농심 신라면 120g 30개");
  assert.equal(itemById["grocery-shin-ramen"].price, 22180);
  assert.equal(itemById["grocery-gas-hwal"].name, "동화약품 소다활 제로 탄산음료 매실맛 500ml 24개");
  assert.equal(itemById["grocery-gas-hwal"].price, 20600);
  assert.equal(itemById["grocery-samho-eomuk"].name, "삼호어묵 부산어묵 바른사각 240g");
  assert.equal(itemById["grocery-samho-eomuk"].price, 1440);
  assert.equal(itemById["grocery-samho-eomuk"].checkedAt, "2026-12-28");
  assert.equal(itemById["grocery-sweet-potato"].name, "국내산 햇 꿀고구마 1.5kg");
  assert.equal(itemById["grocery-sweet-potato"].price, 7990);
  assert.equal(itemById["grocery-sweet-potato"].checkedAt, "2026-12-28");
  assert.equal(itemById["grocery-pepsi-zero"].name, "펩시 콜라 제로슈거 라임향 1.25L, 12개");
  assert.equal(itemById["grocery-pepsi-zero"].price, 18300);
  assert.equal(itemById["grocery-pepsi-zero"].checkedAt, "2026-12-30", "12/30 03:59 확인(품절) — 더는 11/03 참고가가 아니다");
  assert.ok(!itemById["grocery-pepsi-zero"].priceNote.includes("11/3"), "펩시 옛 11/3 문구 제거");

  // 2026-12-31 실측 갱신 10종 — 공개 가격추적 사이트에서 확인한 가격·확인일·출처
  for (const [id, price, source] of [
    ["winter-humidifier", 23690, "thetiming.kr"],
    ["winter-hotpack", 14630, "thetiming.kr"],
    ["winter-electric-blanket", 27900, "thetiming.kr"],
    ["living-kitchen-towel", 6990, "thetiming.kr"],
    ["living-tape-cleaner", 10890, "thetiming.kr"],
    ["appliance-kettle", 9900, "thetiming.kr"],
    ["appliance-lint-remover", 11900, "thetiming.kr"],
    ["appliance-multitap", 14200, "thetiming.kr"],
    ["yearend-creatine", 24900, "thetiming.kr"],
    ["yearend-protein", 41220, "badakga.com"]
  ]) {
    assert.equal(itemById[id].price, price, `${id} 실측가`);
    assert.equal(itemById[id].checkedAt, "2026-12-31", `${id} 확인일`);
    assert.equal(itemById[id].priceVerified, true, `${id} 확인됨`);
    assert.ok(String(itemById[id].priceSource).includes(source), `${id} 출처`);
  }

  // 2027-01-01 링크-상품 불일치 2종 동기화 — 단축링크가 실제로 여는 쿠팡 상품(4737370566·8551691135) 기준
  const battery = itemById["living-battery"];
  assert.equal(battery.name, "벡셀 알카라인 AA 건전지 50개입");
  assert.equal(battery.price, 15970);
  assert.equal(battery.checkedAt, "2027-01-01");
  assert.equal(battery.priceVerified, true);
  assert.equal(battery.affiliateUrl, "https://link.coupang.com/a/jwdXTN17vw", "단축링크 원형 유지");
  assert.equal(battery.unitPrice.count, 50);
  assert.equal(battery.compare.coupangQty, 50);
  assert.equal(battery.compare.naverQty, 40);
  assert.ok(String(battery.priceSource).includes("naesigane.co.kr"), "벡셀 AA 출처");
  const calendar = itemById["yearend-calendar"];
  assert.equal(calendar.name, "2027년 벽걸이 음력 윤전 큰글씨 달력, 1개");
  assert.equal(calendar.price, 8900);
  assert.equal(calendar.checkedAt, "2027-01-01");
  assert.equal(calendar.priceVerified, true);
  assert.equal(calendar.affiliateUrl, "https://link.coupang.com/a/jwek1xpaHQ", "단축링크 원형 유지");
  assert.ok(String(calendar.priceSource).includes("salttae.kr"), "달력 출처");
  assert.ok(!itemsJson.items.some((it) => it.checkedAt <= "2026-12-16"), "12/16 이하 확인일 상품 0");
  assert.ok(itemsJson.items.every((it) => it.priceVerified !== false), "가격 미확인 상품 0");
  assert.ok(itemsJson.priceBasis.includes("2027-01-01") && !itemsJson.priceBasis.includes("미확인") && !itemsJson.priceBasis.includes("2026-11-03"), "priceBasis 갱신");
  assert.equal(itemsJson.updatedAt, "2027-01-01");

  // 조합 라벨·이유도 바뀐 이름·수량과 맞췄는지
  const stock = comboById["stock-up"];
  assert.deepEqual(stock.items.map((e) => e.label), ["모카씨엔티 330개입", "신라면 30개", "키친타월"]);
  assert.ok(!stock.reason.includes("맥심"));
  assert.ok(!stock.reason.includes("20개"));
  const night = comboById["winter-night-snack"];
  assert.deepEqual(night.items.map((e) => e.label), ["삼호어묵 바른사각 240g", "햇 꿀고구마 1.5kg", "제로슈거 라임 12개"]);
  // 묶음 합계
  assert.equal(itemsJson.bundle.total, itemById["newyear-tteokguk"].price + itemById["newyear-sagol"].price);
});
