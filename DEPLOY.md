# prize7777777.github.io — 루트 허브 사이트 배포 기록

작성 2026-12-13. 네이버 서치어드바이저가 **사이트를 호스트 단위(`https://prize7777777.github.io`)로 등록**하기 때문에 만든 루트 페이지입니다. 본체(공인중개사 기출 CBT)는 `https://prize7777777.github.io/Prize/` (저장소 `Prize7777777/Prize`, 로컬 `sites/cert-cbt/`)에 있습니다.

## 저장소

| 항목 | 값 |
|---|---|
| 저장소 | https://github.com/Prize7777777/Prize7777777.github.io (public, `main`) |
| Pages | `Deploy from a branch` · `main` · `/(root)` · HTTPS 강제 `true` |
| 배포 URL | https://prize7777777.github.io/ |
| 로컬 경로 | `sites/root-hub/` |

## 파일

- `index.html` — 안내 허브. 네이버 소유확인 메타태그 + `/Prize/`·`/Prize/cbt.html` 바로가기 카드
- `sitemap.xml` — 루트 1 + `/Prize/` 14개 = **15 URL**
- `robots.txt` — `Allow: /`, `Sitemap:` 두 줄(루트·`/Prize/`)
- `.nojekyll` — Jekyll 처리 없이 그대로 배포

## 네이버 서치어드바이저

- 등록 단위: **호스트** `https://prize7777777.github.io` (경로 입력은 받지 않고 호스트로 정규화됨)
- 소유확인: **HTML 태그** 방식
  - 토큰 `cbdb818aa2982820022f46deac7fc4cd27b72416`
  - 루트 `index.html`(이 사이트)과 `/Prize/index.html`(cert-cbt의 `build.py` `VERIFY["naver"]`) **양쪽에 동일 토큰** 반영
  - 사용자가 서치어드바이저에서 **소유확인 완료**
- 사이트맵: 사용자가 **`sitemap.xml` 제출 완료**(루트 기준). 루트·`/Prize/` 두 주소 모두 200이라 어느 쪽으로 제출해도 동일 내용입니다.
- 웹페이지 수집 요청: 주요 7개 URL 안내(홈·회차 3·과목 6 중 7개).

## 검증(2026-12-13 12:08 KST)

```
https://prize7777777.github.io/                 200  (naver-site-verification 메타 노출)
https://prize7777777.github.io/robots.txt       200
https://prize7777777.github.io/sitemap.xml      200  (loc 15개)
https://prize7777777.github.io/Prize/           200
https://prize7777777.github.io/Prize/sitemap.xml 200 (loc 14개)
```

## 재빌드가 필요할 때

- 본체 문항·페이지를 바꾸면 `sites/cert-cbt/`에서 `python3 build.py && python3 verify.py` → `git push` (별도 저장소).
- 이 허브의 링크·문구를 바꾸면 `sites/root-hub/`에서 수정 → `git commit && git push`. `sitemap.xml`은 본체 회차가 늘면 함께 갱신.

## 참고: 네이버 로그인 차단

원격 브라우저는 네이버 로그인에서 **"이 환경에서는 로그인할 수 없어요"**(자동화/안전하지 않은 환경 의심)로 차단되어, 비밀번호·QR 로그인 모두 실패했습니다. 그래서 서치어드바이저 작업(사이트 등록·소유확인·사이트맵 제출)은 사용자가 폰에서 수행했고, 토큰 반영·빌드·배포·검증은 이 작업에서 처리했습니다. 다음에 같은 일이 있으면 처음부터 사용자 폰에서 등록을 받는 편이 빠릅니다.
