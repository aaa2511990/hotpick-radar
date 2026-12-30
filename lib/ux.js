/* HotPick Radar — P0 UX 공용 순수 함수 (브라우저/Node 공용 ESM)
 * 딥링크(?item= / #item-) 파싱, 카드 DOM id, 확인일 표기. 날짜를 지어내지 않는다. */

export var TARGET_PREFIX = "item-";

var ITEM_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;
var ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function cleanItemId(v) {
  var s = String(v == null ? "" : v).trim().toLowerCase();
  return ITEM_ID_RE.test(s) ? s : "";
}

/* 상품 id → 카드 DOM id ("item-<id>"). 잘못된 id는 빈 문자열. */
export function targetElementId(id) {
  var clean = cleanItemId(id);
  return clean ? TARGET_PREFIX + clean : "";
}

/* URL ?item=<id> → #item-<id> 순서로 딥링크 대상 id를 뽑는다. 없으면 "". */
export function parseDeepLinkId(search, hash) {
  try {
    var q = new URLSearchParams(String(search || ""));
    var fromQuery = cleanItemId(q.get("item"));
    if (fromQuery) return fromQuery;
  } catch (_) {}
  var h = String(hash || "");
  if (h.indexOf("#" + TARGET_PREFIX) === 0) {
    return cleanItemId(h.slice(1 + TARGET_PREFIX.length));
  }
  return "";
}

function validIso(iso) {
  var m = ISO_RE.exec(String(iso == null ? "" : iso));
  if (!m) return "";
  var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return "";
  var dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return "";
  return String(iso);
}

/* "MM/DD 확인" — checkedAt 우선, 없으면 fallback(네이버 updatedAt). 둘 다 없으면 "". */
export function checkDateLabel(checkedAt, fallback) {
  var iso = validIso(checkedAt) || validIso(fallback);
  if (!iso) return "";
  var p = iso.split("-");
  return Number(p[1]) + "/" + Number(p[2]) + " 확인";
}

/* ISO 날짜 → "MM/DD" (유효한 날짜가 아니면 ""). */
export function mmdd(iso) {
  var s = validIso(iso);
  if (!s) return "";
  var p = s.split("-");
  return p[1] + "/" + p[2];
}

/* 상단 헤더 배지 — data.updatedAt(쿠팡) · data.naver.updatedAt(네이버)만으로 만든다.
 * 예: "쿠팡 12/28 · 네이버 12/30" (날짜를 지어내지 않고, 없는 쪽은 뺍니다). */
export function headerDateBadge(coupangUpdatedAt, naverUpdatedAt) {
  var c = mmdd(coupangUpdatedAt);
  var n = mmdd(naverUpdatedAt);
  var parts = [];
  if (c) parts.push("쿠팡 " + c);
  if (n) parts.push("네이버 " + n);
  return parts.join(" · ");
}
