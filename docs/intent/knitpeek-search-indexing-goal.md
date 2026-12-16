# 니트피크(KnitPeek) 구글 · 네이버 검색 등록 Goal (Statement of Intent)

- **확정일:** 2026-11-24
- **상태:** 2026-12-16 점검 — 1차 수정은 라이브 반영됨. Google `site:` 0건, 네이버는 블로그 글의 링크만 노출. 원인: 크롤러(영어 브라우저) 렌더링 시 홈페이지가 영어로 바뀌어 "니트피크"가 사라짐 → 언어별 고정 URL·hreflang 적용(미배포)

## 1. 목표 (Outcome / Why)
Google 검색 및 네이버 검색에서 **니트피크** 또는 **`site:knitpeek.pages.dev`** 를 검색했을 때 공식 웹페이지(`https://knitpeek.pages.dev/`)가 정상적으로 색인·노출되도록 만든다.

## 2. 대상 (Who)
뜨개 도안 PDF·사진 뷰어 및 단수 카운터를 찾는 한국어·글로벌 웹 검색 사용자 및 서비스 운영자(본인).

## 3. 완료 기준 (Success Criteria)
1. **라이브 페이지(`https://knitpeek.pages.dev/`) 배포 반영 확인**
   - HTML 크기 경량화(`site/index.html` ~177 KiB, `base64` 0건) 및 `<title>` 헤드 최상단(`4 KiB` 이내) 배치 반영
   - `<meta name="description">` 80자 이내(`59자`) 반영
   - `<meta name="google-site-verification">` 및 `<meta name="naver-site-verification">` 동시 존재
   - `/app/*` 응답에 `X-Robots-Tag: noindex, nofollow` 적용 및 `robots.txt` · `sitemap.xml` HTTP `200 OK`
2. **검색 콘솔 색인 반영**
   - **Google Search Console (`https://knitpeek.pages.dev/`)**: `sitemap.xml` 정상 인식(발견된 페이지 ≥ 1) 및 `페이지 색인 생성`에서 색인 생성됨 ≥ 1 (`크롤링됨 - 현재 색인이 생성되지 않음` 해소)
   - **네이버 서치어드바이저 (`https://knitpeek.pages.dev`)**: `색인 상태 확인`에서 **`색인 완료: 예`** 전환 및 URL 검사 80자 경고 해소
3. **실검색 노출 검증**
   - Google에서 `site:knitpeek.pages.dev` 또는 `"니트피크"` 검색 시 `https://knitpeek.pages.dev/` 노출 확인
   - 네이버에서 `"니트피크"` 또는 `knitpeek.pages.dev` 검색 시 사이트·웹페이지 노출 확인

## 4. 현재 점검 현황 및 로컬 반영 사항 (2026-11-24)
- **소유권 인증 상태**: Google Search Console(`26.11.04`) 및 네이버 서치어드바이저(`26.11.07`) **모두 소유권 인증 완료** 상태.
- **콘솔 재등록 실행**:
  - 네이버: `sitemap.xml` 재등록(`26.11.24 11:58:39`) 및 `/` 웹 페이지 수집 요청(`26.11.24 11:59:00`) 접수 완료.
  - 구글: `sitemap.xml` 재제출 완료(초기 처리 지연으로 `가져올 수 없음` 유지), 실제 URL 테스트 `등록 가능` 통과, `색인 생성 요청`은 일일 할당량 초과로 다음 날 재시도 필요.
- **로컬 코드 수정 완료 (`npm run build:deploy` 통과, `59` 파일 `398` 테스트 통과)**:
  - `homepage/index.html`: `<title>` 상단 이동(`171B`), `naver-site-verification` 메타태그 추가, `description` 82자 → 59자 축소
  - `homepage/homepage.js`: 한국어 동적 `description` 59자 일치
  - `scripts/build-homepage.mjs`: 배포용 `site/` 빌드 시 폰트·CSS·JS·이미지를 `/homepage-assets/*` 외부 정적 파일로 분리(`4.66 MB` → `177.2 KiB`)
  - `scripts/finalize-site.mjs`: `/app/*` `X-Robots-Tag: noindex, nofollow` 추가 및 `<title>` 위치·네이버 메타·자산 검증 추가
  - `public/sitemap.xml`: `<lastmod>` `2026-11-24` 갱신

## 5. 제약 조건 (Constraints)
- `doanbogo-web` 로컬의 기존 미커밋 작업(`src/ChartEditor.tsx` 등 WIP) 및 `origin/main`과의 동기화 상태를 임의로 덮어쓰지 않고 보존한다.
- 커밋·`main` 푸시·Cloudflare Pages 실배포는 사용자가 직접 수행한다.
- Google Search Console / Naver Search Advisor 콘솔 조작 시 로그인·2차 인증·CAPTCHA를 우회하지 않는다.

## 6. 하지 않을 것 (Out of Scope)
- 사용자 승인 없는 `git push origin main` 또는 로컬 WIP 일괄 커밋
- GitHub Pages(`blg-mike.github.io/doanbogo-web/`) 별도 검색 등록 확장 (대표 검색 도메인은 `https://knitpeek.pages.dev/`로 단일화)
- 해시 라우팅(`#page/...`) 전체를 다중 정적 HTML 페이지로 전면 재구성하는 2단계 개편 (1단계 경량화·메타·색인 통과 후 필요 시 별도 검토)

## 7. 다음 체크리스트
1. [ ] 사용자가 `doanbogo-web` SEO 수정분(5개 파일)을 `main`에 반영해 `https://knitpeek.pages.dev/` 실배포 완료
2. [ ] `agentOffice` 점검 스크립트(`scripts/check-knitpeek-seo.mjs`)로 라이브 `177 KiB` · 메타 · `noindex` 반영 확인
3. [ ] 구글 일일 할당량 초기화 후 GSC `URL 검사 → 색인 생성 요청` 재실행 및 `sitemap.xml` 상태 확인
4. [ ] 네이버 서치어드바이저 `웹 페이지 수집` 재요청 후 색인 완료 확인
5. [ ] 구글·네이버 실제 검색에서 `니트피크` / `knitpeek.pages.dev` 노출 최종 확인
