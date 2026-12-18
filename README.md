# 니트피크 웹

React·TypeScript·Vite·PDF.js 기반 뜨개 작업 도구. 한국어는 니트피크, 그 외 언어는 KnitPeek다. 홈페이지와 뷰어 앱으로 구성되며, PDF·사진·독립 차트와 작업 기록을 브라우저 로컬에 저장한다.

## 폴더
- `src/`: 뷰어 앱(React). `homepage/`: 홈페이지 원본과 법률 문서(`homepage/legal/`).
- `assets/`: 모든 이미지·아이콘·서체. `brand/`(로고·파비콘), `pwa/`(설치 아이콘), `homepage/`(홈페이지 사진), `viewer/`(뷰어 아이콘·배너), `fonts/`(Pretendard).
- `public/`: 그대로 서비스하는 파일(분석 스크립트, 검색엔진 확인, robots). 배포용 `sitemap.xml`은 `scripts/build-homepage.mjs`가 생성한다.
- `scripts/`: 홈페이지·배포 산출물 생성과 디자인시스템 검사.

## 실행·검사
Node.js 24 기준. 저장소 루트에서 실행한다.

```powershell
npm ci
npm run dev
npm run typecheck
npm run lint
npm test
npm run check:design-system
npm run build
npm run build:site
```

- 개발 서버: 앱 `/`, 홈페이지 원본 `/homepage/`.
- `npm run build`: GitHub Pages용 앱을 `dist/`에 생성한다.
- `npm run build:site`: Cloudflare Pages용 `site/`(홈페이지 `site/index.html`, 앱 `site/app/`)를 생성하고 `npm run preview:site`로 확인한다. `npm run build:deploy`는 검사 후 같은 산출물을 만든다. 자세한 설정은 [배포](docs/DEPLOYMENT.md).
- 저장은 기기·브라우저·출처별로 분리된다. 임시 메모리 모드에서는 브라우저 종료 시 작업이 사라질 수 있다. 중요한 원본과 출력물은 별도 보관한다.

## 문서
- [작업 기준](AGENTS.md) · [화면·기능](DESIGN.md) · [소스·저장 계약](Architecture.md) · [디자인시스템](design_system.md)
- [진행선·행 인식](docs/PROGRESS_LINE_DIRECT_DRAG_PHASE_PLAN.md) · [편집·그룹](docs/FEATURE_IMPROVEMENT_PHASE_PLAN.md)
- [보고서·시간](docs/KNITTING_REPORT_PHASE_PLAN.md) · [독립 차트](docs/CHART_CREATION_PHASE_PLAN.md)
- [검증 목록](docs/VERIFICATION_CHECKLIST.md) · [홈페이지](docs/HOMEPAGE.md) · [GA4 이벤트](docs/GA4_EVENT_MANAGEMENT.md)

## 공개 웹
[니트피크 (KnitPeek)](https://knitpeek.pages.dev/) · [GitHub Pages](https://blg-mike.github.io/doanbogo-web/) · [저장소](https://github.com/blg-mike/doanbogo-web).
main push는 검사·일반 빌드 후 GitHub Pages를 자동 배포한다. 실제 서비스 상태는 별도 확인한다.
