// GET /api/stats?days=7 — HotPick Radar 자체 카운터 공개 집계(Cloudflare Pages Functions + KV HOTPICK_EVENTS)
//
// 반환: 개인정보 없는 집계 숫자만. IP·UA·쿠키·개별 세션 정보는 저장·반환하지 않는다.
//   {
//     ok, kvBound, days, from, to, generatedAt,
//     widgetImpressions, totalVisits, totalClicks, productClicks, comboClicks,
//     byRef: { threads: 12, direct: 30 }, clicksByRef: { ... }, byCategory: { ... },
//     topProducts: [ { id, name, category, clicks } ], topCombos: [ { id, title, clicks } ],
//     daily: [ { date, visits, clicks, productClicks, comboClicks } ]  // 오름차순, 마지막이 오늘(KST)
//   }
// - days: 1~30 (기본 7, 범위 밖은 잘라 냄)
// - KV 미바인딩이어도 200 + kvBound:false + 0값 골격을 돌려준다(대시보드가 깨지지 않게).
// - 환경변수 STATS_KEY가 설정된 경우에만 Authorization: Bearer <key> 또는 ?key=<key>를 검증한다.
//   미설정이면 익명 합계만 공개(홍보 성과 대시보드가 바로 읽을 수 있게).

import {
  checkStatsAuth,
  corsHeaders,
  dateRangeKst,
  emptyDay,
  jsonResponse,
  originAllowed,
  readDay,
  sumValues,
  widgetDayKey
} from "../_lib/counter.js";

const TOP_PRODUCTS_LIMIT = 10;
const TOP_COMBOS_LIMIT = 20;

function clampDays(raw) {
  const n = parseInt(String(raw == null ? "" : raw), 10);
  if (!Number.isFinite(n)) return 7;
  return Math.min(Math.max(n, 1), 30);
}

function addTo(target, key, n) {
  target[key] = (target[key] || 0) + n;
}

function sortMapDesc(map) {
  const out = {};
  Object.keys(map)
    .sort((a, b) => map[b] - map[a] || a.localeCompare(b))
    .forEach((k) => { out[k] = map[k]; });
  return out;
}

/** 상품 이름·조합 제목은 같은 사이트의 /data/items.json에서 읽어 채운다(없으면 id로 대체). */
async function loadCatalog(env, request) {
  const items = {};
  const combos = {};
  try {
    if (env && env.ASSETS && typeof env.ASSETS.fetch === "function" && request) {
      const res = await env.ASSETS.fetch(new URL("/data/items.json", request.url));
      if (res && res.ok) {
        const data = await res.json();
        if (data && Array.isArray(data.items)) {
          for (const it of data.items) {
            if (it && typeof it.id === "string") {
              items[it.id] = { name: typeof it.name === "string" ? it.name : it.id, category: typeof it.category === "string" ? it.category : "" };
              // 네이버 쇼핑 커넥트 링크 클릭은 'nv-<id>'로 셈 → 이름은 연결된 네이버 상품명으로 표시
              if (typeof it.naverUrl === "string" && it.naverUrl.trim() !== "") {
                const nm = it.naverMeta && typeof it.naverMeta.name === "string" ? it.naverMeta.name : it.name;
                items["nv-" + it.id] = { name: (nm || it.id) + " (네이버)", category: typeof it.category === "string" ? it.category : "" };
              }
            }
          }
        }
        if (data && data.naver && Array.isArray(data.naver.picks)) {
          for (const p of data.naver.picks) {
            if (p && typeof p.id === "string") {
              items[p.id] = { name: typeof p.name === "string" ? p.name : p.id, category: "naver-pick" };
            }
          }
        }
        if (data && Array.isArray(data.combos)) {
          for (const c of data.combos) {
            if (c && typeof c.id === "string") combos[c.id] = typeof c.title === "string" ? c.title : c.id;
          }
        }
      }
    }
  } catch (_) { /* 이름 채우기 실패는 집계에 영향 없음 */ }
  return { items, combos };
}

export async function onRequest(context) {
  const { request, env = {} } = context || {};
  if (!request) return jsonResponse({ ok: false, error: "bad_request" }, 400);
  const method = String(request.method || "GET").toUpperCase();
  const origin = request.headers.get("Origin") || "";
  const cors = corsHeaders(request, env);

  // preflight는 허용 origin에만 CORS 헤더를 붙여 204로 답한다(다른 origin에는 헤더 없음).
  if (method === "OPTIONS") {
    return new Response(null, { status: 204, headers: { ...cors, "Cache-Control": "no-store" } });
  }
  if (origin && !originAllowed(origin, env)) {
    return jsonResponse({ ok: false, error: "forbidden_origin" }, 403, {});
  }
  if (method !== "GET") {
    return jsonResponse({ ok: false, error: "method_not_allowed" }, 405, { ...cors, Allow: "GET, OPTIONS" });
  }

  const url = new URL(request.url);
  const auth = checkStatsAuth(request, url, env);
  if (!auth.ok) return jsonResponse({ ok: false, error: "unauthorized" }, 401, cors);

  const days = clampDays(url.searchParams.get("days"));
  const nowMs = Date.now();
  const dates = dateRangeKst(days, nowMs);
  const generatedAt = new Date(nowMs).toISOString();

  const kv = env.HOTPICK_EVENTS;
  if (!kv) {
    return jsonResponse({
      ok: false,
      reason: "kv_not_bound",
      kvBound: false,
      days,
      from: dates[0],
      to: dates[dates.length - 1],
      generatedAt,
      widgetImpressions: { top: 0, bottom: 0 },
      totalVisits: 0,
      totalClicks: 0,
      productClicks: 0,
      comboClicks: 0,
      byRef: {},
      clicksByRef: {},
      byCategory: {},
      topProducts: [],
      topCombos: [],
      daily: dates.map((date) => ({ date, visits: 0, clicks: 0, productClicks: 0, comboClicks: 0 }))
    }, 200, cors);
  }

  let readFailed = false;
  const dayList = [];
  const widgetImpressions = { top: 0, bottom: 0 };
  for (const date of dates) {
    let d;
    try {
      d = await readDay(kv, date);
    } catch (_) {
      readFailed = true;
      d = emptyDay();
    }
    dayList.push({ date, d });
    for (const placement of Object.keys(widgetImpressions)) {
      try {
        widgetImpressions[placement] += Number(await kv.get(widgetDayKey(date, placement))) || 0;
      } catch (_) {
        readFailed = true;
      }
    }
  }

  let totalVisits = 0;
  let productClicks = 0;
  let comboClicks = 0;
  const byRef = {};
  const clicksByRef = {};
  const byCategory = {};
  const products = {};
  const combos = {};
  const daily = [];

  for (const { date, d } of dayList) {
    const dayProductClicks = sumValues(d.products);
    const dayComboClicks = sumValues(d.combos);
    const dayClicks = dayProductClicks + dayComboClicks;

    totalVisits += d.total;
    productClicks += dayProductClicks;
    comboClicks += dayComboClicks;

    for (const k of Object.keys(d.refs)) addTo(byRef, k, d.refs[k]);
    for (const k of Object.keys(d.clickRefs)) addTo(clicksByRef, k, d.clickRefs[k]);
    for (const k of Object.keys(d.categories)) addTo(byCategory, k, d.categories[k]);
    for (const k of Object.keys(d.products)) addTo(products, k, d.products[k]);
    for (const k of Object.keys(d.combos)) addTo(combos, k, d.combos[k]);

    daily.push({
      date,
      visits: d.total,
      clicks: dayClicks,
      productClicks: dayProductClicks,
      comboClicks: dayComboClicks
    });
  }

  const catalog = await loadCatalog(env, request);

  const topProducts = Object.keys(products)
    .sort((a, b) => products[b] - products[a] || a.localeCompare(b))
    .slice(0, TOP_PRODUCTS_LIMIT)
    .map((id) => ({
      id,
      name: (catalog.items[id] && catalog.items[id].name) || id,
      category: (catalog.items[id] && catalog.items[id].category) || "unknown",
      clicks: products[id]
    }));

  const topCombos = Object.keys(combos)
    .sort((a, b) => combos[b] - combos[a] || a.localeCompare(b))
    .slice(0, TOP_COMBOS_LIMIT)
    .map((id) => ({
      id,
      title: catalog.combos[id] || id,
      clicks: combos[id]
    }));

  const payload = {
    ok: true,
    kvBound: true,
    days,
    from: dates[0],
    to: dates[dates.length - 1],
    generatedAt,
    widgetImpressions,
    totalVisits,
    totalClicks: productClicks + comboClicks,
    productClicks,
    comboClicks,
    byRef: sortMapDesc(byRef),
    clicksByRef: sortMapDesc(clicksByRef),
    byCategory: sortMapDesc(byCategory),
    topProducts,
    topCombos,
    daily
  };
  if (readFailed) payload.partial = true;

  return jsonResponse(payload, 200, cors);
}
