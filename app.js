/* HotPick Radar — 정적 MVP. data/items.json 하나만 고치면 화면이 바뀝니다. */
(function () {
  "use strict";

  var DATA_URL = "data/items.json";
  var state = { category: "all", query: "" };
  var data = null;

  var el = {
    basis: document.getElementById("basisLine"),
    footDate: document.getElementById("footDate"),
    tabs: document.querySelector(".tabs"),
    list: document.getElementById("list"),
    empty: document.getElementById("empty"),
    resultLine: document.getElementById("resultLine"),
    q: document.getElementById("q")
  };

  var WEEKDAY = ["일", "월", "화", "수", "목", "금", "토"];

  function won(n) {
    return Number(n).toLocaleString("ko-KR");
  }

  function formatDate(iso) {
    var p = String(iso).split("-");
    if (p.length !== 3) return iso;
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    return p[0] + "년 " + Number(p[1]) + "월 " + Number(p[2]) + "일 (" + WEEKDAY[d.getDay()] + ")";
  }

  function shortDate(iso) {
    var p = String(iso || data.updatedAt).split("-");
    if (p.length !== 3) return String(iso || data.updatedAt);
    return Number(p[1]) + "/" + Number(p[2]);
  }

  function categoryOf(id) {
    for (var i = 0; i < data.categories.length; i++) {
      if (data.categories[i].id === id) return data.categories[i];
    }
    return { id: id, label: id, emoji: "", note: "" };
  }

  function normalized(s) {
    return String(s || "").toLowerCase().replace(/\s+/g, "");
  }

  /* ── 탭 ─────────────────────────────── */
  function buildTabs() {
    var tabs = [{ id: "all", label: "전체", emoji: "" }].concat(data.categories);

    tabs.forEach(function (cat, idx) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tab";
      btn.setAttribute("role", "tab");
      btn.id = "tab-" + cat.id;
      btn.dataset.category = cat.id;
      btn.setAttribute("aria-selected", cat.id === state.category ? "true" : "false");
      btn.tabIndex = cat.id === state.category ? 0 : -1;

      var count = cat.id === "all"
        ? data.items.length
        : data.items.filter(function (it) { return it.category === cat.id; }).length;

      btn.innerHTML =
        (cat.emoji ? cat.emoji + " " : "") + cat.label +
        '<span class="count">' + count + "</span>";

      btn.addEventListener("click", function () {
        selectTab(cat.id);
      });

      btn.addEventListener("keydown", function (e) {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        e.preventDefault();
        var next = (idx + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
        var target = document.getElementById("tab-" + tabs[next].id);
        selectTab(tabs[next].id);
        if (target) target.focus();
      });

      el.tabs.appendChild(btn);
    });
  }

  function selectTab(id) {
    state.category = id;
    Array.prototype.forEach.call(el.tabs.querySelectorAll(".tab"), function (btn) {
      var on = btn.dataset.category === id;
      btn.setAttribute("aria-selected", on ? "true" : "false");
      btn.tabIndex = on ? 0 : -1;
    });
    render();
  }

  /* ── 카드 ───────────────────────────── */
  function cardFor(item) {
    var cat = categoryOf(item.category);
    var li = document.createElement("li");
    li.className = "card";

    var top = document.createElement("div");
    top.className = "card-top";

    var rank = document.createElement("span");
    rank.className = "rank";
    rank.textContent = item.order;
    rank.setAttribute("aria-label", cat.label + " " + item.order + "번째");
    top.appendChild(rank);

    if (item.badge) {
      var chip = document.createElement("span");
      chip.className = "chip" + (item.dealPrice ? " deal" : "");
      chip.textContent = item.badge;
      top.appendChild(chip);
    }

    var catTag = document.createElement("span");
    catTag.className = "cat-tag";
    catTag.textContent = cat.emoji + " " + cat.label;
    top.appendChild(catTag);
    li.appendChild(top);

    var name = document.createElement("h3");
    name.className = "name";
    name.textContent = item.name;
    li.appendChild(name);

    var point = document.createElement("p");
    point.className = "point";
    point.textContent = item.point;
    li.appendChild(point);

    var row = document.createElement("div");
    row.className = "price-row";

    var price = document.createElement("span");
    price.className = "price";
    price.innerHTML = won(item.price) + '<span class="won">원</span>';
    row.appendChild(price);

    if (item.listPrice && item.listPrice > item.price) {
      var list = document.createElement("span");
      list.className = "list-price";
      list.textContent = won(item.listPrice) + "원";
      row.appendChild(list);
    }
    if (item.discount) {
      var dc = document.createElement("span");
      dc.className = "discount";
      dc.textContent = item.discount + "%↓";
      row.appendChild(dc);
    }
    li.appendChild(row);

    var basis = document.createElement("p");
    basis.className = "price-basis";
    basis.textContent = "(" + shortDate(item.checkedAt) + " 기준 참고 · 실제 가격은 쿠팡에서 확인)";
    li.appendChild(basis);

    if (item.dealPrice) {
      var dp = document.createElement("p");
      dp.className = "deal-price";
      dp.textContent = "오늘 하루 " + won(item.dealPrice) + "원";
      li.appendChild(dp);
    }

    if (item.priceNote) {
      var note = document.createElement("p");
      note.className = "price-note";
      note.textContent = item.priceNote;
      li.appendChild(note);
    }

    li.appendChild(ctaFor(item));

    var disc = document.createElement("p");
    disc.className = "cta-note";
    disc.textContent = "쿠팡 파트너스 활동으로 수수료를 받을 수 있습니다.";
    li.appendChild(disc);

    return li;
  }

  function ctaFor(item) {
    var hasLink = typeof item.affiliateUrl === "string" && item.affiliateUrl.trim() !== "";

    if (!hasLink) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cta";
      btn.setAttribute("aria-disabled", "true");
      btn.textContent = "🛒 쿠팡 링크 준비 중";
      return btn;
    }

    var a = document.createElement("a");
    a.className = "cta";
    a.href = item.affiliateUrl;
    a.target = "_blank";
    a.rel = "noopener sponsored nofollow";
    a.innerHTML = "🛒 쿠팡에서 최저가 보기" + '<span class="arrow" aria-hidden="true">↗</span>';
    a.setAttribute("aria-label", item.name + " 쿠팡에서 최저가 보기 (새 창)");
    return a;
  }

  /* ── 렌더 ───────────────────────────── */
  function filtered() {
    var q = normalized(state.query);
    return data.items.filter(function (item) {
      if (state.category !== "all" && item.category !== state.category) return false;
      if (!q) return true;
      var hay = normalized(
        [item.name, item.point, item.searchKeyword, categoryOf(item.category).label].join(" ")
      );
      return hay.indexOf(q) !== -1;
    });
  }

  function render() {
    // 배열 순서(카테고리 묶음)를 그대로 유지한다. 전체 탭에서 카테고리가 섞이지 않게.
    var items = filtered();

    el.list.innerHTML = "";
    items.forEach(function (item) {
      el.list.appendChild(cardFor(item));
    });

    el.empty.hidden = items.length !== 0;

    var label = state.category === "all"
      ? "전체"
      : categoryOf(state.category).emoji + " " + categoryOf(state.category).label;
    var qText = state.query.trim() ? " · 검색어 '" + state.query.trim() + "'" : "";
    el.resultLine.textContent = label + " " + items.length + "개" + qText;
  }

  /* ── 시작 ───────────────────────────── */
  function start(d) {
    data = d;

    el.basis.textContent = formatDate(data.updatedAt) + " 기준 · 쿠팡 베스트 순위에서 뽑은 인기템 " +
      data.items.length + "종";
    el.footDate.textContent = data.updatedAt;

    buildTabs();
    render();

    var t = null;
    el.q.addEventListener("input", function (e) {
      clearTimeout(t);
      var v = e.target.value;
      t = setTimeout(function () {
        state.query = v;
        render();
      }, 120);
    });
  }

  fetch(DATA_URL, { cache: "no-cache" })
    .then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    })
    .then(start)
    .catch(function (err) {
      el.basis.textContent = "상품 데이터를 불러오지 못했어요.";
      el.resultLine.textContent = "";
      console.error("[HotPick Radar] 데이터 로드 실패:", err);
    });
})();
