# GA4 이벤트 관리

이 문서는 KnitPeek 운영 웹의 GA4 이벤트 계약과 검증 기준이다. 이벤트 코드나 매개변수 변경 시 이 문서와 검증 결과를 함께 갱신한다. 이벤트 설계는 `03_AI_Skills/marketingskills-main/skills/analytics`의 분석 질문 역산, 이벤트 명명·중복 방지·개인정보 최소화 기준을 따른다.

## 속성 및 수집 범위

- 속성: KnitPeek (`562866443`), 웹 스트림: KnitPeek (`16283716090`)
- 운영 URL: `https://knitpeek.pages.dev`, 측정 ID: `G-38SHZWCP19`
- 시간대·통화: Asia/Seoul · KRW. 이벤트 및 사용자 데이터 보관: 14개월.
- Cloudflare Web Analytics는 그대로 유지한다. GA4 태그는 운영 호스트에서만 활성화한다. `VITE_GA_MEASUREMENT_ID`가 배포 빌드에 있을 때만 삽입하며 개발·미리보기 빌드에는 넣지 않는다.
- GA 태그는 분석 허용 후에만 로드한다. 거부·철회 시 전송을 중지하고 GA 쿠키를 삭제한다. 동의 선택은 브라우저 로컬 저장소에 180일간 저장한다. 광고 저장·광고 개인화·Google Signals는 비활성화한다.
- HashRouter의 고정 화면 경로를 수동 전송한다. URL의 문서·프로젝트 ID와 비허용 쿼리는 제외한다. Google 태그의 자동 page_view와 향상된 자동 측정은 끈다.
- 홈페이지는 실제 주소(`/guide/`, `/en/faq/` 등)를, 앱은 고정 경로(`/app/viewer`, `/app/gaugebook` 등)를 보낸다. 예전에 쓰던 `/legal/이름` 경로는 더 이상 보내지 않는다.
- GA4 관리자 설정 확인: Asia/Seoul·KRW, 이벤트·사용자 데이터 보관 14개월, Google Signals 및 향상된 측정 비활성. 이벤트 범위 맞춤 측정기준 22개를 KnitPeek 속성에 등록했다.

기능 순위는 사용자 수를 우선하고 이벤트 수를 보조 지표로 본다. GA4에는 분석에 동의한 방문자만 포함된다. 이탈은 마지막으로 관측한 단계와 다음 단계 전환율로 추정하며 브라우저 종료 순간까지 완전하게 수집한다고 보지 않는다.

## GTM 전송 구조

`public/analytics.js`가 허용 목록으로 거른 값을 `dataLayer`에 넣고, GTM 컨테이너가 GA4로 보낸다. 코드에서 `gtag('event')`를 직접 부르지 않는다. 함께 쓰면 같은 이벤트가 두 번 집계된다.

| 구성 | 이름 | 설정 |
|---|---|---|
| 태그 | `Google 태그 - KnitPeek` | `G-38SHZWCP19`. `page_view` 때마다 걸러 낸 주소로 설정을 갱신하며 자동 page_view·Google Signals·광고 개인화는 끔. 우선순위 100 |
| 태그 | `GA4 이벤트 - KnitPeek` | 이벤트 이름은 `{{Event}}`, 매개변수는 아래 변수를 그대로 전달 |
| 트리거 | `page_view`, `KnitPeek 이벤트` | 아래 계약에 있는 이름만 통과하는 맞춤 이벤트 |
| 변수 | `DLV - 매개변수` | 데이터 영역 변수, 매개변수마다 하나 |

- 두 태그 모두 `analytics_storage` 추가 동의를 요구한다. GTM 자체도 분석을 허용한 뒤에만 로드한다.
- GTM은 앞 이벤트의 값을 기억한다. 그래서 `track()`이 이벤트마다 쓰지 않는 매개변수를 비운다.
- 설정 원본은 `docs/gtm/knitpeek-container.json`이며 `node scripts/build-gtm-container.mjs 컨테이너ID`로 만든다. 이벤트나 매개변수를 바꾸면 파일을 다시 만들어 GTM에 가져오고 게시한다. 테스트가 코드·파일·이 문서의 차이를 잡는다.

### 자동 태그는 실행 조건으로 막는다

GA가 Google 태그를 컨테이너 `GTM-W2DZG8BB`(GA 관리 > 데이터 스트림 > 태그 설정 구성에서 열림)로 바꾸면서 `Google Analytics G-38SHZWCP19` 태그가 생겼다. 그대로 두면 모든 페이지에서 걸러지지 않은 실제 주소와 제목으로 `page_view`를 하나 더 보낸다. 2027-01-01에 이 태그의 트리거를 `실행 안 함 - 자동 page_view 차단`(아무도 보내지 않는 맞춤 이벤트 `knitpeek_never_sent`)으로 바꿔 게시했다(버전 4).

- 이 태그를 일시중지하거나 삭제하지 않는다. 구글이 GA 연결 설정까지 함께 빼서 수집이 모두 멈춘다.
- 트리거를 `Initialization - All Pages`로 되돌리면 `page_view`가 다시 두 번 집계된다.
- 2027-01-01 이전 방문 수치는 첫 화면이 두 번 집계된 값이다.

## 공통 데이터 규칙

- 이벤트 이름은 소문자 snake_case, 매개변수 값은 고정된 영문 식별자를 쓴다.
- 파일명, 문서·프로젝트·보고서 ID, 도안·보고서 내용, 검색어, 메모, 측정값, 오류 원문 및 연락처를 보내지 않는다.
- 참조 URL은 도메인만 보낸다. 초기 URL의 UTM 5종(source, medium, campaign, content, term)만 허용하며 이메일·URL·연속 숫자 등 PII 의심 값은 제외한다.
- 동의 전에 발생한 이벤트를 저장하거나 나중에 재전송하지 않는다. 타이머 초 갱신, 드래그 중간 좌표, 입력 글자별 이벤트는 보내지 않는다.
- `feature_name`: `progress_line`, `counter`, `timer`, `annotation`, `chart`, `report`, `gauge_calculator`, `split_view`, `focus_view`, `focus_line`만 허용한다. `action`은 `activate`, `start`, `pause`, `step`, `pen`, `highlight`, `erase`, `text`, `select_region`, `highlight_region`, `toggle`, `open`, `apply`, `export`, `create`, `add` 중 하나만 허용한다.

## 이벤트 계약

| 이벤트 | 목적 및 발생 조건 | 매개변수 | 중복·개인정보 기준 | GA4 확인 위치 |
|---|---|---|---|---|
| `page_view` | 홈페이지·법률 페이지·앱의 고정 화면 경로 진입 | `page_title`, `page_location`, `page_referrer`, `page_type`, 허용된 `utm_*` | 같은 고정 화면 경로·유형은 한 번. HashRouter의 ID는 제외. 자동 전송을 끈 뒤 수동 1회 | 실시간, 페이지 및 화면, 탐색 |
| `homepage_section_viewed` | 홈 섹션 50% 이상 노출이 활성 탭에서 1초 누적 | `section_id` | 섹션별 화면 방문당 한 번. 섹션 ID는 고정 목록 | 탐색 |
| `homepage_section_engaged` | 해당 섹션의 활성 노출 10초 누적 | `section_id` | 숨긴 탭 시간 제외, 섹션별 화면 방문당 한 번 | 탐색 |
| `homepage_scroll_reached` | 홈페이지에서 문서 스크롤 25·50·75·90% 도달 | `percent_scrolled` | 임계값별 화면 방문당 한 번. 법률 페이지·앱에서는 제외 | 탐색 |
| `cta_clicked` | 홈페이지의 시작하기·프로젝트 열기 클릭 | `cta_id`, `location` | 위치와 CTA는 고정 식별자. 버튼 문구는 수집하지 않음 | 탐색 |
| `language_changed` | 홈·앱 언어 선택 변경 | `language`, `previous_language` | 허용 locale 또는 `auto`만 전송 | 탐색 |
| `support_clicked` | 실 한 볼 선물하기 링크 선택 | `location` | 후원 위치만 전송. 외부 URL·링크 문구는 제외 | 이벤트, 탐색 |
| `import_started` | PDF·사진 파일 선택기 열기 | `file_type` | 선택기 동작당 한 번. 파일명 미수집 | 이벤트, 탐색 |
| `import_completed` | PDF·사진 자료가 로컬 저장되고 목록 갱신(Viewer `페이지 추가`도 같은 이벤트·`file_type`·오류 코드 사용) | `file_type` | 선택 작업당 완료 이벤트. 파일 수·이름 미수집 | 이벤트, 퍼널 탐색 |
| `import_failed` | 파일 가져오기 일부 또는 전체 실패 | `file_type`, 고정 `error_code` | 오류 코드는 코드에 정의된 목록으로 매핑. 오류 원문 미수집 | 이벤트, 퍼널 탐색 |
| `viewer_opened` | 문서 데이터와 뷰어가 준비됨 | `document_type` | 뷰어 문서 ID마다 한 번, ID 미전송 | 실시간, 이벤트, 퍼널 탐색 |
| `feature_used` | 카운터·타이머·진행선·필기·차트·보고서의 의도된 실행. 카운터 추가·복제(`counter`/`create`), 작업시간 직접 추가(`timer`/`add`), 두 영역 보기·집중 보기·집중선 켜기(`activate`) 포함 | `feature_name`, `action` | 고정 허용 목록만 사용. 초 단위·드래그·입력 변경은 제외 | 이벤트, 탐색 |
| `report_created` | 새 보고서 저장 성공 | 없음 | 저장 성공마다 한 번. 보고서 내용·ID 미전송 | 이벤트, 퍼널 탐색 |
| `gauge_calculation_applied` | 게이지 계산값을 기본·추가 게이지와 세탁 단계에 적용 | `gauge_target`, `wash_stage` | 대상·단계만 허용. 게이지 숫자·실측값 미전송 | 이벤트, 퍼널 탐색 |
| `report_export_completed` | 보고서 PDF 내보내기 성공 | `format: pdf` | 성공 후 한 번. 파일명·내용 미전송 | 핵심 이벤트, 실시간, 퍼널 탐색 |
| `share` | 보고서 문구 클립보드 복사 또는 PDF 네이티브 공유 완료 | `method`, `content_type` | 완료한 경로만 기록. 공유 내용·파일명 미전송 | 이벤트, 퍼널 탐색 |
| `gaugebook_saved` | 게이지북 스와치 기록 또는 프로젝트 실 계산 저장 성공 | `record_type`, `entry_mode` | 저장 성공마다 한 번. 실 이름·게이지·가격·무게 미전송 | 이벤트, 퍼널 탐색 |
| `project_status_changed` | 프로젝트 상태를 작업 중·보류·완료로 바꾸어 저장 | `project_status` | 값이 바뀐 경우만. 제목·ID 미전송 | 이벤트, 탐색 |
| `tutorial_begin` | 뷰어 사용법 시작 | 없음 | 시작할 때마다 한 번 | 이벤트, 퍼널 탐색 |
| `tutorial_complete` | 뷰어 사용법 마지막 단계에서 완료 | 없음 | 완료마다 한 번 | 이벤트, 퍼널 탐색 |
| `tutorial_skipped` | 첫 안내의 나중에 또는 사용법 중 건너뛰기 | `tutorial_step` | 0은 첫 안내, 1부터 단계 번호. 다른 창 때문에 자동으로 닫힌 경우는 제외 | 이벤트, 탐색 |
| `app_installed` | 브라우저가 앱 설치 완료를 알림 | 없음 | 설치마다 한 번. iPhone·iPad Safari는 알림이 없어 집계되지 않음 | 이벤트 |

## 맞춤 측정기준 및 보고서

탐색에 필요한 이벤트 범위 맞춤 측정기준: `page_type`, `section_id`, `percent_scrolled`, `cta_id`, `location`, `language`, `previous_language`, `file_type`, `error_code`, `document_type`, `feature_name`, `action`, `gauge_target`, `wash_stage`, `format`, `method`, `content_type`, `record_type`, `entry_mode`, `project_status`, `tutorial_step`. 게이지북 프롬프트 기능을 없애 `prompt_type`은 더 이상 보내지 않는다(GA 등록은 남아 있음). UTM 및 GA 기본 페이지 매개변수는 기본 획득·페이지 보고서에서 확인한다.

아래는 반복 분석을 위한 탐색 보고서 구성안이다.

1. 유입경로·캠페인별 방문 → `viewer_opened`
2. 홈페이지 섹션 도달·활성 체류·CTA 위치
3. `feature_name`별 활성 사용자 및 반복 사용 횟수
4. 시작하기 → 가져오기 완료 → 뷰어 열기 → 기능 사용
5. 보고서 생성 → 게이지 적용 → PDF 내보내기·공유

GA4 탐색에는 `KnitPeek 이벤트 활동` 자유 형식 보고서를 저장했다. 오늘 날짜 기준으로 `event_name`을 행, 활성 사용자를 값으로 설정했다. 확인 시점에는 탐색 표가 비어 있었고, `feature_name` 맞춤 측정기준도 탐색 선택기에 나타나지 않았다. GA 표준 보고서가 이벤트와 맞춤 측정기준 처리를 마친 뒤 데이터를 다시 확인한다. 나머지 네 개 보고서는 이벤트 처리가 끝난 후 구성한다.

주요 이벤트는 `viewer_opened`와 `report_export_completed`이며 GA 관리 > 이벤트에서 지정했다.

## 검증표

| 확인 | 예상 | 실제 결과 |
|---|---|---|
| GA 속성·스트림 | KnitPeek, 운영 URL, ID 일치 | KnitPeek 속성 `562866443`·웹 스트림 `16283716090`·`G-38SHZWCP19` 확인 |
| 시간대·통화·보관 | Asia/Seoul·KRW·14개월 | KnitPeek 속성 세부정보와 데이터 보관 UI에서 확인·저장 |
| Google Signals·자동 측정 | 비활성 | KnitPeek 속성 Google Signals 꺼짐, 웹 스트림 향상된 측정 꺼짐 확인 |
| 맞춤 측정기준 | 이벤트 범위 22개 | 2027-01-01 `record_type`, `entry_mode`, `prompt_type`, `project_status`, `tutorial_step`을 추가해 22개 확인 |
| GTM 컨테이너 | `GTM-TBSN6JTM` 게시 | 태그 2개·트리거 2개·변수 30개를 게시하고 `gtm.js` 응답 확인. 게시본에는 더 이상 보내지 않는 `prompt_copied`·`prompt_type`이 남아 있으나 수집에 영향 없음 |
| 로컬 빌드 + 실제 GTM (자동 태그를 끈 조건) | 화면마다 `page_view` 1회, 걸러진 주소만 전송 | 운영 주소를 로컬 빌드로 연결하고 GA 요청을 가로채 확인. 홈·안내·영어 FAQ·프로젝트·상세·뷰어·게이지북 모두 1회. 비허용 쿼리와 문서 ID 미전송, utm만 유지 |
| 추가 이벤트 | 성공 동작만 전송 | 같은 방법으로 `gaugebook_saved`(스와치), `project_status_changed`, `tutorial_begin`, `tutorial_skipped`, 두 영역 보기·집중 보기 확인. `tutorial_complete`, `app_installed`, 카운터 추가, 작업시간 추가, 집중선, 실 계산 저장은 코드 계측만 확인 |
| 거부·철회 (GTM 방식) | 요청 0건, 쿠키 삭제 | 거부 시 Google 요청 0건, 철회 뒤 요청 0건·`_ga` 쿠키 0개 확인 |
| 운영 도착 (GTM 방식) | 실시간 보고서에 표시 | 2027-01-01 배포(`1e68029`)와 자동 태그 차단 뒤 확인. 홈·프로젝트·게이지북 방문이 실시간 보고서에 `page_view` 3회로 표시되고, 비허용 쿼리는 전송되지 않음. 동의 전 Google 요청 0건 |
| 미선택·거부·철회 | Google 태그/수집 요청 0건 | 운영 홈페이지에서 동의 키가 없는 상태로 Google 요청 0건 확인. 거부 시 `_ga` 쿠키가 없고 수집이 중단됨. QA 종료 후 해당 키만 제거해 미선택 상태로 복원 |
| 허용·라우트 (이전 gtag 방식) | 태그 로드, 고정 화면당 page_view 1회 | 2027-01-01 재확인에서 첫 화면 `page_view` 중복 발견(위 자동 태그 항목). 당시 운영 홈페이지와 앱에서 측정 ID·태그 로드 확인. GA4 실시간 보고서에 `page_view` 확인. 앱 화면 `page_type=projects` 포함 |
| 뷰어 진입 | 문서 ID 없이 `viewer_opened` 전송 | 저장된 PDF를 열어 GA4 실시간 보고서에서 `viewer_opened` 확인. 매개변수는 문서 유형만 포함 |
| 기능 사용 | 성공한 기능 실행만 고정 매개변수로 전송 | 진행선 버튼을 조작해 `feature_used` (`progress_line`, `toggle`)를 GA4 실시간 보고서에서 확인 |
| 섹션·스크롤 | 규정한 기준별 한 번, 숨긴 탭 시간 제외 | 소스 조건은 확인. 운영 브라우저에서 이벤트 도착과 중복 여부는 미검증 |
| 가져오기·보고서·게이지·PDF·공유 | 성공 동작만 이벤트 전송 | 코드 계측은 포함. 각 이벤트의 GA4 실시간 도착은 미검증 |
| 개인정보 | 문서 콘텐츠·식별자·검색어·오류 원문 없음 | 관측한 GA 요청에서 고정 경로와 허용 매개변수만 확인. 문서 식별자·파일명·내용은 전송되지 않음 |
| 7개 언어·모바일·오프라인·차단 | 설정 UI locale, 핵심 앱 기능 유지 | 7개 locale 문구와 배포 빌드 반영 확인. 언어별 브라우저·모바일·오프라인·광고 차단 QA는 미검증 |
| 탐색 보고서 | 저장 및 이벤트 집계 | `KnitPeek 이벤트 활동` 보고서 저장 확인. 이벤트 처리 지연으로 표가 비어 있으며, 맞춤 측정기준과 나머지 퍼널은 GA 처리 완료 후 구성·검증 필요 |
