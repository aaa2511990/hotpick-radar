// HotPick Radar — 네이버 픽 8종 자체 제작 연출 썸네일 검증
// 실행: /workspace/.runtime/bin/node --test tests/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");
const itemsJson = JSON.parse(read("data/items.json"));
const picks = itemsJson.naver.picks;

test("네이버 픽 8종 — 모든 카드에 thumb 경로가 있고 실제 웹폰트 파일이 존재한다", () => {
  assert.equal(picks.length, 8);
  const seen = new Set();
  for (const p of picks) {
    assert.equal(typeof p.thumb, "string", `${p.id}: thumb 경로`);
    assert.match(p.thumb, /^assets\/thumbs\/[a-z0-9-]+\.webp$/, `${p.id}: 상대 경로 형식`);
    assert.equal(seen.has(p.thumb), false, `${p.id}: 썸네일 중복 없음`);
    seen.add(p.thumb);

    const abs = path.join(ROOT, p.thumb);
    assert.ok(existsSync(abs), `${p.id}: 파일 존재 ${p.thumb}`);
    const buf = readFileSync(abs);
    // WebP 컨테이너: "RIFF" .... "WEBP"
    assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF", `${p.id}: RIFF 헤더`);
    assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP", `${p.id}: WEBP 헤더`);
    const kb = statSync(abs).size / 1024;
    assert.ok(kb > 1 && kb < 60, `${p.id}: 모바일용 용량(현재 ${kb.toFixed(1)}KB)`);
  }
});

test("네이버 픽 썸네일 — 지연 로딩·object-fit·'연출' 안내 문구가 화면 소스에 있다", () => {
  const html = read("index.html");
  assert.ok(html.includes("썸네일은 자체 제작 연출 이미지이며 실제 패키지와 다를 수 있어요"), "섹션 안내 문구");
  assert.ok(html.includes('id="naverThumbNote"'), "안내 문구 요소");

  const css = read("styles.css");
  assert.match(css, /\.thumb img\s*\{[^}]*object-fit:\s*cover/, "썸네일 object-fit: cover");
  assert.match(css, /\.thumb-tag\s*\{/, "'연출' 미세 라벨 스타일");
  assert.ok(itemsJson.naver.disclosure === "이 포스팅은 네이버 쇼핑 커넥트 활동의 일환으로, 판매 발생 시 수수료를 제공받습니다.");
});
