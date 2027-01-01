# eum-studio.github.io — 루트 허브 사이트 배포 기록

작성 2026-12-13. 네이버 서치어드바이저가 **사이트를 호스트 단위(`https://eum-studio.github.io`)로 등록**하기 때문에 만든 루트 페이지입니다. 본체(공인중개사 기출 CBT)는 `https://eum-studio.github.io/Prize/` (저장소 `Eum-Studio/Prize`, 로컬 `sites/cert-cbt/`)에 있습니다.

## 저장소

| 항목 | 값 |
|---|---|
| 저장소 | https://github.com/Eum-Studio/eum-studio.github.io (public, `main`) |
| Pages | `Deploy from a branch` · `main` · `/(root)` · HTTPS 강제 `true` |
| 배포 URL | https://eum-studio.github.io/ |
| 로컬 경로 | `sites/root-hub/` |

## 파일

- `index.html` — **통합 허브**. 기출이음(`/Prize/`)·기준노트(`/Blog/`)·유튜브 ‘피치’를 카드로 연결하고, 하위 사이트 바로 가기 목록과 JSON-LD(WebSite·ItemList)를 둡니다. 네이버 소유확인 메타태그 유지
- `build_hub.py` — 하위 두 사이트의 `sitemap.xml`을 읽어 호스트 통합 `sitemap.xml`과 `robots.txt`를 다시 씁니다(새 글 배포 후 한 번 실행)
- `sitemap.xml` — 루트 1 + `/Prize/` 14 + `/Blog/` 21 = **36 URL** 통합
- `robots.txt` — `Allow: /` + `Sitemap:` 3줄(통합·`/Prize/`·`/Blog/`)
- `ads.txt` — 호스트 루트용. AdSense 승인 후 pub-ID 한 곳(`eum-studio.github.io/ads.txt`)만 채우면 `/Prize/`·`/Blog/` 모두에 적용
- `.nojekyll` — Jekyll 처리 없이 그대로 배포

## 네이버 서치어드바이저

- 등록 단위: **호스트** `https://eum-studio.github.io` (경로 입력은 받지 않고 호스트로 정규화됨)
- 소유확인: **HTML 태그** 방식
  - 토큰 `cbdb818aa2982820022f46deac7fc4cd27b72416`
  - 루트 `index.html`(이 사이트)과 `/Prize/index.html`(cert-cbt의 `build.py` `VERIFY["naver"]`) **양쪽에 동일 토큰** 반영
  - 사용자가 서치어드바이저에서 **소유확인 완료**
- 사이트맵: 사용자가 **`sitemap.xml` 제출 완료**(루트 기준). 루트·`/Prize/` 두 주소 모두 200이라 어느 쪽으로 제출해도 동일 내용입니다.
- 웹페이지 수집 요청: 주요 7개 URL 안내(홈·회차 3·과목 6 중 7개).

## 검증(2026-12-13 12:08 KST)

```
https://eum-studio.github.io/                 200  (naver-site-verification 메타 노출)
https://eum-studio.github.io/robots.txt       200
https://eum-studio.github.io/sitemap.xml      200  (loc 36개 — Prize 14 + Blog 21 + 루트)
https://eum-studio.github.io/Prize/           200
https://eum-studio.github.io/Prize/sitemap.xml 200 (loc 14개)
```

## 재빌드가 필요할 때

- 본체 문항·페이지를 바꾸면 `sites/cert-cbt/`에서 `python3 build.py && python3 verify.py` → `git push` (별도 저장소).
- 이 허브의 링크·문구를 바꾸면 `sites/root-hub/`의 `index.html`을 고치고, `python3 build_hub.py`로 `sitemap.xml`·`robots.txt`를 다시 만든 뒤 배포합니다.
- 하위 사이트에 글·회차가 늘면 `python3 build_hub.py` 한 번이면 통합 sitemap에 반영됩니다.

## 참고: 네이버 로그인 차단

원격 브라우저는 네이버 로그인에서 **"이 환경에서는 로그인할 수 없어요"**(자동화/안전하지 않은 환경 의심)로 차단되어, 비밀번호·QR 로그인 모두 실패했습니다. 그래서 서치어드바이저 작업(사이트 등록·소유확인·사이트맵 제출)은 사용자가 폰에서 수행했고, 토큰 반영·빌드·배포·검증은 이 작업에서 처리했습니다. 다음에 같은 일이 있으면 처음부터 사용자 폰에서 등록을 받는 편이 빠릅니다.

## 2026-12-14 배포 — GA4 태그 + 포털 노출 SEO + IndexNow

| 항목 | 값 |
|---|---|
| 커밋 | `ce7ba21` — `feat(analytics,seo): GA4 태그(G-CE0N0MQ63E) 삽입 + title 브랜드 우선·keywords·WebSite JSON-LD 정비` |
| GA4 | 속성 `이음 통합 웹`(계정 `이음`), 웹 스트림 `이음 통합`, 측정 ID `G-CE0N0MQ63E`. 허브 `<head>`에 gtag.js 직접 삽입 |
| title | `기출이음 · 기준이음 — 공인중개사 기출 CBT와 생활 제도 정보` (브랜드 우선) + `og:title`·`og:site_name` 동일 |
| keywords | `기출이음, 기준이음, 공인중개사 기출문제, 기출문제 CBT, 생활법률, 제도 정보` |
| JSON-LD | `WebSite` name `기출이음 · 기준이음`, description을 통합 허브 문구로 교체 (ItemList는 유지) |
| IndexNow | 키 파일 `73ba1530b4b331a1c4fd6fd880718d37.txt`(호스트 루트)로 Bing·IndexNow 참여 엔진에 변경 통보 |

### 검색엔진 콘솔 (2026-12-14)

- Search Console에 **`https://eum-studio.github.io/` URL 접두어 속성 신규 추가**, 소유확인은 **Google 애널리틱스(GA4)** 방법으로 자동 확인됨. → gtag.js를 지우면 소유확인이 풀리므로 태그를 유지해야 함.
- 이 속성에서 `sitemap.xml` 제출(2026-12-14). 기존 `/Blog/sitemap.xml`·`/Prize/sitemap.xml` 행은 상태가 `가져올 수 없음`으로 남아 있어 며칠 뒤 재확인 필요.
- 색인 생성 요청: `https://eum-studio.github.io/`, `/Blog/`, `/Prize/` 세 주소 모두 "우선순위 크롤링 대기열에 추가됨".
- Google·Bing의 `ping?sitemap=` 엔드포인트는 **종료됨**(Google 404, Bing 410). 색인 통보는 Search Console URL 검사 + IndexNow로 한다.

## 2026-12-14 배포 — 4번째 서비스 `하루이음`(`/Games/`) 연동

| 항목 | 값 |
|---|---|
| 서비스 | **하루이음** — 데일리 미니게임(낱말 추론·숫자 24·연결 찾기), 로컬 `sites/daily-games/` |
| 배포 위치 | 이 저장소의 **`Games/` 디렉터리** (별도 저장소 없이 `https://eum-studio.github.io/Games/`) |
| 허브 | 4번째 카드(`DAILY GAMES · 데일리 미니게임`, 링크 `/Games/`) + 상단 내비 `하루이음` + 바로 가기 4번째 열 |
| 통합 sitemap | `build_hub.py`가 `Games/sitemap.xml`에서 **대표 4개 URL**(`/Games/`, `word.html`, `math.html`, `link.html`)만 골라 넣는다 → 총 **41 URL** |
| robots | `Sitemap: .../Games/sitemap.xml` 한 줄 추가 (4줄) |
| 연동 방향 | 허브 → 하루이음은 카드·내비·바로 가기 링크. CBT 결과 화면에서 `?from=cbt`로 넘어온 방문자에게만 하루이음이 복귀 배너를 띄운다. (2026-12-23 사용자 승인 교차링크 개선으로 모든 하루이음 페이지 푸터 '함께하는 곳'에 기출이음 형제 사이트 링크 1개를 추가 — 게임 화면 안내·선택지는 종전대로 없음) |

### 배포 절차 (하루이음을 고칠 때)

```bash
cd sites/daily-games
python3 verify.py --browser            # 통과 확인
cd ../root-hub
cp -r ../daily-games/{*.html,assets,data,sitemap.xml,robots.txt,site.webmanifest,ads.txt} Games/
python3 build_hub.py                   # 통합 sitemap·robots 재생성
git add -A && git commit -m "feat(games): 하루이음 배포" && git push
```

- `Games/`에는 배포 산출물만 둔다. `verify.py`·`set_base.py`·`SOLUTIONS.md`·`benchmark_notes.md`·`DEPLOY.md` 같은 제작용 파일은 올리지 않는다(정답 유출 방지).


## 배포 기록 (2026-12-23) — 하루이음 푸터 → 기출이음 링크·guide → 망각곡선 글 링크

| 항목 | 결과 |
|---|---|
| 커밋 | `f02a21a` (`feat(games,links): 하루이음 푸터에 기출이음(1,480문항) 링크 추가, guide의 아홉 칸 기억 설명에 망각곡선 글 링크 추가`) |
| 변경 | `Games/*.html` 24페이지(404 제외) 푸터 `.sibling-links`에 `기출이음 — 자격증 기출 CBT 1,480문항` 링크 추가 · `Games/guide.html` '아홉 칸 기억' 설명 아래 기준이음 `망각곡선-복습-간격-공부법` 글로 가는 문맥 링크 추가 |
| 원본 | `sites/daily-games/`(같은 24개 파일)에서 검증 후 동기화. `daily-games/verify.py` `check_bridge`를 새 규칙(푸터 형제 링크 1개만 허용·게임 안내/선택지 없음·404 제외)으로 갱신 |
| 검증 | `sites/daily-games`: `verify.py` 통과 2800 · 실패 0, `verify.py --browser`(Playwright) 통과 3432 · 실패 0 |
| 라이브 | `https://eum-studio.github.io/Games/`·`guide.html` 포함 사이트맵 24 URL HTTP 200, 푸터 링크·guide 링크 반영 확인 |
| IndexNow | Games 24 URL(사이트맵 기준) 포함 72 URL 통보 → HTTP 200 |

## 배포 기록 (2027-01-02) — 하루이음 동적 게임 1종(한 줄 컵 찾기) · 통합 sitemap 198 URL · 기출이음 2200문항 · 기준이음 62편

| 항목 | 결과 |
| --- | --- |
| 커밋 | `Games/`에 `cup.html`·`assets/js/cup.js` 추가, 바뀐 `Games/*.html`·`assets/js/arcade.js`·`assets/js/home.js` 등 · `build_hub.py` Games 필터에 `/cup.html` 추가 |
| 하루이음 | 동적 게임 **한 줄 컵 찾기**(id `cup`, 동적 ㉔, 컵 추적 셸 게임) 1종 추가 → 동적 24종 + 퍼즐 3종 = **27종**. 홈 '오늘의 세 칸' = 컵 찾기·여섯 칸 맞추기·한 줄 줄다리기, '전체 게임'에 컵 찾기 타일 추가 |
| 기출이음 | 2022년 제33회 공인중개사 2차 1교시 80문항 추가(누적 **2200문항**, 자격 5종). `/Prize/sitemap.xml` 97 URL |
| 기준이음 | 2027-01-02 신규 2편(연말정산 간소화 1월 15일 개통·일괄제공 1월 19일, 사회보장정보시스템 연도전환 1월 4일 08시) → 총 **62편**, `/Blog/sitemap.xml` 72 URL |
| 통합 sitemap | `build_hub.py`: Prize 97 + Blog 72 + Games 28(대표 URL만) + 루트 1 = **198 URL** |
| 검증 | `sites/daily-games`: `verify.py` 통과 3458 · 실패 0, `verify.py --browser` 통과 4365 · 실패 0(Playwright, 390·1280, 콘솔 0) |
