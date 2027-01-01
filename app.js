/* HotPick Radar — 리뉴얼 운영 코드 (2026-12-28) */
import { buildComparison, buildUnitLabels } from "./lib/compare.js";
import { parseDeepLinkId, targetElementId, checkDateLabel, headerDateBadge, mmdd } from "./lib/ux.js";

(function () {
  "use strict";

  var DATA_URL = "data/items.json";
  var STALE_DAYS = 7; // 이보다 오래된 가격은 '참고가'만 보여 주고 할인율·정가를 숨긴다
  var state = { category: "all", query: "" };
  var data = null;

  /* 공정위 고지문 원문 — 카드의 각 구매 버튼 바로 위에 그대로 표시한다 */
  var COUPANG_DISCLOSURE = "이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.";
  var NAVER_DISCLOSURE = "이 포스팅은 네이버 쇼핑 커넥트 활동의 일환으로, 판매 발생 시 수수료를 제공받습니다.";

  var SHORT = { all: "전체", newyear: "새해", grocery: "장보기", winter: "한파", living: "주방", appliance: "가전", yearend: "홈트", pet: "반려동물" };
  var EMOJI = { newyear: "🍲", grocery: "🛒", winter: "❄️", living: "🏠", appliance: "⚡", yearend: "💪", pet: "🐱" };

  /* 시안용 정리 문구: '지금/어제/오늘' 같은 상대 표현을 빼고 기록 시점만 남김 */
  var DESC = {
    "winter-humidifier": "4L 대용량 초음파 가습기 · 로켓배송",
    "winter-hotpack": "100g 포켓용 핫팩 · 로켓배송",
    "winter-electric-blanket": "탄소열선 고급 전기요 · 로켓배송",
    "living-kitchen-towel": "천연펄프 2겹 키친타월 150매",
    "living-battery": "AA 알카라인 50알 · ★4.5 · 판매자 배송",
    "living-tape-cleaner": "테이프 클리너 리필 16cm×12m",
    "appliance-kettle": "키친아트 솔리드 전기주전자",
    "appliance-lint-remover": "니트·코트 보풀 제거기 · 로켓배송",
    "appliance-multitap": "16A 고용량 4구 + 안전커버",
    "yearend-creatine": "저스트 크레아틴 · 1월 운동 준비",
    "yearend-protein": "단백질 보충 · 고소한맛",
    "yearend-calendar": "음력 윤전 큰글씨 벽걸이 달력"
  };
  /* 카드 안내줄 — 12/31·1/1 실측(공개 가격추적 사이트) 기준. 미확인 상품(priceVerified:false)은 빈 문자열로 안내줄을 띄우지 않는다 */
  var SIGNAL = {
    "winter-humidifier": "추적 최저 21,990원 · 30일 최저 23,390원",
    "winter-hotpack": "최근 30일 최저 13,540원 · 최고 15,170원",
    "winter-electric-blanket": "88일 관측 중 최저가",
    "living-kitchen-towel": "추적 최저 6,110원 · 평소 6,827원",
    "living-battery": "1/1 실측 15,970원 · 12/20부터 변동 없음",
    "living-tape-cleaner": "88일 관측 중 최저가",
    "appliance-kettle": "74일 관측 중 최저가 9,900원",
    "appliance-lint-remover": "추적 최저 9,520원 · 평소 12,511원",
    "appliance-multitap": "90일 관측 중 최저가",
    "yearend-creatine": "평소보다 12% 쌈 · 추적 최저 23,900원",
    "yearend-protein": "추적 최저 35,060원 · 30일 40,770원",
    "yearend-calendar": "1,000원 할인 시 7,900원",
    "grocery-pepsi-zero": "품절 상태 · 최근 90일 최저 14,350원"
  };
  var UNVERIFIED_LABEL = "쿠팡에서 가격 확인";

  var el = {
    stamp: document.getElementById("stampPill"),
    basisDate: document.getElementById("basisDate"),
    tabs: document.querySelector(".tabs"),
    quickRow: document.getElementById("quickRow"),
    list: document.getElementById("list"),
    empty: document.getElementById("empty"),
    resultLine: document.getElementById("resultLine"),
    combos: document.getElementById("combosSection"),
    combosTitle: document.getElementById("combosTitle"),
    comboTrack: document.getElementById("comboTrack"),
    timingBar: document.getElementById("timingBar"),
    q: document.getElementById("q"),
    naver: document.getElementById("naverPicks"),
    naverTitle: document.getElementById("naverPicksTitle"),
    naverSub: document.getElementById("naverPicksSub"),
    naverDisclosure: document.getElementById("naverPicksDisclosure"),
    naverList: document.getElementById("naverPicksList")
  };

  /* ── 0원 자체 카운터 (Cloudflare Pages Functions + KV): 실패해도 화면·링크 이동을 절대 지연·차단하지 않는다 ── */
  var REF_KEY = "hpr_ref";
  var SID_KEY = "hpr_sid";
  var VISIT_SENT_KEY = "hpr_visit_sent";

  function sessionGet(k) { try { return sessionStorage.getItem(k) || ""; } catch (_) { return ""; } }
  function sessionSet(k, v) { try { sessionStorage.setItem(k, v); } catch (_) {} }
  function cleanRef(v) {
    var s = String(v == null ? "" : v).trim().toLowerCase();
    return /^[a-z0-9_-]{1,24}$/.test(s) ? s : "";
  }
  function currentRef() {
    var saved = sessionGet(REF_KEY);
    if (saved) return saved;
    var fromUrl = "";
    try {
      var q = new URLSearchParams(location.search || "");
      fromUrl = cleanRef(q.get("ref")) || cleanRef(q.get("utm_source"));
    } catch (_) {}
    if (fromUrl) { sessionSet(REF_KEY, fromUrl); return fromUrl; }
    return "direct";
  }
  function sessionId() {
    var sid = sessionGet(SID_KEY);
    if (sid) return sid;
    sid = "";
    try {
      if (window.crypto && crypto.randomUUID) sid = crypto.randomUUID().replace(/-/g, "").slice(0, 24);
    } catch (_) {}
    if (!sid) sid = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    sid = String(sid).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24);
    sessionSet(SID_KEY, sid);
    return sid;
  }
  function sendCounterEvent(payload) {
    try {
      var body = JSON.stringify(payload);
      if (navigator.sendBeacon) {
        var blob = new Blob([body], { type: "application/json" });
        if (navigator.sendBeacon("/api/event", blob)) return;
      }
    } catch (_) {}
    try {
      fetch("/api/event", {
        method: "POST",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }).catch(function () {});
    } catch (_) {}
  }
  function trackVisit() {
    try {
      if (sessionGet(VISIT_SENT_KEY)) return;
      sessionSet(VISIT_SENT_KEY, "1");
      sendCounterEvent({ event: "visit", ref: currentRef(), sid: sessionId() });
    } catch (_) {}
  }
  function trackProductClick(item) {
    try {
      sendCounterEvent({ event: "product_click", id: item.id, category: item.category, ref: currentRef() });
    } catch (_) {}
  }
  /* 네이버 링크 클릭은 쿠팡과 구분해 센다: 기존 상품은 'nv-<id>', 신규 픽은 자체 id */
  function trackNaverClick(idKey, category) {
    try {
      sendCounterEvent({ event: "product_click", id: idKey, category: category || "naver-pick", ref: currentRef() });
    } catch (_) {}
  }
  function trackComboClick(comboId, itemId) {
    try {
      sendCounterEvent({ event: "combo_click", comboId: comboId, itemId: itemId || "", ref: currentRef() });
    } catch (_) {}
  }
  trackVisit();

  const widgetTemplate = document.getElementById("coupang-search-widget");
  const widgetObserver = "IntersectionObserver" in window
    ? new IntersectionObserver((entries, observer) => {
      for (const entry of entries) {
        if (entry.intersectionRatio < 0.5) continue;
        sendCounterEvent({ event: "widget_impression", placement: entry.target.parentElement.dataset.coupangSearch });
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.5 })
    : null;

  for (const slot of document.querySelectorAll("[data-coupang-search]")) {
    if (!widgetTemplate) break;
    slot.prepend(widgetTemplate.content.cloneNode(true));
    widgetObserver?.observe(slot.querySelector("iframe"));
  }

  function won(n) { return Number(n).toLocaleString("ko-KR"); }
  function daysSince(iso) {
    var p = String(iso).split("-");
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    return Math.max(0, Math.floor((Date.now() - d.getTime()) / 86400000));
  }
  function shortDate(iso) {
    var p = String(iso).split("-");
    return Number(p[1]) + "/" + Number(p[2]);
  }
  function categoryOf(id) {
    for (var i = 0; i < data.categories.length; i++) if (data.categories[i].id === id) return data.categories[i];
    return { id: id, label: id, emoji: "", note: "" };
  }
  function normalized(s) { return String(s || "").toLowerCase().replace(/\s+/g, ""); }

  function buildTabs() {
    var tabs = [{ id: "all" }].concat(data.categories);
    tabs.forEach(function (cat) {
      var btn = document.createElement("button");
      btn.type = "button"; btn.className = "tab"; btn.setAttribute("role", "tab");
      btn.dataset.category = cat.id;
      btn.setAttribute("aria-selected", cat.id === state.category ? "true" : "false");
      var count = cat.id === "all" ? data.items.length
        : data.items.filter(function (it) { return it.category === cat.id; }).length;
      btn.innerHTML = (SHORT[cat.id] || cat.label) + '<span class="n">' + count + "</span>";
      btn.addEventListener("click", function () { selectTab(cat.id); });
      el.tabs.appendChild(btn);
    });
  }

  /* ── P0: 네이버 꿀템 1탭 바로가기 칩 (탭 바 바로 아래 · 개수 동적) ── */
  function naverPicksList() {
    var nv = data && data.naver ? data.naver : null;
    return nv && Array.isArray(nv.picks) ? nv.picks : [];
  }
  function jumpToNaverPicks() {
    if (!el.naver || el.naver.hidden) return;
    try { el.naver.scrollIntoView({ behavior: "smooth", block: "start" }); }
    catch (_) { el.naver.scrollIntoView(); }
  }
  function buildNaverChip() {
    if (!el.quickRow) return;
    el.quickRow.innerHTML = "";
    var picks = naverPicksList();
    if (!picks.length) { el.quickRow.hidden = true; return; }
    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "naver-jump"; btn.id = "naverChip";
    btn.setAttribute("aria-controls", "naverPicks");
    btn.setAttribute("aria-label", "네이버 꿀템 " + picks.length + "개 바로 보기");
    btn.innerHTML = '<span class="naver-jump-dot" aria-hidden="true"></span>네이버 꿀템 ' +
      '<span class="nj-count">(' + picks.length + ')</span>' +
      '<span class="nj-go" aria-hidden="true">↓</span>';
    btn.addEventListener("click", jumpToNaverPicks);
    el.quickRow.appendChild(btn);
    el.quickRow.hidden = false;
  }
  function selectTab(id) {
    state.category = id;
    Array.prototype.forEach.call(el.tabs.querySelectorAll(".tab"), function (b) {
      b.setAttribute("aria-selected", b.dataset.category === id ? "true" : "false");
    });
    render();
  }

  function chipClass(item) {
    if (item.id === "yearend-protein") return "chip high";
    if (/최저가|TOP10|떡국 추천/.test(item.badge || "")) return "chip good";
    return "chip";
  }
  function chipText(item) {
    if (!item.badge) return "";
    return item.badge.replace("지금은 비쌈", "기록상 비쌈").replace("추적 최저가", "기록상 최저가");
  }

  /* 카드 안내줄: 가격 옆 'MM/DD 확인' 배지와 겹치는 앞머리 날짜('12/28 확인가 · ')를 떼어 낸다.
   * 남는 말이 가격 줄의 '변동 가능'과 똑같으면 줄 자체를 비운다. */
  function cleanSignal(text, checkedAt) {
    var s = String(text == null ? "" : text).trim();
    if (!s) return "";
    var d = mmdd(checkedAt);
    var m = /^(\d{1,2}\/\d{1,2})\s*(?:확인가|기록가|기록\s*참고가|참고가)\s*·\s*/.exec(s);
    if (m && d && m[1] === d) s = s.slice(m[0].length).trim();
    if (s === "" || s === "변동 가능") return "";
    return s;
  }

  function isDualLink(item) {
    return typeof item.naverUrl === "string" && item.naverUrl.trim() !== "";
  }

  /* 모바일 2열 그리드 배치: 듀얼 링크(비교 바) 카드는 전체 너비(card--wide)로 펼치고,
   * 그 앞에 홀로 남는 1열 카드도 전체 너비로 올려 빈칸(구멍)이 생기지 않게 한다. */
  function wideFlags(items) {
    var wide = items.map(isDualLink);
    var filled = 0;
    for (var i = 0; i < items.length; i++) {
      if (wide[i]) { filled = 0; continue; }
      if (filled === 0) {
        if (i + 1 < items.length && wide[i + 1]) { wide[i] = true; filled = 0; }
        else filled = 1;
      } else { filled = 0; }
    }
    return wide;
  }

  function cardFor(item, wide) {
    var cat = categoryOf(item.category);
    var stale = daysSince(item.checkedAt) > STALE_DAYS; // 상품별 확인일 기준: 오래된 가격은 '참고가'
    /* 최근 가격을 확인하지 못한 상품(단축링크가 다른 상품으로 연결 등): 낡은 확인일 대신 '쿠팡에서 가격 확인' 배지 */
    var unverified = item.priceVerified === false;
    var li = document.createElement("li");
    li.className = "card" + (wide ? " card--wide" : "");
    li.id = targetElementId(item.id); // 딥링크(?item= / #item-) 착지점

    var main = document.createElement("div"); main.className = "card-main";
    var thumb = document.createElement("div"); thumb.className = "thumb"; thumb.setAttribute("aria-hidden", "true");
    if (typeof item.thumb === "string" && item.thumb.trim() !== "") {
      /* 대표가 직접 찍은 실물 사진 썸네일 (320px WebP · assets/thumbs/) */
      thumb.className = "thumb thumb--photo";
      var timg = document.createElement("img");
      timg.src = item.thumb; timg.alt = ""; timg.loading = "lazy"; timg.decoding = "async";
      timg.width = 320; timg.height = 320;
      thumb.appendChild(timg);
    } else {
      thumb.textContent = item.emoji || EMOJI[item.category] || "🛍️";
    }
    main.appendChild(thumb);

    var info = document.createElement("div"); info.className = "info";

    var meta = document.createElement("div"); meta.className = "meta";
    var rank = document.createElement("span"); rank.className = "rank"; rank.textContent = item.order; meta.appendChild(rank);
    var ct = chipText(item);
    if (ct) { var chip = document.createElement("span"); chip.className = chipClass(item); chip.textContent = ct; meta.appendChild(chip); }
    var catTag = document.createElement("span"); catTag.className = "cat"; catTag.textContent = cat.label; meta.appendChild(catTag);
    info.appendChild(meta);

    var name = document.createElement("h3"); name.className = "name"; name.textContent = item.name; info.appendChild(name);

    var point = document.createElement("p"); point.className = "point"; point.textContent = DESC[item.id] || item.point; info.appendChild(point);

    var row = document.createElement("div"); row.className = "price-row";
    if (item.price == null) {
      var pmOnly = document.createElement("span"); pmOnly.className = "price-meta"; pmOnly.textContent = "실시간 가격은 쿠팡에서 확인";
      row.appendChild(pmOnly);
    } else {
      var plabel = document.createElement("span"); plabel.className = "price-label"; plabel.textContent = unverified ? "이전 참고가" : (stale ? "참고가" : "확인가");
      row.appendChild(plabel);
      var price = document.createElement("span"); price.className = "price";
      price.innerHTML = won(item.price) + '<span class="won">원</span>';
      row.appendChild(price);
      if (!unverified && !stale && item.listPrice && item.listPrice > item.price) {
        var lp = document.createElement("span"); lp.className = "price-meta"; lp.textContent = "정가 " + won(item.listPrice) + "원";
        row.appendChild(lp);
      } else {
        var pm = document.createElement("span"); pm.className = "price-meta"; pm.textContent = "변동 가능";
        row.appendChild(pm);
      }
    }
    if (unverified) appendVerifyBadge(row);
    else appendCheckDate(row, item.checkedAt);
    info.appendChild(row);

    /* 단일 상품 단위가격 한 줄 (모바일 2열 카드에서도 한눈에): “개당 약 280원 · 10g당 약 140원” */
    var unitLabels = buildUnitLabels(item);
    if (unitLabels.length) {
      var unit = document.createElement("p"); unit.className = "unit-price";
      unit.textContent = unitLabels.join(" · ");
      info.appendChild(unit);
    }

    var sigText = cleanSignal(SIGNAL[item.id] || item.priceNote || "", item.checkedAt);
    if (sigText) {
      var sig = document.createElement("p"); sig.className = "signal"; sig.textContent = sigText; info.appendChild(sig);
    }

    main.appendChild(info);
    li.appendChild(main);

    /* 가격 미확인 상품은 '쿠팡 유리' 같은 우열 비교를 하지 않는다(비교는 확인된 가격끼리만) */
    var compare = unverified ? null : compareFor(item);
    if (compare) li.appendChild(compare);
    li.appendChild(ctaFor(item));
    return li;
  }

  /* ── 듀얼 링크 상품: 쿠팡 vs 네이버 2열 가격 비교 바 (CTA 바로 위) ── */
  function compareFor(item) {
    var c = buildComparison(item);
    if (!c) return null;
    var box = document.createElement("section");
    box.className = "compare" + (c.status === "unit" ? "" : " compare--unknown");
    box.setAttribute("aria-label", "쿠팡·네이버 가격 비교");

    var head = document.createElement("div"); head.className = "compare-head";
    var title = document.createElement("span"); title.className = "compare-title"; title.textContent = "가격 비교";
    head.appendChild(title);
    var badge = document.createElement("span");
    badge.className = "compare-badge" + (c.winner === "coupang" ? " compare-badge--coupang" : c.winner === "naver" ? " compare-badge--naver" : " compare-badge--unknown");
    badge.textContent = c.badge;
    head.appendChild(badge);
    box.appendChild(head);

    var grid = document.createElement("div"); grid.className = "compare-grid";
    grid.appendChild(compareCol("coupang", "쿠팡", c.coupang, c.winner === "coupang", c));
    grid.appendChild(compareCol("naver", "네이버", c.naver, c.winner === "naver", c));
    box.appendChild(grid);

    if (c.note) {
      var note = document.createElement("p"); note.className = "compare-note";
      note.textContent = c.note;
      box.appendChild(note);
    }
    return box;
  }

  function compareCol(key, label, side, isWin, c) {
    var col = document.createElement("div");
    col.className = "compare-col compare-col--" + key + (isWin ? " is-win" : "");

    var top = document.createElement("div"); top.className = "compare-col-top";
    var store = document.createElement("span"); store.className = "compare-store"; store.textContent = label;
    top.appendChild(store);
    if (isWin) {
      var win = document.createElement("span"); win.className = "compare-win"; win.textContent = "유리";
      top.appendChild(win);
    }
    col.appendChild(top);

    var price = document.createElement("div"); price.className = "compare-price";
    price.innerHTML = side.price == null ? "가격 확인" : won(side.price) + '<span class="compare-won">원</span>';
    col.appendChild(price);

    if (side.pack) {
      var pack = document.createElement("div"); pack.className = "compare-pack"; pack.textContent = side.pack;
      col.appendChild(pack);
    }

    var unit = document.createElement("div"); unit.className = "compare-unit";
    if (side.unit != null) {
      unit.textContent = c.unitLabel + " " + won(Math.round(side.unit)) + "원";
    } else {
      unit.textContent = "—";
      unit.classList.add("compare-unit--unknown");
    }
    col.appendChild(unit);
    return col;
  }

  /* 카드마다 확인일(MM/DD 확인)을 checkedAt에서만 만든다 — 날짜를 지어내지 않는다 */
  function appendCheckDate(row, checkedAt, fallback) {
    var label = checkDateLabel(checkedAt, fallback);
    if (!label) return;
    var cd = document.createElement("span"); cd.className = "check-date"; cd.textContent = label;
    row.appendChild(cd);
  }
  /* 가격 미확인 상품: 낡은 확인일(예: 12/16 확인) 대신 '쿠팡에서 가격 확인' 배지를 보여 준다 */
  function appendVerifyBadge(row) {
    var b = document.createElement("span");
    b.className = "check-date check-date--unverified";
    b.textContent = UNVERIFIED_LABEL;
    row.appendChild(b);
  }

  function disclosureNote(text, naver) {
    var p = document.createElement("p");
    p.className = "cta-note" + (naver ? " cta-note--naver" : "");
    p.textContent = text;
    return p;
  }

  function ctaFor(item) {
    var stack = document.createElement("div"); stack.className = "cta-stack";
    var hasLink = typeof item.affiliateUrl === "string" && item.affiliateUrl.trim() !== "";
    /* 구매 버튼 바로 위에 공정위 고지문 원문 */
    stack.appendChild(disclosureNote(COUPANG_DISCLOSURE, false));
    if (!hasLink) {
      var btn = document.createElement("button"); btn.type = "button"; btn.className = "cta";
      btn.setAttribute("aria-disabled", "true"); btn.textContent = "쿠팡 링크 준비 중"; stack.appendChild(btn);
    } else {
      var a = document.createElement("a");
      a.className = "cta"; a.href = item.affiliateUrl; a.target = "_blank"; a.rel = "noopener sponsored nofollow";
      /* 넓은 카드·PC는 긴 문구, 2열 좁은 카드는 짧은 문구(같은 링크·같은 aria-label) */
      a.innerHTML = '<span class="cta-long">쿠팡에서 지금 가격 보기</span><span class="cta-short">쿠팡 보기</span>' + '<span class="ext" aria-hidden="true">↗</span>';
      a.setAttribute("aria-label", item.name + " 쿠팡에서 지금 가격 보기 (새 창)");
      /* 클릭 수만 조용히 보낸다: preventDefault·지연 없음 — 링크 이동은 브라우저 기본 동작 그대로 */
      a.addEventListener("click", function () { trackProductClick(item); });
      stack.appendChild(a);
    }
    /* 네이버 쇼핑 커넥트 제휴 링크(발급된 상품만): 쿠팡 링크는 그대로 두고 보조 버튼으로 추가 */
    if (typeof item.naverUrl === "string" && item.naverUrl.trim() !== "") stack.appendChild(naverBoxFor(item));
    return stack;
  }

  function naverBoxFor(item) {
    var nm = item.naverMeta || {};
    var wrap = document.createElement("div"); wrap.className = "naver-box";

    /* 네이버 구매 버튼 바로 위에 고지문 원문 */
    wrap.appendChild(disclosureNote(NAVER_DISCLOSURE, true));

    var a = document.createElement("a");
    a.className = "cta cta--naver"; a.href = item.naverUrl; a.target = "_blank"; a.rel = "noopener sponsored nofollow";
    a.innerHTML = '<span class="cta-long">네이버에서 보기</span><span class="cta-short">네이버 보기</span>' + '<span class="ext" aria-hidden="true">↗</span>';
    a.setAttribute("aria-label", item.name + " 네이버에서 보기 (새 창)");
    a.addEventListener("click", function () { trackNaverClick("nv-" + item.id, item.category); });
    wrap.appendChild(a);

    /* 구매자에게 유용한 정보만: 스토어 · 가격 · 정가 · 할인율 */
    var bits = ["네이버 쇼핑 커넥트"];
    if (nm.store) bits.push(nm.store);
    if (nm.price != null) {
      var priceText = won(nm.price) + "원";
      if (nm.listPrice && nm.listPrice > nm.price) priceText = "정가 " + won(nm.listPrice) + "원 → " + priceText;
      bits.push(priceText);
      if (nm.discount) bits.push(nm.discount + "% 할인");
    }
    var line = document.createElement("p"); line.className = "naver-line"; line.textContent = bits.join(" · ");
    wrap.appendChild(line);

    var whatBits = [];
    if (nm.name) whatBits.push(nm.name);
    if (nm.reviewCount != null) whatBits.push("리뷰 " + won(nm.reviewCount) + "개");
    if (nm.rating != null) whatBits.push("★" + nm.rating);
    if (whatBits.length) {
      var what = document.createElement("p"); what.className = "naver-what";
      what.textContent = (nm.name ? "연결 상품: " : "") + whatBits.join(" · ");
      wrap.appendChild(what);
    }
    if (nm.match && nm.match !== "exact") {
      var tag = document.createElement("p"); tag.className = "naver-match";
      tag.textContent = (nm.match === "substitute" ? "대체 상품" : "비슷한 규격") + (nm.matchNote ? " · " + nm.matchNote : "");
      wrap.appendChild(tag);
    }
    return wrap;
  }

  function filtered() {
    var q = normalized(state.query);
    return data.items.filter(function (item) {
      if (state.category !== "all" && item.category !== state.category) return false;
      if (!q) return true;
      var hay = normalized([item.name, item.point, DESC[item.id], SIGNAL[item.id], item.searchKeyword, categoryOf(item.category).label].join(" "));
      return hay.indexOf(q) !== -1;
    });
  }

  function render() {
    var items = filtered();
    var wide = wideFlags(items);
    el.list.innerHTML = "";
    items.forEach(function (it, i) { el.list.appendChild(cardFor(it, wide[i])); });
    el.empty.hidden = items.length !== 0;
    var label = state.category === "all" ? "전체" : categoryOf(state.category).label;
    var qText = state.query.trim() ? " · 검색어 '" + state.query.trim() + "'" : "";
    el.resultLine.textContent = label + " " + items.length + "개" + qText;
  }

  /* ── 같이 사면 좋은 조합 4선 + 사기 좋은 타이밍 ── */
  function itemById(id) {
    for (var i = 0; i < data.items.length; i++) if (data.items[i].id === id) return data.items[i];
    return null;
  }

  function comboChip(entry, isOption, comboId) {
    var item = itemById(entry.id);
    if (!item) return null;
    var hasLink = typeof item.affiliateUrl === "string" && item.affiliateUrl.trim() !== "";
    var chip = document.createElement(hasLink ? "a" : "span");
    chip.className = "combo-chip" + (isOption ? " combo-chip--opt" : "");
    if (hasLink) {
      chip.href = item.affiliateUrl;
      chip.target = "_blank";
      chip.rel = "noopener sponsored nofollow";
      chip.addEventListener("click", function () { trackComboClick(comboId, entry.id); });
      chip.setAttribute("aria-label",
        (isOption ? "추가 옵션 " : "") + item.name +
        (item.price == null ? " 실시간 가격 보기" : " " + won(item.price) + "원") +
        " — 쿠팡에서 보기 (새 창)");
    } else {
      chip.setAttribute("aria-disabled", "true");
    }
    if (isOption) {
      var plus = document.createElement("span");
      plus.className = "chip-plus"; plus.setAttribute("aria-hidden", "true"); plus.textContent = "+";
      chip.appendChild(plus);
    }
    var label = document.createElement("span");
    label.className = "chip-label"; label.textContent = entry.label || item.name;
    chip.appendChild(label);
    if (item.price != null) {
      var pr = document.createElement("strong");
      pr.className = "chip-price"; pr.textContent = won(item.price) + "원";
      chip.appendChild(pr);
    }
    if (isOption) {
      var ot = document.createElement("span");
      ot.className = "chip-opt"; ot.textContent = "옵션";
      chip.appendChild(ot);
    }
    var go = document.createElement("span");
    go.className = "chip-go"; go.setAttribute("aria-hidden", "true"); go.textContent = "↗";
    chip.appendChild(go);
    return chip;
  }

  function comboTotal(entries, optionEntry) {
    var sum = 0, missing = false, stale = [], fresh = [], unverified = false;
    entries.forEach(function (e) {
      var it = itemById(e.id);
      if (!it) return;
      if (it.price == null) missing = true; else sum += Number(it.price);
      if (it.priceVerified === false) unverified = true;
      (daysSince(it.checkedAt) > STALE_DAYS ? stale : fresh).push(it.checkedAt);
    });
    if (optionEntry) {
      var op = itemById(optionEntry.id);
      if (op) (daysSince(op.checkedAt) > STALE_DAYS ? stale : fresh).push(op.checkedAt);
    }
    var wrap = document.createElement("div"); wrap.className = "combo-total";
    if (missing) {
      /* null 가격이 섞이면 합계를 지어내지 않고 쿠팡 확인으로 안내 */
      var pend = document.createElement("strong");
      pend.className = "combo-total-value combo-total-value--pending";
      pend.textContent = "실시간 가격은 쿠팡에서 확인";
      wrap.appendChild(pend);
      return wrap;
    }
    var lab = document.createElement("span"); lab.className = "combo-total-label"; lab.textContent = "조합 합계";
    wrap.appendChild(lab);
    var val = document.createElement("strong"); val.className = "combo-total-value"; val.textContent = won(sum) + "원";
    wrap.appendChild(val);
    var staleDates = [], freshDates = [];
    stale.forEach(function (d) { if (staleDates.indexOf(d) === -1) staleDates.push(d); });
    fresh.forEach(function (d) { if (freshDates.indexOf(d) === -1) freshDates.push(d); });
    var note = document.createElement("span"); note.className = "combo-total-note";
    if (unverified) {
      note.textContent = "일부 이전 참고가 · 쿠팡에서 가격 확인";
    } else if (staleDates.length) {
      note.textContent = (freshDates.length ? "일부 " : "") + staleDates.map(shortDate).join("·") + " 기록 참고가 · 변동 가능";
    } else if (freshDates.length) {
      note.textContent = freshDates.map(shortDate).join("·") + " 확인가 · 변동 가능";
    }
    wrap.appendChild(note);
    return wrap;
  }

  function renderCombos() {
    if (!el.combos) return;
    var combos = Array.isArray(data.combos) ? data.combos : [];
    if (!combos.length) return;
    if (el.combosTitle) el.combosTitle.textContent = "같이 사면 좋은 조합 " + combos.length + "선";

    el.comboTrack.innerHTML = "";
    combos.forEach(function (c) {
      var card = document.createElement("article");
      card.className = "combo combo--" + (c.tone || "hot");
      card.setAttribute("role", "listitem");

      var top = document.createElement("div"); top.className = "combo-top";
      var badge = document.createElement("span"); badge.className = "combo-badge"; badge.textContent = c.timingBadge || "";
      top.appendChild(badge);
      var emo = document.createElement("span"); emo.className = "combo-emoji"; emo.setAttribute("aria-hidden", "true"); emo.textContent = c.emoji || "🛍️";
      top.appendChild(emo);
      card.appendChild(top);

      var name = document.createElement("h3"); name.className = "combo-name"; name.textContent = c.title; card.appendChild(name);
      var reason = document.createElement("p"); reason.className = "combo-reason"; reason.textContent = c.reason || ""; card.appendChild(reason);

      var chips = document.createElement("div"); chips.className = "combo-chips";
      (c.items || []).forEach(function (e) { var ch = comboChip(e, false, c.id); if (ch) chips.appendChild(ch); });
      if (c.option) { var oc = comboChip(c.option, true, c.id); if (oc) chips.appendChild(oc); }
      card.appendChild(chips);

      card.appendChild(comboTotal(c.items || [], c.option || null));
      el.comboTrack.appendChild(card);
    });

    if (el.timingBar) {
      var tips = Array.isArray(data.timingTips) ? data.timingTips : [];
      el.timingBar.innerHTML = "";
      if (tips.length) {
        var lab = document.createElement("span"); lab.className = "timing-label"; lab.textContent = "⏰ 사기 좋은 타이밍";
        el.timingBar.appendChild(lab);
        tips.forEach(function (t) {
          var s = document.createElement("span"); s.className = "timing-tip";
          s.textContent = (t.emoji ? t.emoji + " " : "") + t.text;
          el.timingBar.appendChild(s);
        });
        el.timingBar.hidden = false;
      } else {
        el.timingBar.hidden = true;
      }
    }
    el.combos.hidden = false;
  }

  /* ── 네이버 쇼핑 커넥트 인기 꿀템 (별도 섹션 · 네이버 제휴 링크) ── */
  function naverPickCard(p, nvUpdatedAt) {
    var li = document.createElement("li"); li.className = "card card--naver";
    li.id = targetElementId(p.id); // 딥링크(?item= / #item-) 착지점

    var main = document.createElement("div"); main.className = "card-main";
    var thumb = document.createElement("div"); thumb.className = "thumb"; thumb.setAttribute("aria-hidden", "true");
    if (typeof p.thumb === "string" && p.thumb.trim() !== "") {
      /* 자체 제작 연출 썸네일 (실제 패키지 아님 · '연출' 미세 라벨 병기) */
      thumb.className = "thumb thumb--photo";
      var img = document.createElement("img");
      img.src = p.thumb; img.alt = ""; img.loading = "lazy"; img.decoding = "async";
      img.width = 320; img.height = 320;
      thumb.appendChild(img);
      var tag = document.createElement("span"); tag.className = "thumb-tag"; tag.textContent = "연출";
      thumb.appendChild(tag);
    } else {
      thumb.textContent = p.emoji || "🛍️";
    }
    main.appendChild(thumb);

    var info = document.createElement("div"); info.className = "info";
    var meta = document.createElement("div"); meta.className = "meta";
    var rank = document.createElement("span"); rank.className = "rank"; rank.textContent = p.order; meta.appendChild(rank);
    if (p.discount) {
      var chip = document.createElement("span"); chip.className = "chip naver-chip"; chip.textContent = p.discount + "% 할인"; meta.appendChild(chip);
    }
    var src = document.createElement("span"); src.className = "cat"; src.textContent = "네이버 쇼핑 커넥트"; meta.appendChild(src);
    info.appendChild(meta);

    var name = document.createElement("h3"); name.className = "name"; name.textContent = p.name; info.appendChild(name);
    if (p.point) { var point = document.createElement("p"); point.className = "point"; point.textContent = p.point; info.appendChild(point); }

    var row = document.createElement("div"); row.className = "price-row";
    var plabel = document.createElement("span"); plabel.className = "price-label"; plabel.textContent = "판매가"; row.appendChild(plabel);
    var price = document.createElement("span"); price.className = "price";
    price.innerHTML = won(p.price) + '<span class="won">원</span>'; row.appendChild(price);
    if (p.listPrice && p.listPrice > p.price) {
      var lp = document.createElement("span"); lp.className = "price-meta"; lp.textContent = "정가 " + won(p.listPrice) + "원"; row.appendChild(lp);
    }
    appendCheckDate(row, p.checkedAt, nvUpdatedAt);
    info.appendChild(row);

    /* 구매자에게 유용한 정보만: 스토어 · 리뷰 수 · 별점 */
    var bits = [];
    if (p.store) bits.push(p.store + (p.brandStore ? " 브랜드 스토어" : ""));
    if (p.reviewCount != null) bits.push("리뷰 " + won(p.reviewCount) + "개");
    if (p.rating != null) bits.push("★" + p.rating);
    var sig = document.createElement("p"); sig.className = "signal"; sig.textContent = bits.join(" · ");
    info.appendChild(sig);

    main.appendChild(info); li.appendChild(main);

    /* 네이버 구매 버튼 바로 위에 고지문 원문 */
    li.appendChild(disclosureNote(NAVER_DISCLOSURE, true));

    var a = document.createElement("a");
    a.className = "cta cta--naver"; a.href = p.url; a.target = "_blank"; a.rel = "noopener sponsored nofollow";
    a.innerHTML = "네이버에서 보기" + '<span class="ext" aria-hidden="true">↗</span>';
    a.setAttribute("aria-label", (p.listingName || p.name) + " 네이버에서 보기 (새 창)");
    a.addEventListener("click", function () { trackNaverClick(p.id, "naver-pick"); });
    li.appendChild(a);
    return li;
  }

  function renderNaverPicks() {
    if (!el.naver) return;
    var nv = data && data.naver ? data.naver : null;
    var picks = nv && Array.isArray(nv.picks) ? nv.picks : [];
    if (!picks.length) { el.naver.hidden = true; return; }
    if (nv.title && el.naverTitle) el.naverTitle.textContent = nv.title;
    if (el.naverSub) el.naverSub.textContent = nv.sub || "";
    if (el.naverDisclosure) el.naverDisclosure.textContent = nv.disclosure || "이 포스팅은 네이버 쇼핑 커넥트 활동의 일환으로, 판매 발생 시 수수료를 제공받습니다.";
    el.naverList.innerHTML = "";
    picks.forEach(function (p) { el.naverList.appendChild(naverPickCard(p, nv.updatedAt)); });
    el.naver.hidden = false;
  }

  /* ── P0: 딥링크 착지 (?item=<id> 또는 #item-<id>) ── */
  var targetTimer = null;
  function clearTargetHighlight() {
    Array.prototype.forEach.call(document.querySelectorAll(".card.is-target"), function (n) {
      n.classList.remove("is-target");
    });
  }
  /* 딥링크 착지: 스무스 스크롤 없이 즉시 · 스티키 헤더 바로 아래(block: "start")로.
   * scroll-margin-top(styles.css)이 헤더 높이만큼 비워 둔 자리에 카드 상단이 붙는다. */
  function landOnTarget(target) {
    try {
      target.scrollIntoView({ behavior: "instant", block: "start" });
    } catch (_) {
      /* "instant"를 모르는 브라우저: auto(즉시)로 상단 정렬, 그것도 안 되면 기본 동작 */
      try { target.scrollIntoView({ behavior: "auto", block: "start" }); }
      catch (_2) { target.scrollIntoView(true); }
    }
  }
  function focusItem(id) {
    var domId = targetElementId(id);
    if (!domId) return false;
    var target = document.getElementById(domId);
    if (!target && itemById(id) && (state.category !== "all" || state.query)) {
      /* 필터·검색으로 화면에 없으면 전체 보기로 되돌린 뒤 다시 찾는다 */
      state.query = ""; if (el.q) el.q.value = "";
      selectTab("all");
      target = document.getElementById(domId);
    }
    if (!target) { clearTargetHighlight(); return false; }
    clearTargetHighlight();
    target.classList.add("is-target");
    landOnTarget(target);
    clearTimeout(targetTimer);
    targetTimer = setTimeout(function () { target.classList.remove("is-target"); }, 12000);
    return true;
  }
  function applyDeepLink() {
    var id = parseDeepLinkId(location.search || "", location.hash || "");
    if (id) { focusItem(id); return; }
    var h = String(location.hash || "").toLowerCase();
    if (h === "#naver-picks" || h === "#naverpicks") jumpToNaverPicks();
  }

  function start(d) {
    data = d;
    var dates = [];
    /* 가격 미확인 상품(priceVerified:false)의 낡은 확인일은 기준일 안내에 넣지 않는다 */
    data.items.forEach(function (it) { if (it.priceVerified === false) return; if (dates.indexOf(it.checkedAt) === -1) dates.push(it.checkedAt); });
    dates.sort();
    el.basisDate.textContent = dates.join(" · ");
    /* 헤더 배지: data.updatedAt·data.naver.updatedAt에서만 만든다 (하드코딩 날짜 없음) */
    el.stamp.textContent = headerDateBadge(data.updatedAt, data.naver && data.naver.updatedAt) || "쿠팡·네이버 확인일";
    buildTabs(); buildNaverChip(); renderCombos(); renderNaverPicks(); render();
    var t = null;
    el.q.addEventListener("input", function (e) {
      clearTimeout(t); var v = e.target.value;
      t = setTimeout(function () { state.query = v; render(); }, 120);
    });
    window.addEventListener("hashchange", applyDeepLink);
    applyDeepLink();
  }

  fetch(DATA_URL, { cache: "no-cache" })
    .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
    .then(start)
    .catch(function (err) { el.resultLine.textContent = "데이터를 불러오지 못했어요: " + err.message; });
})();
