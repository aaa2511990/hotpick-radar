// HotPick Radar — P0 UX 최소수정 검증 (딥링크 착지 · 네이버 꿀템 1탭 칩 · 개별 확인일 · 버튼 바로 위 고지문 · naver.me 원형)
// 실행: /workspace/.runtime/bin/node --test tests/*.test.mjs
// 실제 app.js를 가벼운 DOM 스텁 위에서 실행해 렌더 결과를 그대로 검사한다.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { cleanItemId, targetElementId, parseDeepLinkId, checkDateLabel, mmdd, headerDateBadge } from "../lib/ux.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");
const itemsJson = JSON.parse(read("data/items.json"));

const COUPANG_DISCLOSURE = "이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.";
const NAVER_DISCLOSURE = "이 포스팅은 네이버 쇼핑 커넥트 활동의 일환으로, 판매 발생 시 수수료를 제공받습니다.";

/* ── 1. 순수 함수: 딥링크 파싱 · 카드 id · 확인일 라벨 ── */
test("딥링크 파싱 — ?item= 우선, #item- 해시, 잘못된 값은 무시", () => {
  assert.equal(parseDeepLinkId("?item=np-hair-tint", ""), "np-hair-tint");
  assert.equal(parseDeepLinkId("?ref=th_p01&item=NewYear-Strawberry", ""), "newyear-strawberry");
  assert.equal(parseDeepLinkId("", "#item-newyear-strawberry"), "newyear-strawberry");
  assert.equal(parseDeepLinkId("?ref=th_p01", "#item-np-shower-head"), "np-shower-head");
  assert.equal(parseDeepLinkId("", "#naver-picks"), "");
  assert.equal(parseDeepLinkId("?item=<script>", ""), "");
  assert.equal(parseDeepLinkId("?item=", "#item-"), "");
  assert.equal(parseDeepLinkId("", ""), "");
});

test("카드 DOM id — 모든 상품·네이버 픽이 유효한 item-<id>로 변환된다", () => {
  assert.equal(targetElementId("newyear-strawberry"), "item-newyear-strawberry");
  assert.equal(targetElementId("np-hair-tint"), "item-np-hair-tint");
  assert.equal(targetElementId("bad id!"), "");
  assert.equal(cleanItemId("  NP-HAIR-TINT "), "np-hair-tint");

  const ids = [...itemsJson.items.map((i) => i.id), ...itemsJson.naver.picks.map((p) => p.id)];
  const domIds = ids.map(targetElementId);
  assert.equal(domIds.filter((x) => !x).length, 0, "빈 id 없음");
  assert.equal(new Set(domIds).size, domIds.length, "DOM id 중복 없음");
});

test("확인일 라벨 — checkedAt만 쓰고, 없을 때만 fallback, 둘 다 없으면 표기하지 않는다", () => {
  assert.equal(checkDateLabel("2026-12-28"), "12/28 확인");
  assert.equal(checkDateLabel("2026-12-30"), "12/30 확인");
  assert.equal(checkDateLabel("2026-11-03"), "11/3 확인");
  assert.equal(checkDateLabel(undefined, "2026-12-30"), "12/30 확인");
  assert.equal(checkDateLabel("2026-12-16", "2026-12-30"), "12/16 확인");
  assert.equal(checkDateLabel("", ""), "");
  assert.equal(checkDateLabel("아무날", null), "");
  assert.equal(checkDateLabel("2026-13-40"), "");
});

test("헤더 확인일 배지 — data.updatedAt·data.naver.updatedAt만으로 '쿠팡 MM/DD · 네이버 MM/DD'를 만든다", () => {
  assert.equal(mmdd("2026-12-28"), "12/28");
  assert.equal(mmdd("2026-01-05"), "01/05");
  assert.equal(mmdd("2026-13-40"), "");
  assert.equal(headerDateBadge("2026-12-28", "2026-12-30"), "쿠팡 12/28 · 네이버 12/30");
  assert.equal(headerDateBadge("2026-12-28", null), "쿠팡 12/28");
  assert.equal(headerDateBadge("", "2026-12-30"), "네이버 12/30");
  assert.equal(headerDateBadge(undefined, undefined), "");
});

/* ── 2. 가벼운 DOM 스텁으로 app.js 실제 렌더 검증 ── */
function makeEl(tag) {
  const el = {
    tagName: String(tag).toUpperCase(),
    id: "",
    className: "",
    children: [],
    parentNode: null,
    textContent: "",
    dataset: {},
    attrs: {},
    listeners: {},
    scrollCalls: 0,
    lastScroll: null,
    _html: ""
  };
  Object.defineProperty(el, "innerHTML", {
    get() { return el._html; },
    set(v) { el._html = String(v); el.children = []; }
  });
  el.classList = {
    add(c) { const s = new Set(el.className.split(/\s+/).filter(Boolean)); s.add(c); el.className = [...s].join(" "); },
    remove(c) { el.className = el.className.split(/\s+/).filter((x) => x && x !== c).join(" "); },
    contains(c) { return el.className.split(/\s+/).includes(c); }
  };
  el.appendChild = (c) => { if (c) { c.parentNode = el; el.children.push(c); } return c; };
  el.setAttribute = (k, v) => { el.attrs[k] = String(v); if (k === "id") el.id = String(v); };
  el.getAttribute = (k) => (k in el.attrs ? el.attrs[k] : null);
  el.addEventListener = (t, fn) => { (el.listeners[t] = el.listeners[t] || []).push(fn); };
  el.scrollIntoView = (opts) => { el.scrollCalls += 1; el.lastScroll = opts || null; };
  el.click = () => (el.listeners.click || []).forEach((fn) => fn({ target: el }));
  el.descendants = () => {
    const out = [];
    (function walk(n) { for (const c of n.children || []) { out.push(c); walk(c); } })(el);
    return out;
  };
  el.querySelectorAll = (sel) => {
    const classes = sel.split(".").filter(Boolean);
    return el.descendants().filter((n) => classes.every((c) => n.classList.contains(c)));
  };
  return el;
}

const skeletonIds = [
  "stampPill", "basisDate", "q", "combosSection", "combosTitle", "comboTrack", "timingBar",
  "noticeLine", "resultLine", "list", "empty", "naverPicks", "naverPicksTitle", "naverPicksSub",
  "naverPicksDisclosure", "naverPicksList", "quickRow"
];
const skel = Object.fromEntries(skeletonIds.map((id) => { const e = makeEl("div"); e.id = id; return [id, e]; }));
const tabsEl = makeEl("nav"); tabsEl.className = "tabs";
const created = [];
const documentStub = {
  getElementById(id) {
    if (skel[id]) return skel[id];
    for (const s of Object.values(skel)) for (const n of s.descendants()) if (n.id === id) return n;
    return null;
  },
  querySelector(sel) { return sel === ".tabs" ? tabsEl : null; },
  querySelectorAll(sel) {
    const classes = sel.split(".").filter(Boolean);
    const pool = [tabsEl, ...Object.values(skel).flatMap((s) => [s, ...s.descendants()])];
    return pool.filter((n) => classes.every((c) => n.classList.contains(c)));
  },
  createElement(tag) { const e = makeEl(tag); created.push(e); return e; }
};
const winListeners = {};
const sessionMap = new Map();
const locationStub = { search: "?item=np-hair-tint&ref=th_p01", hash: "" };
const apiCalls = [];

globalThis.document = documentStub;
globalThis.window = { addEventListener: (t, fn) => { (winListeners[t] = winListeners[t] || []).push(fn); } };
globalThis.location = locationStub;
globalThis.sessionStorage = {
  getItem: (k) => (sessionMap.has(k) ? sessionMap.get(k) : null),
  setItem: (k, v) => sessionMap.set(k, String(v))
};
globalThis.fetch = async (url, opts) => {
  apiCalls.push({ url: String(url), opts: opts || {} });
  if (String(url).includes("items.json")) return { ok: true, status: 200, json: async () => itemsJson };
  return { ok: true, status: 200, json: async () => ({ ok: true }) };
};

await import("../app.js");
await new Promise((r) => setTimeout(r, 30));

const cards = skel.list.children;
const pickCards = skel.naverPicksList.children;
const itemCards = Object.fromEntries(cards.map((li) => [li.id, li]));
const pickCardsById = Object.fromEntries(pickCards.map((li) => [li.id, li]));
const flat = (n) => n.descendants();

test("렌더 결과 — 쿠팡 30장·네이버 픽 8장 모두 item-<id> 착지 id를 가진다", () => {
  assert.equal(cards.length, 30);
  assert.equal(pickCards.length, 8);
  for (const it of itemsJson.items) assert.ok(itemCards["item-" + it.id], `쿠팡 카드 id ${it.id}`);
  for (const p of itemsJson.naver.picks) assert.ok(pickCardsById["item-" + p.id], `네이버 픽 카드 id ${p.id}`);
});

test("네이버 픽 8종 — 연출 썸네일 <img>(loading=lazy · alt=\"\")와 '연출' 라벨이 붙는다", () => {
  for (const p of itemsJson.naver.picks) {
    const li = pickCardsById["item-" + p.id];
    const thumb = flat(li).find((n) => n.classList.contains("thumb"));
    assert.ok(thumb, `${p.id}: 썸네일 컨테이너`);
    assert.equal(thumb.classList.contains("thumb--photo"), true, `${p.id}: 사진 썸네일 클래스`);
    const img = thumb.children.find((c) => c.tagName === "IMG");
    assert.ok(img, `${p.id}: <img> 렌더`);
    assert.equal(img.src, p.thumb, `${p.id}: 썸네일 경로`);
    assert.equal(img.loading, "lazy", `${p.id}: 지연 로딩`);
    assert.equal(img.alt, "", `${p.id}: 장식 대체텍스트`);
    const tag = thumb.children.find((c) => c.classList.contains("thumb-tag"));
    assert.ok(tag, `${p.id}: '연출' 라벨`);
    assert.equal(tag.textContent, "연출");
    assert.equal(thumb.textContent, "", `${p.id}: 이모지 텍스트 없음`);
  }
});

test("고지문 원문이 각 구매 버튼 '바로 위'에 붙는다 (쿠팡·네이버 모두)", () => {
  let coupangChecked = 0, naverChecked = 0;
  for (const li of cards) {
    const stack = li.children.find((c) => c.classList.contains("cta-stack"));
    assert.ok(stack, "cta-stack 있음");
    const i = stack.children.findIndex((c) => c.classList.contains("cta"));
    assert.ok(i > 0, "CTA 있음");
    const note = stack.children[i - 1];
    assert.ok(note.classList.contains("cta-note"), "CTA 바로 위가 고지문");
    assert.equal(note.textContent, COUPANG_DISCLOSURE);
    coupangChecked++;

    const box = stack.children.find((c) => c.classList.contains("naver-box"));
    if (box) {
      const j = box.children.findIndex((c) => c.classList.contains("cta"));
      assert.ok(j > 0, "네이버 CTA 있음");
      const nn = box.children[j - 1];
      assert.ok(nn.classList.contains("cta-note--naver"));
      assert.equal(nn.textContent, NAVER_DISCLOSURE);
      naverChecked++;
      assert.equal(box.children[j].href.startsWith("https://naver.me/"), true);
    }
  }
  assert.equal(coupangChecked, 30);
  assert.equal(naverChecked, 6, "듀얼 링크 6종 네이버 버튼 위 고지문");

  for (const li of pickCards) {
    const i = li.children.findIndex((c) => c.classList.contains("cta--naver"));
    assert.ok(i > 0, "네이버 픽 CTA 있음");
    const nn = li.children[i - 1];
    assert.ok(nn.classList.contains("cta-note--naver"));
    assert.equal(nn.textContent, NAVER_DISCLOSURE);
    assert.equal(li.children[i].href.startsWith("https://naver.me/"), true);
  }
});

test("카드는 가격 확인된 상품은 checkedAt에서 만든 'MM/DD 확인' 날짜를, 가격 미확인 상품(priceVerified:false)은 '쿠팡에서 가격 확인' 배지를 표시한다", () => {
  for (const it of itemsJson.items) {
    const li = itemCards["item-" + it.id];
    const cd = flat(li).find((n) => n.classList.contains("check-date"));
    assert.ok(cd, `${it.id} 확인일/배지 표시`);
    if (it.priceVerified === false) {
      // 낡은 날짜(12/16 확인 등) 대신 '쿠팡에서 가격 확인' 배지 — 지어낸 확인일을 보여 주지 않는다
      assert.equal(cd.textContent, "쿠팡에서 가격 확인", `${it.id} 미확인 배지`);
      assert.equal(cd.classList.contains("check-date--unverified"), true, `${it.id} 미확인 배지 클래스`);
      assert.ok(!/\d{1,2}\/\d{1,2}\s*확인/.test(cd.textContent), `${it.id} 낡은 날짜 노출 없음`);
    } else {
      assert.equal(cd.classList.contains("check-date--unverified"), false, `${it.id} 일반 확인일`);
      const [y, m, d] = it.checkedAt.split("-").map(Number);
      assert.equal(cd.textContent, `${m}/${d} 확인`, `${it.id} 확인일 값`);
    }
  }
  for (const p of itemsJson.naver.picks) {
    const li = pickCardsById["item-" + p.id];
    const cd = flat(li).find((n) => n.classList.contains("check-date"));
    assert.ok(cd, `${p.id} 확인일 표시`);
    const src = p.checkedAt || itemsJson.naver.updatedAt;
    const [y, m, d] = src.split("-").map(Number);
    assert.equal(cd.textContent, `${m}/${d} 확인`, `${p.id} 확인일 값`);
  }
});

test("12/16 이하 낡은 확인일 카드 0장 · 링크-상품 불일치 2종은 1/1 링크 상품 기준으로 동기화", () => {
  // 12/16 이하 확인일이 남은 상품 없음(가격 미확인 상품 0)
  const old = itemsJson.items.filter((it) => it.checkedAt <= "2026-12-16");
  assert.equal(old.length, 0);
  assert.ok(itemsJson.items.every((it) => it.priceVerified !== false), "미확인 상품 0");

  // 2027-01-01 동기화 2종 — 단축링크가 실제로 여는 상품명·가격·단위가격·확인일
  for (const [id, name, price] of [
    ["living-battery", "벡셀 알카라인 AA 건전지 50개입", 15970],
    ["yearend-calendar", "2027년 벽걸이 음력 윤전 큰글씨 달력, 1개", 8900]
  ]) {
    const it = itemsJson.items.find((x) => x.id === id);
    assert.equal(it.name, name, `${id} 링크 상품명`);
    assert.equal(it.price, price, `${id} 링크 상품가`);
    assert.equal(it.checkedAt, "2027-01-01", `${id} 확인일`);
    assert.notEqual(it.priceVerified, false, `${id} 확인됨`);
    assert.ok(typeof it.priceSource === "string" && it.priceSource.length > 0, `${id} 출처 기록`);
    const li = itemCards["item-" + id];
    const label = flat(li).find((n) => n.classList.contains("price-label"));
    assert.equal(label.textContent, "확인가", `${id} 확인가 라벨`);
    const cd = flat(li).find((n) => n.classList.contains("check-date"));
    assert.equal(cd.textContent, "1/1 확인", `${id} 카드 확인일`);
    assert.equal(cd.classList.contains("check-date--unverified"), false, `${id} 미확인 배지 없음`);
    assert.ok(flat(li).find((n) => n.classList.contains("signal")), `${id} 안내줄 있음`);
  }
  // 듀얼 링크인 벡셀 AA만 비교 바(50알 15,970원 vs 네이버 40입 20,900원 → 쿠팡 유리) — 달력은 단일 쿠팡 링크
  const battCompare = flat(itemCards["item-living-battery"]).find((n) => n.classList.contains("compare"));
  assert.ok(battCompare, "벡셀 AA 비교 바 있음");
  const battBadge = battCompare.descendants().find((n) => n.classList.contains("compare-badge"));
  assert.equal(battBadge.textContent, "쿠팡 유리 · 39% 저렴");
  assert.equal(flat(itemCards["item-yearend-calendar"]).find((n) => n.classList.contains("compare")), undefined, "달력 비교 바 없음");
  // 벡셀 AA 50알 15,970원 → 개당 약 319원
  const battUnit = flat(itemCards["item-living-battery"]).find((n) => n.classList.contains("unit-price"));
  assert.ok(battUnit, "벡셀 AA 단위가격");
  assert.equal(battUnit.textContent, "개당 약 319원");
  // 달력 카드에 옛 상품명('숫자 카렌다')이 남지 않는다
  const calText = flat(itemCards["item-yearend-calendar"]).map((n) => n.textContent || n.innerHTML).join(" | ");
  assert.ok(calText.includes("2027년 벽걸이 음력 윤전 큰글씨 달력"), calText);
  assert.ok(!calText.includes("숫자 카렌다"), calText);

  // 실측 갱신 10종 — 2026-12-31 확인 · 확인가 라벨 · 출처 기록
  const refreshed = {
    "winter-humidifier": 23690,
    "winter-hotpack": 14630,
    "winter-electric-blanket": 27900,
    "living-kitchen-towel": 6990,
    "living-tape-cleaner": 10890,
    "appliance-kettle": 9900,
    "appliance-lint-remover": 11900,
    "appliance-multitap": 14200,
    "yearend-creatine": 24900,
    "yearend-protein": 41220
  };
  for (const [id, price] of Object.entries(refreshed)) {
    const it = itemsJson.items.find((x) => x.id === id);
    assert.equal(it.price, price, `${id} 실측가`);
    assert.equal(it.checkedAt, "2026-12-31", `${id} 확인일`);
    assert.notEqual(it.priceVerified, false, `${id} 확인됨`);
    assert.ok(typeof it.priceSource === "string" && it.priceSource.length > 0, `${id} 출처 기록`);
    const li = itemCards["item-" + id];
    const cd = flat(li).find((n) => n.classList.contains("check-date"));
    assert.equal(cd.textContent, "12/31 확인", `${id} 카드 확인일`);
    const label = flat(li).find((n) => n.classList.contains("price-label"));
    assert.equal(label.textContent, "확인가", `${id} 확인가 라벨`);
  }

  // 펩시제로 — 12/30 03:59 확인 18,300원(품절)
  const pepsi = itemsJson.items.find((x) => x.id === "grocery-pepsi-zero");
  assert.equal(pepsi.price, 18300);
  assert.equal(pepsi.checkedAt, "2026-12-30");
  const pepsiCd = flat(itemCards["item-grocery-pepsi-zero"]).find((n) => n.classList.contains("check-date"));
  assert.equal(pepsiCd.textContent, "12/30 확인");

  // 기준일 안내 — 확인된 날짜만(12/16 없음 · 1/1 포함)
  assert.equal(skel.basisDate.textContent, "2026-12-28 · 2026-12-30 · 2026-12-31 · 2027-01-01");
});

test("갱신된 카드(가습기 포함)에 12/16 기록 문구가 남지 않는다 — DESC/SIGNAL 모두 실측 기준", () => {
  const ids = [
    "winter-humidifier", "winter-hotpack", "winter-electric-blanket", "living-kitchen-towel",
    "living-tape-cleaner", "appliance-kettle", "appliance-lint-remover", "appliance-multitap",
    "yearend-creatine", "yearend-protein"
  ];
  const legacy = ["58일", "74%", "12/16", "12/15", "12/14", "TOP10 20일", "110일", "45일", "38일", "지금은 비쌈"];
  for (const id of ids) {
    const li = itemCards["item-" + id];
    const text = flat(li).map((n) => n.textContent).join(" | ");
    for (const bad of legacy) assert.ok(!text.includes(bad), `${id} 카드에 옛 문구 '${bad}' 없음: ${text}`);
    const it = itemsJson.items.find((x) => x.id === id);
    assert.ok(!String(it.priceNote).includes("12/16"), `${id} priceNote에 옛 날짜 없음`);
    assert.ok(!String(it.point).match(/12\/1[0-6]|TOP10에|어제|지금/), `${id} point에 옛 기록 문구 없음`);
  }
  // 가습기: '58일 기록 중 74% 날보다 쌈' → 12/31 실측 기준으로 정돈
  const humText = flat(itemCards["item-winter-humidifier"]).map((n) => n.textContent).join(" | ");
  assert.ok(humText.includes("추적 최저 21,990원"), humText);
  assert.ok(!humText.includes("58일"), humText);
});

test("네이버 꿀템 1탭 칩 — 동적 개수(8) 표시 · 누르면 네이버 섹션으로 스크롤", () => {
  assert.equal(skel.quickRow.hidden, false);
  const chip = skel.quickRow.children[0];
  assert.ok(chip.classList.contains("naver-jump"));
  assert.equal(chip.innerHTML.includes("네이버 꿀템"), true);
  assert.equal(chip.innerHTML.includes("(" + itemsJson.naver.picks.length + ")"), true);
  assert.equal(chip.getAttribute("aria-controls"), "naverPicks");
  chip.click();
  assert.equal(skel.naverPicks.scrollCalls, 1);
  assert.equal(skel.naverPicks.lastScroll.block, "start");
});

test("딥링크 착지 — ?item=np-hair-tint 로 들어오면 해당 카드가 헤더 바로 아래(상단)로 즉시 스크롤된다", () => {
  const target = pickCardsById["item-np-hair-tint"];
  assert.equal(target.classList.contains("is-target"), true);
  assert.ok(target.scrollCalls >= 1);
  assert.equal(target.lastScroll.block, "start");
  assert.equal(target.lastScroll.behavior, "instant");
});

test("헤더 배지 — 렌더 후 data.updatedAt·data.naver.updatedAt 기준 '쿠팡 01/01 · 네이버 12/30'", () => {
  assert.equal(skel.stampPill.textContent, headerDateBadge(itemsJson.updatedAt, itemsJson.naver.updatedAt));
  assert.equal(skel.stampPill.textContent, "쿠팡 01/01 · 네이버 12/30");
});

test("신규 반려동물 상품 카드 — 실물 사진 썸네일 · 단위가격 한 줄 · 대표 제공 단축링크", () => {
  const it = itemsJson.items.find((x) => x.id === "pet-cat-treat");
  assert.ok(it, "pet-cat-treat 항목 있음");
  assert.equal(it.category, "pet");
  assert.ok(itemsJson.categories.some((c) => c.id === "pet" && c.label === "반려동물"));

  const li = itemCards["item-pet-cat-treat"];
  assert.ok(li, "pet-cat-treat 카드 렌더");

  // 실물 사진 썸네일 <img> (320px WebP · loading=lazy · alt="")
  const thumb = flat(li).find((n) => n.classList.contains("thumb"));
  assert.equal(thumb.classList.contains("thumb--photo"), true, "사진 썸네일 클래스");
  const img = thumb.children.find((c) => c.tagName === "IMG");
  assert.ok(img, "<img> 렌더");
  assert.equal(img.src, "assets/thumbs/pet-cat-treat.webp");
  assert.equal(img.loading, "lazy");
  assert.equal(img.alt, "");
  assert.equal(thumb.textContent, "", "이모지 텍스트 없음");

  // 단위가격 한 줄 — 모바일 2열 카드에서도 보이게 카드 안에 렌더
  const unit = flat(li).find((n) => n.classList.contains("unit-price"));
  assert.ok(unit, ".unit-price 렌더");
  assert.equal(unit.textContent, "개당 약 280원 · 10g당 약 140원");

  // 제휴 링크는 대표 제공 단축링크 그대로
  const cta = flat(li).find((n) => n.classList.contains("cta"));
  assert.equal(cta.href, "https://link.coupang.com/a/jVT6SWcILs");
  assert.ok(cta.rel.includes("sponsored"));
});

test("신규 추억의 핫도그 카드(30번째) — 실제 링크·가격·단위가격·확인일", () => {
  const it = itemsJson.items.find((x) => x.id === "grocery-hotdog");
  assert.ok(it, "grocery-hotdog 항목 있음");
  assert.equal(it.category, "grocery");
  assert.equal(it.order, 9);

  const li = itemCards["item-grocery-hotdog"];
  assert.ok(li, "grocery-hotdog 카드 렌더");
  const cta = flat(li).find((c) => c.classList.contains("cta"));
  assert.equal(cta.href, "https://link.coupang.com/a/jW0cnoCGtg");
  assert.ok(cta.rel.includes("sponsored"));

  const price = flat(li).find((n) => n.classList.contains("price"));
  assert.ok(price.innerHTML.includes("9,990"), "가격 9,990원 렌더");
  const label = flat(li).find((n) => n.classList.contains("price-label"));
  assert.equal(label.textContent, "확인가");
  const cd = flat(li).find((n) => n.classList.contains("check-date"));
  assert.equal(cd.textContent, "1/1 확인");
  assert.equal(cd.classList.contains("check-date--unverified"), false);

  // 80g×10개 = 800g · 9,990원 → 개당 약 999원 · 100g당 약 1,249원
  const unit = flat(li).find((n) => n.classList.contains("unit-price"));
  assert.ok(unit, "핫도그 .unit-price 렌더");
  assert.equal(unit.textContent, "개당 약 999원 · 100g당 약 1,249원");
  // 단일 쿠팡 링크 → 비교 바 없음
  assert.equal(flat(li).find((n) => n.classList.contains("compare")), undefined, "핫도그 비교 바 없음");
});

test("신규 차량·한파 3종 + 홈플래닛 가습기 링크 갱신 — 카드 렌더·단위가격 · 중복 카드 없음", () => {
  assert.equal(itemsJson.items.length, 30);
  const expected = {
    "winter-frost-cover": { url: "https://link.coupang.com/a/jVUZLIycAS", price: 7590, name: "탐사 차량용 성에방지 커버" },
    "winter-ice-scraper": { url: "https://link.coupang.com/a/jVU157gC5I", price: 6790, name: "엑스핏 차량용 성에제거기" },
    "winter-washer-fluid": { url: "https://link.coupang.com/a/jVU4brPawe", price: 7730, name: "불스원 레인OK 워셔액 2개" },
    "winter-humidifier": { url: "https://link.coupang.com/a/jVU5St4kWi", price: 23690, name: "홈플래닛 초음파 가습기 4L" }
  };
  for (const [id, exp] of Object.entries(expected)) {
    const it = itemsJson.items.find((x) => x.id === id);
    assert.ok(it, `${id} 항목 존재`);
    assert.equal(it.category, "winter");
    assert.equal(it.name, exp.name);
    assert.equal(it.price, exp.price);
    assert.equal(it.affiliateUrl, exp.url);
    assert.equal(it.checkedAt, "2026-12-31");
    const li = itemCards["item-" + id];
    assert.ok(li, `${id} 카드 렌더`);
    const cta = flat(li).find((c) => c.classList.contains("cta"));
    assert.equal(cta.href, exp.url, `${id} CTA 링크`);
    assert.ok(cta.rel.includes("sponsored"));
    const cd = flat(li).find((n) => n.classList.contains("check-date"));
    assert.equal(cd.textContent, "12/31 확인", `${id} 확인일`);
  }

  // 워셔액 2개 → 개당 약 3,865원 (확인된 개수만 계산, 용량은 넣지 않음)
  const unit = flat(itemCards["item-winter-washer-fluid"]).find((n) => n.classList.contains("unit-price"));
  assert.ok(unit, "워셔액 .unit-price 렌더");
  assert.equal(unit.textContent, "개당 약 3,865원");
  for (const id of ["winter-frost-cover", "winter-ice-scraper"]) {
    assert.equal(flat(itemCards["item-" + id]).find((n) => n.classList.contains("unit-price")), undefined, `${id} 단위가격 없음`);
  }

  // 홈플래닛 초음파 가습기 4L 카드는 1장만 (중복 카드 없음)
  const humidifierCards = cards.filter((li) => {
    const nm = flat(li).find((n) => n.classList.contains("name"));
    return nm && nm.textContent === "홈플래닛 초음파 가습기 4L";
  });
  assert.equal(humidifierCards.length, 1);
  assert.equal(humidifierCards[0].id, "item-winter-humidifier");
});

test("딥링크 착지 — ?item=<쿠팡 id> + ?ref= · 해시 변경 · 없는 id 처리", () => {
  locationStub.search = "?item=newyear-strawberry&ref=th_p01"; locationStub.hash = "";
  (winListeners.hashchange || []).forEach((fn) => fn());
  const target = itemCards["item-newyear-strawberry"];
  assert.equal(target.classList.contains("is-target"), true);
  assert.equal(pickCardsById["item-np-hair-tint"].classList.contains("is-target"), false, "이전 강조 해제");
  assert.equal(target.lastScroll.block, "start");
  assert.equal(target.lastScroll.behavior, "instant");

  // 카테고리 필터로 화면에 없는 상품도 전체 보기로 되돌려 착지한다
  const winterTab = tabsEl.children.find((b) => b.dataset.category === "winter");
  winterTab.click();
  assert.equal(skel.list.children.length, 6, "겨울 탭 6개");
  locationStub.search = ""; locationStub.hash = "#item-living-battery";
  (winListeners.hashchange || []).forEach((fn) => fn());
  const back = skel.list.children.find((li) => li.id === "item-living-battery");
  assert.ok(back, "필터 해제 후 대상 카드 존재");
  assert.equal(back.classList.contains("is-target"), true);

  // 없는 id는 조용히 무시
  locationStub.search = "?item=no-such-item"; locationStub.hash = "";
  (winListeners.hashchange || []).forEach((fn) => fn());
  assert.equal(documentStub.querySelectorAll(".card.is-target").length, 0);
});

test("추적 — ?ref=th_p01 이 방문에 실리고, 상품·네이버 클릭에도 같은 ref가 붙는다", () => {
  const visit = apiCalls.find((c) => c.url === "/api/event" && JSON.parse(c.opts.body).event === "visit");
  assert.ok(visit, "방문 이벤트 전송");
  const vb = JSON.parse(visit.opts.body);
  assert.equal(vb.ref, "th_p01", "?ref=th_p01 보존");
  assert.match(vb.sid, /^[a-zA-Z0-9_-]{8,32}$/);

  const coupangCta = itemCards["item-newyear-strawberry"].children
    .find((c) => c.classList.contains("cta-stack")).children.find((c) => c.classList.contains("cta"));
  coupangCta.click();
  const pickCta = pickCards[0].children.find((c) => c.classList.contains("cta--naver"));
  pickCta.click();
  const clicks = apiCalls.filter((c) => c.url === "/api/event").map((c) => JSON.parse(c.opts.body))
    .filter((b) => b.event === "product_click");
  assert.equal(clicks.length, 2);
  assert.equal(clicks[0].id, "newyear-strawberry");
  assert.equal(clicks[0].category, "newyear");
  assert.equal(clicks[0].ref, "th_p01");
  assert.equal(clicks[1].id, itemsJson.naver.picks[0].id);
  assert.equal(clicks[1].category, "naver-pick");
  assert.equal(clicks[1].ref, "th_p01");
});

/* ── 3. 소스 불변식: naver.me 원형 유지 · 금지 문구 없음 · 고지문 원문 ── */
test("naver.me 링크에 UTM·쿼리를 붙이지 않고, 금지 문구·내부 수수료 필드가 UI에 없다", () => {
  for (const it of itemsJson.items.filter((i) => i.naverUrl)) {
    assert.match(it.naverUrl, /^https:\/\/naver\.me\/[A-Za-z0-9]+$/, it.id);
  }
  for (const p of itemsJson.naver.picks) assert.match(p.url, /^https:\/\/naver\.me\/[A-Za-z0-9]+$/, p.id);

  const appJs = read("app.js");
  assert.ok(appJs.includes('a.href = item.naverUrl;'));
  assert.ok(appJs.includes('a.href = p.url;'));
  assert.ok(!/naverUrl\s*[+]|p\.url\s*[+]|searchParams\.(set|append)|utm_[a-z]+\s*=/i.test(appJs), "URL 가공 없음");
  assert.ok(appJs.includes(COUPANG_DISCLOSURE) && appJs.includes(NAVER_DISCLOSURE));
  assert.ok(!/\.rate\b|\.expected\b|extraRate|고수수료|예상 수익|수수료율/.test(appJs));

  const html = read("index.html");
  assert.ok(html.includes(COUPANG_DISCLOSURE) && html.includes(NAVER_DISCLOSURE), "상단·하단 고지문 유지");
  assert.ok(html.includes('id="quickRow"'), "1탭 칩 컨테이너");
});

/* ── 4. 공통 고지문 위치 · 헤더 배지 · 착지 스크롤 불변식 ── */
test("공통 고지문(#noticeLine)이 '같이 사면 좋은 조합 4선'(#combosSection)보다 위에 렌더된다", () => {
  const html = read("index.html");
  const noticeAt = html.indexOf('id="noticeLine"');
  const combosAt = html.indexOf('id="combosSection"');
  const cardsAt = html.indexOf('id="list"');
  assert.ok(noticeAt > 0 && combosAt > 0 && cardsAt > 0);
  assert.ok(noticeAt < combosAt, "고지문이 조합 캐러셀보다 먼저(위)에 있다");
  assert.ok(combosAt < cardsAt, "조합 캐러셀은 상품 목록보다 위");
  const noticeBlock = html.slice(noticeAt, combosAt);
  // 공통 고지문은 두 원문을 " · "로 이어 붙인 한 줄(첫 문장 마침표 자리에 구분점)
  assert.ok(noticeBlock.includes(COUPANG_DISCLOSURE.replace(/\.$/, "")), "공통 고지문에 쿠팡 원문");
  assert.ok(noticeBlock.includes(NAVER_DISCLOSURE.replace(/\.$/, "")), "공통 고지문에 네이버 원문");
  assert.ok(html.includes('id="quickRow"') && html.indexOf('id="quickRow"') < noticeAt, "1탭 칩 아래·조합 위");
});

test("헤더 배지·딥링크 착지 — 정적 날짜 하드코딩 없음 · instant/start · scroll-margin-top", () => {
  const html = read("index.html");
  const pill = html.slice(html.indexOf('id="stampPill"'), html.indexOf("</span>", html.indexOf('id="stampPill"')));
  assert.ok(!/\d{1,2}\/\d{1,2}/.test(pill), `헤더 배지에 정적 날짜 없음: ${pill}`);
  assert.ok(!/\d{4}-\d{2}-\d{2}/.test(pill), "헤더 배지에 정적 ISO 날짜 없음");

  const appJs = read("app.js");
  assert.ok(appJs.includes('behavior: "instant", block: "start"'), "즉시 상단 정렬 착지");
  assert.ok(!/scrollIntoView\(\{[^}]*block:\s*"center"/.test(appJs), "center 정렬 스크롤 없음");

  const css = read("styles.css");
  const m = css.match(/\.card\s*\{ scroll-margin-top:\s*(\d+)px; \}/);
  assert.ok(m, ".card scroll-margin-top 지정");
  const smt = Number(m[1]);
  assert.ok(smt >= 58 && smt <= 62, `모바일 scroll-margin-top ${smt}px: 카드 강조 테두리(smt-6)가 헤더(53px) 아래 · 이전 카드 끝(smt-10)이 헤더에 덮임`);
  assert.match(css, /@media \(min-width: 860px\)[\s\S]*\.card \{ padding: 14px; scroll-margin-top: 66px; \}/, "데스크톱 헤더(57px) 보정");
});
