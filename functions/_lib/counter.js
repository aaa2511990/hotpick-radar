// HotPick Radar — 자체 카운터 공용 유틸 (Cloudflare Pages Functions, 0원 KV)
// 파일 경로가 functions/_lib/ 이라 Pages 라우터에 노출되지 않는다(공용 코드 전용).
// 원칙: 개인정보를 저장하지 않는다. IP·User-Agent 원문·쿠키는 어디에도 남기지 않고,
//       이벤트 이름 · 유입 출처(ref) · 상품/조합 id · 날짜별 집계 숫자만 센다.

export const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
export const DAY_KEY_PREFIX = "day:";        // day:YYYY-MM-DD (KST)
export const SESSION_KEY_PREFIX = "sess:";    // sess:<random sid> — 같은 브라우저 세션 방문 중복 방지(값 "1", 24시간 뒤 자동 삭제)
export const DAY_TTL_SECONDS = 60 * 60 * 24 * 180;      // 날짜별 집계 180일 보관
export const SESSION_TTL_SECONDS = 60 * 60 * 24;        // 세션 표시 24시간 보관
export const MAX_BODY_CHARS = 2048;
export const MAX_DISTINCT_KEYS = 200;                    // 날짜별 products/combos 등 map 키 상한(비정상 폭주 방지)

export const EVENTS = new Set(["visit", "product_click", "combo_click", "widget_impression"]);
export const WIDGET_PLACEMENTS = ["top", "bottom"];

export const DEFAULT_ALLOWED_ORIGINS = ["https://hotpick-radar.pages.dev"];
// 같은 Pages 프로젝트의 미리보기 배포(<hash>.hotpick-radar.pages.dev)도 같은 사이트로 본다.
const OWN_PAGES_ORIGIN_RE = /^https:\/\/([a-z0-9-]+\.)?hotpick-radar\.pages\.dev$/;

const REF_RE = /^[a-z0-9_-]{1,24}$/;
const ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const COMBO_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/;
const CAT_RE = /^[a-z0-9][a-z0-9_-]{0,23}$/;
const SID_RE = /^[a-zA-Z0-9_-]{8,32}$/;
const COUNT_KEY_RE = /^[a-zA-Z0-9_-]{1,64}$/;

// 봇·크롤러·미리보기·모니터링 UA. (일반 브라우저 UA에는 걸리지 않도록 명시 목록만 쓴다)
const BOT_UA_RE = /(googlebot|bingbot|yandexbot|baiduspider|duckduckbot|slurp|facebookexternalhit|twitterbot|slackbot|discordbot|telegrambot|whatsapp|applebot|semrushbot|ahrefsbot|mj12bot|petalbot|gptbot|claudebot|anthropic-ai|ccbot|bytespider|perplexitybot|amazonbot|headlesschrome|puppeteer|playwright|phantomjs|lighthouse|pagespeed|curl\/|wget\/|python-|node-fetch|undici|go-http-client|okhttp|postmanruntime|insomnia|uptime|pingdom|statuscake)/i;

/* ── 날짜(KST) ── */
export function kstDateString(ms = Date.now()) {
  return new Date(Number(ms) + KST_OFFSET_MS).toISOString().slice(0, 10);
}

export function shiftDate(dateStr, deltaDays) {
  const p = String(dateStr).split("-").map(Number);
  const t = Date.UTC(p[0], p[1] - 1, p[2]) + deltaDays * 86400000;
  return new Date(t).toISOString().slice(0, 10);
}

/** 최근 `days`일 목록(오름차순, 마지막이 오늘 KST). */
export function dateRangeKst(days, nowMs = Date.now()) {
  const end = kstDateString(nowMs);
  const out = [];
  for (let i = days - 1; i >= 0; i--) out.push(shiftDate(end, -i));
  return out;
}

/* ── 입력 정규화·검증 ── */
/** 유입 출처: 소문자·trim 뒤 영문/숫자/_/- 1~24자만 인정. 그 외는 "". */
export function cleanRef(v) {
  const s = String(v == null ? "" : v).trim().toLowerCase();
  return REF_RE.test(s) ? s : "";
}

/** ?ref= → utm_source= 순서로 보고, 없거나 이상하면 "direct". */
export function pickRef(body) {
  const b = body && typeof body === "object" ? body : {};
  return cleanRef(b.ref) || cleanRef(b.utm_source) || "direct";
}

/** 빈 UA·너무 짧은 UA·알려진 봇/도구 UA는 세지 않는다. */
export function isBotUA(ua) {
  const s = String(ua == null ? "" : ua).trim();
  if (s.length < 5) return true;
  return BOT_UA_RE.test(s);
}

export function isValidEventPayload(body) {
  return validateEvent(body).ok;
}

/** 이벤트 본문 검증. 성공 시 { ok:true, value }, 실패 시 { ok:false, reason }. */
export function validateEvent(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, reason: "bad_json" };
  const event = typeof body.event === "string" ? body.event : "";
  if (!EVENTS.has(event)) return { ok: false, reason: "bad_event" };

  const out = { event, ref: pickRef(body) };

  if (body.sid != null && body.sid !== "") {
    if (typeof body.sid !== "string" || !SID_RE.test(body.sid)) return { ok: false, reason: "bad_sid" };
    out.sid = body.sid;
  }

  if (event === "product_click") {
    const id = typeof body.id === "string" ? body.id : "";
    if (!ID_RE.test(id)) return { ok: false, reason: "bad_id" };
    out.id = id;
    const cat = typeof body.category === "string" ? body.category : "";
    out.category = CAT_RE.test(cat) ? cat : "unknown";
  } else if (event === "combo_click") {
    const comboId = typeof body.comboId === "string" ? body.comboId : "";
    if (!COMBO_RE.test(comboId)) return { ok: false, reason: "bad_combo_id" };
    out.comboId = comboId;
    const itemId = typeof body.itemId === "string" ? body.itemId : "";
    out.itemId = ID_RE.test(itemId) ? itemId : "";
  }

  if (event === "widget_impression") {
    if (!WIDGET_PLACEMENTS.includes(body.placement)) return { ok: false, reason: "bad_placement" };
    out.placement = body.placement;
  }

  return { ok: true, value: out };
}

/* ── 응답·CORS ── */
export function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders
    }
  });
}

export function originAllowed(origin, env) {
  if (!origin) return false;
  if (OWN_PAGES_ORIGIN_RE.test(origin)) return true;
  const raw = env && env.ALLOWED_ORIGINS ? String(env.ALLOWED_ORIGINS) : DEFAULT_ALLOWED_ORIGINS.join(",");
  const list = raw.split(",").map((s) => s.trim()).filter(Boolean);
  return list.includes("*") || list.includes(origin);
}

/** 허용한 Origin에만 CORS 헤더를 붙인다(같은 origin 요청 포함). 그 외 Origin에는 아무 헤더도 없다. */
export function corsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  if (!origin || !originAllowed(origin, env)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Vary": "Origin"
  };
}

export async function readJsonBody(request, maxChars = MAX_BODY_CHARS) {
  let text = "";
  try {
    text = await request.text();
  } catch (_) {
    return { ok: false, reason: "bad_body" };
  }
  if (text.length > maxChars) return { ok: false, reason: "body_too_large" };
  if (!text.trim()) return { ok: false, reason: "empty_body" };
  let value;
  try {
    value = JSON.parse(text);
  } catch (_) {
    return { ok: false, reason: "bad_json" };
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false, reason: "bad_json" };
  return { ok: true, value };
}

/* ── 날짜별 집계 객체 ── */
export function cleanCountMap(obj, maxKeys = MAX_DISTINCT_KEYS) {
  const out = {};
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return out;
  let n = 0;
  for (const k of Object.keys(obj)) {
    if (n >= maxKeys) break;
    const key = String(k);
    if (!COUNT_KEY_RE.test(key)) continue;
    const v = Number(obj[k]);
    if (Number.isFinite(v) && v > 0) {
      out[key] = Math.floor(v);
      n++;
    }
  }
  return out;
}

export function sumValues(obj) {
  let s = 0;
  for (const k of Object.keys(obj)) s += Number(obj[k]) || 0;
  return s;
}

export function emptyDay() {
  return { total: 0, clicks: 0, refs: {}, products: {}, combos: {}, categories: {}, clickRefs: {}, updatedAt: "" };
}

export function normalizeDay(raw) {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const products = cleanCountMap(r.products);
  const combos = cleanCountMap(r.combos);
  const derivedClicks = sumValues(products) + sumValues(combos);
  const storedClicks = Number(r.clicks);
  return {
    total: Math.max(0, Math.floor(Number(r.total) || 0)),
    clicks: Number.isFinite(storedClicks) && storedClicks >= 0 ? Math.floor(storedClicks) : derivedClicks,
    refs: cleanCountMap(r.refs),
    products,
    combos,
    categories: cleanCountMap(r.categories),
    clickRefs: cleanCountMap(r.clickRefs),
    updatedAt: typeof r.updatedAt === "string" ? r.updatedAt.slice(0, 40) : ""
  };
}

/** KV read 폴백: 'json' 타입을 지원하지 않는 Mock/구현도 문자열 JSON을 직접 파싱한다. */
export async function kvGetJson(kv, key) {
  try {
    const v = await kv.get(key, "json");
    if (typeof v === "string") {
      try { return JSON.parse(v); } catch (_) { return null; }
    }
    return v == null ? null : v;
  } catch (_) {
    try {
      const v = await kv.get(key);
      if (v == null) return null;
      return typeof v === "string" ? JSON.parse(v) : v;
    } catch (_e) {
      return null;
    }
  }
}

export function widgetDayKey(date, placement) {
  return "widget:" + date + ":" + placement;
}

export async function readDay(kv, date) {
  const raw = await kvGetJson(kv, DAY_KEY_PREFIX + date);
  return raw ? normalizeDay(raw) : emptyDay();
}

/* ── 같은 isolate 안에서 같은 날짜 키의 read-modify-write를 직렬화(원자적에 가깝게) ── */
const keyLocks = new Map();

export function withKeyLock(key, fn) {
  const prev = keyLocks.get(key) || Promise.resolve();
  const run = prev.catch(() => {}).then(fn);
  const tail = run.catch(() => {});
  keyLocks.set(key, tail);
  tail.then(() => {
    if (keyLocks.get(key) === tail) keyLocks.delete(key);
  });
  return run;
}

/** 날짜별 KV 집계에 이벤트 하나를 더한다. KV는 무료 티어, read-modify-write를 키 단위로 직렬화. */
export async function recordEvent(env, ev, nowMs = Date.now()) {
  const kv = env && env.HOTPICK_EVENTS;
  if (!kv) return { ok: false, reason: "kv_not_bound" };

  const date = kstDateString(nowMs);
  if (ev.event === "widget_impression") {
    const key = widgetDayKey(date, ev.placement);
    return withKeyLock(key, async () => {
      const count = Number(await kv.get(key)) || 0;
      await kv.put(key, String(count + 1), { expirationTtl: DAY_TTL_SECONDS });
      return { ok: true, date };
    });
  }

  const key = DAY_KEY_PREFIX + date;

  // 같은 브라우저 세션(sid)의 방문은 KV에 1일 표시를 남겨 한 번만 센다.
  if (ev.event === "visit" && ev.sid) {
    const skey = SESSION_KEY_PREFIX + ev.sid;
    try {
      const seen = await kv.get(skey);
      if (seen) return { ok: true, dedup: true, date };
      await kv.put(skey, "1", { expirationTtl: SESSION_TTL_SECONDS });
    } catch (_) { /* 세션 표시 실패는 카운트를 막지 않는다 */ }
  }

  return withKeyLock(key, async () => {
    const cur = await kvGetJson(kv, key);
    const day = normalizeDay(cur);

    if (ev.event === "visit") {
      day.total += 1;
      day.refs[ev.ref] = (day.refs[ev.ref] || 0) + 1;
    } else if (ev.event === "product_click") {
      addBounded(day.products, ev.id);
      day.categories[ev.category] = (day.categories[ev.category] || 0) + 1;
      day.clickRefs[ev.ref] = (day.clickRefs[ev.ref] || 0) + 1;
      day.clicks += 1;
    } else if (ev.event === "combo_click") {
      addBounded(day.combos, ev.comboId);
      day.clickRefs[ev.ref] = (day.clickRefs[ev.ref] || 0) + 1;
      day.clicks += 1;
    }

    day.updatedAt = new Date(nowMs).toISOString();
    await kv.put(key, JSON.stringify(day), { expirationTtl: DAY_TTL_SECONDS });
    return { ok: true, date };
  });
}

function addBounded(map, key) {
  if (Object.prototype.hasOwnProperty.call(map, key)) {
    map[key] += 1;
    return;
  }
  if (Object.keys(map).length >= MAX_DISTINCT_KEYS) return; // 새 키 폭주 방지(기존 키는 계속 증가)
  map[key] = 1;
}

/* ── 조회 인증(STATS_KEY가 설정된 경우에만 요구) ── */
function safeEqual(a, b) {
  const ea = new TextEncoder().encode(String(a));
  const eb = new TextEncoder().encode(String(b));
  if (ea.length !== eb.length) return false;
  let diff = 0;
  for (let i = 0; i < ea.length; i++) diff |= ea[i] ^ eb[i];
  return diff === 0;
}

/** STATS_KEY 미설정 → 공개(익명 합계만), 설정 → Authorization: Bearer 또는 ?key= 검증. */
export function checkStatsAuth(request, url, env) {
  const expected = env && env.STATS_KEY ? String(env.STATS_KEY) : "";
  if (!expected) return { ok: true, protected: false };
  const h = request.headers.get("Authorization") || "";
  let given = "";
  if (/^Bearer\s+/i.test(h)) given = h.replace(/^Bearer\s+/i, "").trim();
  if (!given) given = (url.searchParams.get("key") || "").trim();
  return { ok: safeEqual(given, expected), protected: true };
}
