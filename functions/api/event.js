// POST /api/event — HotPick Radar 자체 카운터(Cloudflare Pages Functions + KV 바인딩 HOTPICK_EVENTS)
//
// 본문(JSON, 2KB 이하):
//   { "event": "visit", "ref": "threads", "sid": "abc12345..." }
//   { "event": "product_click", "id": "newyear-tteokguk", "category": "newyear", "ref": "threads" }
//   { "event": "combo_click", "comboId": "newyear-table", "itemId": "newyear-tteokguk", "ref": "threads" }
//
// 저장 항목: KST 날짜별 day:YYYY-MM-DD 하나의 JSON { total, clicks, refs, products, combos, categories, clickRefs, updatedAt }
//   - total      = 방문(visit) 수
//   - clicks     = product_click + combo_click 합계
//   - refs       = 방문을 유입 출처별로 { "threads": 3, "direct": 5 }
//   - products   = 상품별 클릭 { "newyear-tteokguk": 2 }
//   - combos     = 꿀조합별 클릭 { "newyear-table": 1 }
//   - categories = 상품 카테고리별 클릭 { "newyear": 2 }
//   - clickRefs  = 클릭을 유입 출처별로
// 개인정보(IP·User-Agent 원문·쿠키·경로)는 저장하지 않는다. UA는 봇/빈 값 걸러내기에만 쓰고 즉시 버린다.
// KV 바인딩이 아직 없어도 사이트가 깨지지 않게 200 { ok:false, reason:"kv_not_bound" } 로 끝낸다.

import {
  corsHeaders,
  isBotUA,
  jsonResponse,
  originAllowed,
  readJsonBody,
  recordEvent,
  validateEvent
} from "../_lib/counter.js";

export async function onRequest(context) {
  const { request, env = {} } = context || {};
  if (!request) return jsonResponse({ ok: false, reason: "bad_request" }, 400);
  const method = String(request.method || "GET").toUpperCase();
  const origin = request.headers.get("Origin") || "";
  const cors = corsHeaders(request, env);

  // preflight는 허용 origin에만 CORS 헤더를 붙여 204로 답한다(다른 origin에는 헤더 없음).
  if (method === "OPTIONS") {
    return new Response(null, { status: 204, headers: { ...cors, "Cache-Control": "no-store" } });
  }

  // 다른 사이트에서 오는 POST는 받지 않는다(같은 origin·허용 목록만).
  if (origin && !originAllowed(origin, env)) {
    return jsonResponse({ ok: false, reason: "forbidden_origin" }, 403, {});
  }
  if (method !== "POST") {
    return jsonResponse({ ok: false, reason: "method_not_allowed" }, 405, { ...cors, Allow: "POST, OPTIONS" });
  }

  // 봇·빈 UA는 방문·클릭 모두 세지 않는다(200으로 조용히 무시 — 프런트엔드는 신경 쓰지 않는다).
  const ua = request.headers.get("User-Agent") || "";
  if (isBotUA(ua)) {
    return jsonResponse({ ok: false, reason: "ignored_bot" }, 200, cors);
  }

  const body = await readJsonBody(request);
  if (!body.ok) {
    const status = body.reason === "body_too_large" ? 413 : 400;
    return jsonResponse({ ok: false, reason: body.reason }, status, cors);
  }

  const checked = validateEvent(body.value);
  if (!checked.ok) {
    return jsonResponse({ ok: false, reason: checked.reason }, 400, cors);
  }

  // KV 바인딩이 아직 없어도 200으로 조용히 끝낸다(사이트·링크 이동에 영향 없음).
  if (!env.HOTPICK_EVENTS) {
    return jsonResponse({ ok: false, reason: "kv_not_bound" }, 200, cors);
  }

  try {
    const result = await recordEvent(env, checked.value, Date.now());
    if (!result.ok) return jsonResponse(result, 200, cors);
    return jsonResponse(result, 200, cors);
  } catch (_) {
    // 저장 실패도 사이트를 막지 않는다.
    return jsonResponse({ ok: false, reason: "kv_write_failed" }, 200, cors);
  }
}
