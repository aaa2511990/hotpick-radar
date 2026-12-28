# 🛍️ HotPick Radar · 오늘의 인기템

쿠팡 베스트에서 실제로 오르는 상품만 골라, 오늘 확인된 가격과 함께 보여주는 **정적 웹앱**입니다.
빌드 도구 없이 HTML/CSS/JS + JSON 하나로 돌아가서 GitHub Pages·Vercel 무료 플랜에 그대로 올릴 수 있습니다.

- **2축 앱**: 1축 K뷰티레이더(화장품·약국)와 별개로, 이쪽은 **생활 인기템·가성비 큐레이션**
- **수익 모델**: 사업자등록 없이 **쿠팡 파트너스(개인 명의, `AF8730005`) + 애드센스**, 5월 종합소득세 신고
- **비용**: 0원 (GitHub + Vercel 무료 정적 호스팅)

## 지금 상태 (2026-12-28)

| 항목 | 상태 |
| --- | --- |
| 배포 | **Cloudflare Pages (무료)** — https://hotpick-radar.pages.dev/ |
| 상품 데이터 | **22종** (6개 카테고리: 새해·떡국 5 · 장보기·생필품 5 · 겨울·한파 3 · 생활·주방 3 · 소형가전 3 · 연말·홈트 3) — 신규 10종 2026-12-28 확인가, 기존 12종 2026-12-16 기록가 |
| 화면 | 모바일 390×844·데스크톱 1280×800 검증 (7개 탭·검색·링크 정상, 콘솔 에러 0) |
| 제휴 링크 | **22/22 연결됨** — 모두 `link.coupang.com/a/...` 단축 링크 |
| 애드센스 | 미연동 (승인 후 `index.html` 주석 슬롯 사용) |
| Analytics | 미연동 (배포 후 주석 슬롯 사용) |

## 파일 구성

```
hotpick-radar/
├── index.html               화면 골격 + 애드센스·Analytics 주석 슬롯
├── styles.css               모바일 우선, 고대비, 심플 (390px 기준)
├── app.js                   탭·검색·카드 렌더 (의존성 없음)
├── data/items.json          ★ 상품 22종 데이터 (여기만 고치면 사이트가 바뀝니다)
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

- `category`는 `newyear` · `grocery` · `winter` · `living` · `appliance` · `yearend` 중 하나
- `dealPrice`는 오늘 하루 특가가 있을 때만 숫자로, 없으면 `null`
- `affiliateUrl`이 비어 있으면 버튼이 **"쿠팡 링크 준비 중"**(누를 수 없음)으로 안전하게 뜹니다

## 제휴 링크 연결 (사용자가 할 일)

`COUPANG_LINKS_TODO.md`의 12개 상품을 쿠파스(쿠팡 파트너스 앱/웹)에서 검색해 `link.coupang.com/a/...` 단축 링크를 뽑고, 같은 표의 오른쪽 칸에 붙여 주시면 됩니다.
링크를 `data/items.json`의 `affiliateUrl`에 넣고 저장하면 그 상품부터 바로 `🛒 쿠팡에서 최저가 보기 ↗`로 열립니다.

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
- [ ] 쿠파스 단축 링크 9~12번 채우기
- [ ] 애드센스 승인 후 슬롯 활성화 (정적 사이트는 승인까지 콘텐츠가 더 필요할 수 있음)
- [ ] Vercel Analytics 스크립트 주석 해제 후 유입·클릭 집계
- [ ] 2주 뒤 가격·순위 갱신 (K뷰티레이더처럼 주 2회 예약 실행으로 돌리면 토큰을 아낌)
