/* HotPick Radar — 쿠팡·네이버 단위가격 비교 계산 (순수 함수 · 브라우저/Node 공용 ESM)
 * 규격: items.json 의 상품명·naverMeta.name 에서 확인된 규격만 compare 메타로 적는다.
 * 규격 수량이 확인되지 않으면 단위가격을 지어내지 않고 status "unknown"(규격 확인 필요)으로 돌려준다. */

export var PER_CONFIG = {
  "100g": { factor: 100, label: "100g당" },
  "1kg": { factor: 1000, label: "1kg당" },
  "개": { factor: 1, label: "개당" }
};

function positiveNumber(n) {
  var v = Number(n);
  return Number.isFinite(v) && v > 0 ? v : null;
}

/* 단위가격 = 가격 / 확인된 수량 × 표시 단위 배율 (g 기준 100g→100, 1kg→1000 · 개 기준 1) */
export function unitPriceOf(price, qty, per) {
  var cfg = PER_CONFIG[per];
  var p = positiveNumber(price);
  var q = positiveNumber(qty);
  if (!cfg || p === null || q === null) return null;
  return (p / q) * cfg.factor;
}

/* 단일 상품(네이버 비교 없는 상품) 단위가격 안내 문구 — 확인된 규격(개수 · 개당 중량)과 확인가로만 계산한다.
 *   예: ["개당 약 280원", "10g당 약 140원"]
 * 규격·가격이 확인되지 않으면 빈 배열 — 단위가격을 지어내지 않는다. */
export function buildUnitLabels(item) {
  var up = item && item.unitPrice && typeof item.unitPrice === "object" ? item.unitPrice : null;
  var p = positiveNumber(item && item.price);
  if (!up || p === null) return [];

  var out = [];
  var count = positiveNumber(up.count);
  if (count !== null) {
    out.push("개당 약 " + Math.round(p / count).toLocaleString("ko-KR") + "원");
  }
  var gramsEach = positiveNumber(up.gramsEach);
  var perGrams = positiveNumber(up.perGrams);
  if (count !== null && gramsEach !== null && perGrams !== null) {
    var perValue = (p / (count * gramsEach)) * perGrams;
    out.push(perGrams + "g당 약 " + Math.round(perValue).toLocaleString("ko-KR") + "원");
  }
  return out;
}

/* 한쪽이라도 규격이 확인되지 않으면 단위가격을 계산하지 않는다 */
export function buildComparison(item) {
  if (!item || typeof item.naverUrl !== "string" || item.naverUrl.trim() === "") return null;
  var nm = item.naverMeta || null;
  if (!nm) return null;

  var cmp = item.compare && typeof item.compare === "object" ? item.compare : null;
  var cfg = cmp && PER_CONFIG[cmp.per] ? PER_CONFIG[cmp.per] : null;
  var cUnit = cfg ? unitPriceOf(item.price, cmp.coupangQty, cmp.per) : null;
  var nUnit = cfg ? unitPriceOf(nm.price, cmp.naverQty, cmp.per) : null;
  var verified = !!(cfg && cUnit !== null && nUnit !== null);

  var coupon = item.price != null ? Number(item.price) : null;
  var naver = nm.price != null ? Number(nm.price) : null;

  var out = {
    status: verified ? "unit" : "unknown",
    per: verified ? cmp.per : null,
    unitLabel: verified ? cfg.label : null,
    coupang: {
      price: coupon,
      pack: (cmp && cmp.coupangPack) || item.name || "",
      unit: verified ? cUnit : null
    },
    naver: {
      price: naver,
      pack: (cmp && cmp.naverPack) || nm.name || "",
      unit: verified ? nUnit : null
    },
    winner: null,
    percent: null,
    diffText: "",
    badge: "규격 확인 필요",
    sameProduct: cmp ? cmp.sameProduct !== false : nm.match !== "substitute",
    note: (cmp && cmp.note) || nm.matchNote || ""
  };

  if (!verified) return out;

  if (Math.abs(cUnit - nUnit) < 1e-9) {
    out.winner = "tie";
    out.badge = "단위가격 같음";
    return out;
  }

  var coupangCheaper = cUnit < nUnit;
  var winner = coupangCheaper ? "coupang" : "naver";
  var winnerName = coupangCheaper ? "쿠팡" : "네이버";
  var cheap = coupangCheaper ? cUnit : nUnit;
  var expensive = coupangCheaper ? nUnit : cUnit;
  var rawPct = ((expensive - cheap) / expensive) * 100;
  var pct = Math.round(rawPct);
  var diffText;
  if (pct >= 1) {
    diffText = pct + "% 저렴";
  } else {
    diffText = Math.round(expensive - cheap) + "원 저렴";
  }

  out.winner = winner;
  out.percent = rawPct;
  out.diffText = diffText;
  out.badge = winnerName + " 유리 · " + diffText;
  return out;
}
