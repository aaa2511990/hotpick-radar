# 🛍️ HotPick Radar · 오늘의 인기템

쿠팡 베스트에서 실제로 오르는 상품만 골라, 오늘 확인된 가격과 함께 보여주는 **정적 웹앱**입니다.
빌드 도구 없이 HTML/CSS/JS + JSON 하나로 돌아가서 GitHub Pages·Vercel 무료 플랜에 그대로 올릴 수 있습니다.

- **2축 앱**: 1축 K뷰티레이더(화장품·약국)와 별개로, 이쪽은 **생활 인기템·가성비 큐레이션**
- **수익 모델**: 사업자등록 없이 **쿠팡 파트너스(개인 명의, `AF8730005`) + 애드센스**, 5월 종합소득세 신고
- **비용**: 0원 (GitHub + Vercel 무료 정적 호스팅)

## 지금 상태 (2027-01-01)

| 항목 | 상태 |
| --- | --- |
| 배포 | **Cloudflare Pages (무료)** — https://hotpick-radar.pages.dev/ |
| 상품 데이터 | **30종** (7개 카테고리: 새해·떡국 5 · 장보기·생필품 9 · 겨울·한파 6 · 생활·주방 3 · 소형가전 3 · 연말·홈트 3 · 반려동물 1) — **2027-01-01 신규 30번째 상품 '우양 추억의 핫도그 (냉동), 80g, 2개, 5개입'**(`grocery-hotdog`, 9,990원·개당 약 999원·100g당 약 1,249원·★4.5 리뷰 159·로켓프레시, 단축링크 `jW0cnoCGtg` → 쿠팡 8584800667·itemId 24892924854 2개·5개입, lowchart.com·honeydeal.ai 1/1 실측) · 2026-12-31 차량·한파 3종 추가(탐사 차량용 성에방지 커버 · 엑스핏 차량용 성에제거기 · 불스원 레인OK 워셔액 2개, 단위가격 `개당 약 3,865원`) · 탐사 고양이 간식 추가(대표 실물 사진 `assets/thumbs/pet-cat-treat.webp`·단위가격 `개당 약 280원 · 10g당 약 140원`) · 12-28 교정·확인가 12종 · **2026-12-31 실측 갱신 10종**(가습기·핫팩·전기요·키친타월·테이프클리너·전기주전자·보풀제거기·멀티탭·크레아틴·뉴케어 올프로틴 — 공개 가격추적 사이트 thetiming.kr·dealpan.kr·바닥가·salttae.kr, 단축링크→쿠팡 상품번호 대조, 상품별 `priceSource`) · 펩시제로 2026-12-30 03:59 확인 18,300원(품절) · **2027-01-01 링크-상품 불일치 2종 링크 상품 기준 동기화**(`living-battery`: '벡셀 알카라인 AA 건전지 50개입' 15,970원·개당 약 319원·★4.5 리뷰 3,291·판매자 배송 → 네이버 40입 20,900원과 단위가격 비교(쿠팡 39% 저렴) / `yearend-calendar`: '2027년 벽걸이 음력 윤전 큰글씨 달력, 1개' 8,900원·1,000원 할인 시 7,900원·리뷰 433·로켓배송) — 가격 미확인 카드 0장 |
| 화면 | 모바일 390×844·데스크톱 1280×800 검증 (8개 탭·검색·링크 정상, 콘솔 에러 0) |
| 제휴 링크 | **30/30 연결됨(중복 0)** — 모두 `link.coupang.com/a/...` 단축 링크, 2026-12-28 `trac_ctag` 상품 ID 전수 대조 완료 · 12-31 추가·교체 4종(성에방지 커버 `8304588513` · 성에제거기 `53074724` · 워셔액 `5749856293` · 가습기 `324788226`)도 `trac_ctag`·`trac_lptag=AF8730005` 확인 · **2027-01-01 신규 `grocery-hotdog`**(단축링크 `jW0cnoCGtg` → 쿠팡 8584800667·itemId 24892924854 '우양 추억의 핫도그 (냉동), 80g, 2개, 5개입' 9,990원) · 12-31 재대조에서 찾은 링크-카드 불일치 2건은 **2027-01-01 링크가 여는 쿠팡 상품 기준으로 카드 동기화 완료**: `living-battery`(jwdXTN17vw → 쿠팡 4737370566 '벡셀 알카라인 AA 건전지' 1개입×50개 15,970원) · `yearend-calendar`(jwek1xpaHQ → 쿠팡 8551691135 '2027년 벽걸이 음력 윤전 큰글씨 달력, 1개' 8,900원, 1,000원 할인 시 7,900원) — 단축링크 원형 유지 |
| 자체 카운터 | Cloudflare Pages Functions(`/api/event`, `/api/stats`) + KV `HOTPICK_EVENTS` — 방문·`?ref=`·상품/꿀조합 클릭 집계 |
| 애드센스 | 미연동 (승인 후 `index.html` 주석 슬롯 사용) |
| Analytics | 미연동 (자체 카운터로 대체) |

## 파일 구성

```
hotpick-radar/
├── index.html               화면 골격 + 애드센스·Analytics 주석 슬롯
├── styles.css               모바일 우선, 고대비, 심플 (390px 기준)
├── app.js                   탭·검색·카드 렌더 + 카운터 전송(의존성 없음)
├── data/items.json          ★ 상품 30종 데이터 (여기만 고치면 사이트가 바뀝니다)
├── assets/thumbs/           320px WebP 썸네일 (네이버 픽 8종 연출 이미지 + 반려동물 실물 사진 1종)
├── functions/
│   ├── _lib/counter.js      카운터 공용 유틸 (라우팅 안 됨)
│   └── api/
│       ├── event.js         POST /api/event — visit · product_click · combo_click 기록
│       └── stats.js         GET  /api/stats?days=7 — 공개 집계 JSON
├── tests/counter.test.mjs   Mock KV 로컬 테스트 (node --test)
├── package.json             type: module + npm test
├── vercel.json              정적 배포 설정 (data/items.json 캐시 헤더)
├── COUPANG_LINKS_TODO.md    쿠파스 단축 링크 12개 요청서
├── MUSE_PROMPT.md           첫 홍보 쇼츠(9:16, 10~15초) 프롬프트
└── README.md
```

## 로컬에서 보기

```bash
cd hotpick-radar
python3 -m http.server 8080
# 브라우저에서 http://localhost:8080
```

`index.html`을 파일로 바로 열면 `fetch('data/items.json')`이 막혀 목록이 안 나옵니다. 반드시 위처럼 서버로 띄워 확인하세요.

## 운영 규칙 (지킬 것)

1. **추정가 금지.** 가격은 확인된 값만 넣고 `checkedAt`에 확인 날짜를 남깁니다. 확인 못 한 상품은 가격을 비우고 "확인 중"으로 표기합니다.
   - 공개 가격추적 사이트(thetiming.kr·dealpan.kr·바닥가·salttae.kr·pricelog.io 등)에서 12/30~12/31 현재가를 확인한 상품만 `checkedAt`을 갱신하고 `priceSource`에 출처를 적습니다.
   - 최근 가격을 확인하지 못한 상품(예: 단축링크가 카드와 다른 상품으로 연결됨)은 `"priceVerified": false` — `checkedAt`은 그대로 두고, 카드에는 낡은 날짜 대신 `쿠팡에서 가격 확인` 배지 + `이전 참고가`로 표시하며 비교 바를 띄우지 않습니다.
2. **쿠팡 직접 크롤링 금지.** 이 서버 IP는 `coupang.com`이 403으로 막혀 있습니다. 대신 `rankingbox.kr`(쿠팡 파트너스 공식 API 기반 기록)과 웹 검색으로 이름·가격·순위를 확인합니다.
3. **공정위 고지 유지.** `index.html`의 `notice`(CTA 위)와 하단 `disclosure` 문구, 카드 하단 `cta-note`는 지우지 않습니다.
4. **가격 옆에는 기준일.** 카드의 `priceNote`에 "최저가 대비/기록 며칠 중" 같은 근거를 함께 적습니다.

## 상품 추가·교체 방법

`data/items.json`의 `items` 배열에 객체를 하나 더 넣으면 끝입니다.

```json
{
  "id": "winter-hand-warmer",
  "category": "winter",
  "order": 4,
  "name": "상품 정식 이름",
  "point": "왜 지금 많이 찾는지 한 줄 (근거 포함)",
  "badge": "TOP10 10일",
  "price": 9900,
  "listPrice": 15000,
  "discount": 34,
  "dealPrice": null,
  "priceNote": "추적 최저 9,500원과 400원 차이",
  "sourceRank": "쿠팡 생활용품 9위",
  "searchKeyword": "쿠파스에 넣을 검색어",
  "affiliateUrl": "",
  "checkedAt": "2026-12-15"
}
```

- `category`는 `newyear` · `grocery` · `winter` · `living` · `appliance` · `yearend` · `pet` 중 하나
- `thumb`(선택): `assets/thumbs/<id>.webp` (320×320 WebP · 60KB 미만) 가 있으면 이모지 대신 실물 사진으로 보여 줍니다
- `unitPrice`(선택): `{ "count": 50, "gramsEach": 20, "perGrams": 10 }` — 확인가와 확인된 규격으로 `개당 약 280원 · 10g당 약 140원` 단위가격을 계산해 카드에 굵게 표시합니다
- `dealPrice`는 오늘 하루 특가가 있을 때만 숫자로, 없으면 `null`
- `affiliateUrl`이 비어 있으면 버튼이 **"쿠팡 링크 준비 중"**(누를 수 없음)으로 안전하게 뜹니다

## 제휴 링크 연결 (사용자가 할 일)

`COUPANG_LINKS_TODO.md`의 12개 상품을 쿠파스(쿠팡 파트너스 앱/웹)에서 검색해 `link.coupang.com/a/...` 단축 링크를 뽑고, 같은 표의 오른쪽 칸에 붙여 주시면 됩니다.
링크를 `data/items.json`의 `affiliateUrl`에 넣고 저장하면 그 상품부터 바로 `🛒 쿠팡에서 최저가 보기 ↗`로 열립니다.

## 자체 카운터 (Cloudflare Pages Functions + KV, 0원)

- `POST /api/event` — 본문 `{ event, ref?, sid? }`:
  - `visit`: 페이지 1회 진입(`sessionStorage`로 새로고침 중복 방지 + 서버 `sid` 24시간 중복 방지), `?ref=` → `utm_source=` 순으로 정규화(영문/숫자/`_`/`-` 1~24자, 없으면 `direct`), 빈 UA·봇 UA 제외
  - `product_click`: `{ event, id, category, ref }`
  - `combo_click`: `{ event, comboId, itemId?, ref }`
  - KV `day:YYYY-MM-DD`(KST)에 `{ total, clicks, refs, products, combos, categories, clickRefs, updatedAt }` 누적(키 단위 직렬화 read-modify-write, 180일 보관)
  - KV 미바인딩·저장 실패여도 `200 { ok:false, reason }` — 사이트·링크 이동은 절대 막지 않음
  - 개인정보(IP·UA 원문·쿠키·경로) 저장 0. UA는 봇 필터에만 쓰고 버림
- `GET /api/stats?days=7` — `days` 1~30(기본 7). 응답 예시:

```json
{
  "ok": true, "kvBound": true, "days": 7,
  "from": "2026-12-22", "to": "2026-12-28", "generatedAt": "2026-12-28T12:00:00.000Z",
  "totalVisits": 12, "totalClicks": 5, "productClicks": 4, "comboClicks": 1,
  "byRef": { "threads": 9, "direct": 3 },
  "clicksByRef": { "threads": 4, "direct": 1 },
  "byCategory": { "newyear": 3, "winter": 1 },
  "topProducts": [ { "id": "newyear-tteokguk", "name": "곰곰 우리쌀 떡국떡 1kg", "category": "newyear", "clicks": 2 } ],
  "topCombos": [ { "id": "newyear-table", "title": "새해 떡국 한 상", "clicks": 1 } ],
  "daily": [ { "date": "2026-12-22", "visits": 0, "clicks": 0, "productClicks": 0, "comboClicks": 0 } ]
}
```

- 환경변수 `STATS_KEY`가 **설정된 경우에만** `Authorization: Bearer <key>` 또는 `?key=<key>`를 검증합니다. 미설정이면 익명 합계만 공개(대시보드가 그대로 GET).
- KV 미바인딩이어도 `200 { ok:false, reason:"kv_not_bound", kvBound:false, ...0값 }`을 돌려줍니다.

### Cloudflare에서 KV 바인딩 1분 안내

1. https://dash.cloudflare.com → 왼쪽 **Storage & Databases → KV** → **Create a namespace** → 이름 `hotpick-events` → **Add**.
2. 왼쪽 **Workers & Pages → hotpick-radar** → **Settings → Bindings** → **Add** → **KV namespace**.
3. **Variable name** `HOTPICK_EVENTS` 입력, KV namespace는 `hotpick-events` 선택 → Production·Preview 모두 **Save**.
4. **Deployments** 탭 → 최신 배포 `…` → **Retry deployment** → 1분 뒤 `https://hotpick-radar.pages.dev/api/stats?days=7`에서 `"kvBound": true` 확인.

### 로컬 테스트

```bash
cd hotpick-radar
node --test tests/
```

## 배포

**Cloudflare Pages 무료 플랜**으로 배포되어 있습니다. 주소는 https://hotpick-radar.pages.dev/ 이고, `aaa2511990/hotpick-radar` 레포의 `main` 브랜치 루트를 그대로 서비스합니다(Framework preset None, Build command 없음, Build output directory `/`).
`main`에 push하면 Cloudflare가 자동으로 다시 배포합니다(보통 1분 이내).

> 예전 GitHub Pages 주소(https://aaa2511990.github.io/hotpick-radar/)는 제휴 링크 사이트를 GitHub Pages 약관이 허용하지 않아 Cloudflare Pages로 옮겼습니다.

```bash
git add . && git commit -m "..." && git push
```

Vercel로도 올릴 수 있습니다: Framework Preset **Other**, Build Command 없음, Output Directory 루트(`.`).

## 다음 단계

- [x] 쿠파스 단축 링크 1~8번 → `affiliateUrl` 채우기 (2026-12-16)
- [x] GitHub `aaa2511990/hotpick-radar` 생성 + GitHub Pages 배포 (2026-12-16)
- [x] 쿠파스 단축 링크 25종 전수 교정·`trac_ctag` 대조 (2026-12-28)
- [x] 자체 카운터(`/api/event`·`/api/stats`) + Mock KV 테스트 (2026-12-28)
- [ ] Cloudflare 대시보드에서 KV `HOTPICK_EVENTS` 바인딩 (대표님 1분)
- [ ] `promo-dashboard`에 `GET https://hotpick-radar.pages.dev/api/stats?days=7` 연결
- [ ] 애드센스 승인 후 슬롯 활성화 (정적 사이트는 승인까지 콘텐츠가 더 필요할 수 있음)
- [ ] 2주 뒤 가격·순위 갱신 (K뷰티레이더처럼 주 2회 예약 실행으로 돌리면 토큰을 아낌)
