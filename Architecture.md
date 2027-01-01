# 니트피크 기술 요약

기준일: 2026-10-17. 소스 경로는 별도 표시가 없으면 `src` 기준이다.

## 실행·소스 지도
React·TypeScript·Vite·PDF.js·IndexedDB 기반이다. `App.tsx`는 시작·미등록 경로를 프로젝트로 연결한다. 일반 빌드는 `dist/`(GitHub Pages 앱), `npm run build:site`·`build:deploy`는 홈페이지 `site/index.html`과 앱 `site/app/`을 생성한다.

| 담당 | 소스 |
|---|---|
| 프로젝트·언어·보고서 목록 | `Workspace.tsx`, `AppNavigation.tsx`, `WorkspaceLanguageSelect.tsx`, `ReportsPage.tsx`, `reportCollection.ts` |
| Viewer 상태·그룹·저장 | `Viewer.tsx`, `pageManagement.ts`, `pageWorkPersistence.ts` |
| 페이지 렌더·좌표·입력 | `PdfPage.tsx`, `viewerInteraction.ts` |
| 진행선·행별 좌표 | `ProgressLineOverlay.tsx`, `progressLines.ts`, `focusGeometry.ts` |
| 차트 행 분석·보정 | `chartRowDetection.ts`, `chartRows.worker.ts`, `chartRowsWorker.ts`, `ChartRowRecognitionDialog.tsx` |
| 필기 한도·텍스트 | `annotationLimits.ts`, `textNote.ts` |
| 카운터·타이머 시작 연동 | `CounterPanel.tsx`, `smartCounter.ts`, `counterAlertText.ts`, `timerCounterLink.ts` |
| 단별 안내(글 → 파트·단) | `patternTextExtract.ts`, `patternParser.ts`, `patternGuide.ts`, `PatternGuideSheet.tsx`, `PatternGuideBar.tsx`, `PatternGuide.css`, `locales/patternGuide.ts`. 화면 노출은 `features.ts`의 `patternGuideEnabled`가 정하며, Cloudflare 빌드(`--mode site`)는 `.env.site`의 `VITE_PATTERN_GUIDE=off`로 헤더 버튼·카운터 탭 진입·막대·시트를 숨긴다. 저장된 안내 데이터는 그대로 보존한다. |
| 작업시간·기록 패널 | `DocumentWorkTimer.tsx`, `WorkTimeRecordPanel.tsx`, `ReportWorkTime.tsx`, `workTime.ts` |
| 보고서·출력 | `KnittingReport.tsx`, `GaugeCalculatorDialog.tsx`, `reportGaugeCalculator.ts`, `gaugeResults.ts`, `StandaloneReportRoute.tsx`, `reportFormatting.ts`, `reportMeasurementSelection.ts`, `reportDates.ts`, `knittingReportPdf.ts`, `instagramGaugeResultImage.ts`, `instagramCaption.ts`, `InstagramCaptionDialog.tsx`, `InstagramReportDialog.tsx` |
| PDF·사진·URL·QR 인식 | `photoImages.ts`, `photoDocument.ts`, `ViewerPageAdd.tsx`, `pdfPageRenderQueue.ts`, `pdfRenderResources.ts`, `pdfRecognition.ts`, `pdfRecognitionVersion.ts`, `qr.ts`, `qrDecode.ts`·Worker, `qrTileGrid.ts` |
| 타입·영속화·호환성 | `types.ts`, `storage.ts`, `backup.ts`, `viewerCounterState.ts` |
| UI·다국어 | `designTokens.ts`, `index.css`, `App.css`, `AppDesignSystem.css`, `locales/`(카운터 용어는 `locales/counter.ts`가 우선) |
| 숫자 표시 모션 | `AnimatedNumber.tsx`, `AnimatedNumber.css` |
| 상태·목록 피드백·레이아웃 검사 | `useListLayoutMotion.ts`, `useMenuExit.ts`, `scripts/stageshow-layout/` |

## UI 피드백 계약
- 저장·검증 상태는 기존 처리 결과 가까이에 표시한다. 보고서 자동 저장은 고정 폭 live status 슬롯, 프로젝트 상세 저장은 버튼 상태, 사진 가져오기는 진행·실패 항목을 사용한다. 데이터 저장·오류 복구 경로는 변경하지 않는다.
- `useListLayoutMotion`은 안정 ID가 있는 실제 목록의 구성·순서가 변할 때만 140ms `transform`·`opacity` 피드백을 제공한다. 초기 로딩·검색·필터·보기·언어 전환과 드래그 중 항목은 제외한다. 한 열 목록은 정렬·추가·삭제 후 기존 항목을 이동시키고, 표지 그리드는 새 항목만 나타내며 기존 카드 재배치는 즉시 반영한다. ResizeObserver는 구조 크기 변경 때 위치 기준만 갱신하고 값·시간 변경에는 레이아웃 측정을 하지 않는다.
- `useMenuExit`은 닫기 이벤트·바깥 클릭·Escape·포커스를 즉시 처리한다. 메뉴의 시각적 퇴장 동안 해당 DOM은 `inert`·`aria-hidden`·pointer-events 비활성 상태이며, reduced-motion에서는 즉시 제거한다.
- `AnimatedNumber`는 프로젝트·보고서 개수, 카운터·타이머·페이지·배율, 차트 크기·배율, 작업시간 요약·통계, 공유 글자수·사진 선택 수의 바뀐 숫자 자리만 굴리고, 카운터 푸터의 단 문구는 `AnimatedCounterMessage`로 전환한다. 팝오버·토스트·공유 메뉴 등장, 접힘 영역 공개, 세그먼트 탭 이동, 막대그래프·진행 막대 채움, 저장 체크 상태는 140~240ms `cubic-bezier(0.22, 1, 0.36, 1)` 전환을 사용한다. 상태·저장·실행 취소는 즉시 반영하고 타이머 초 단위는 화면 낭독기 live 알림에서 제외한다. 무대·필기·드래그 입력에는 숫자나 위치 모션을 추가하지 않으며 reduced-motion은 모든 숫자와 전환을 즉시 표시한다.
- `scripts/stageshow-layout/`은 라이선스·출처를 기록한 개발 전용 레이아웃 스냅샷 도구다. 앱 런타임에는 포함되지 않는다. 검출 요소가 없거나 브라우저 검사가 실패하면 결과는 `inconclusive`이며, 스냅샷은 별도 시각 검토를 대체하지 않는다.

## 저장 계약
- IndexedDB `doanbogo-web` v12: documents·pages·viewers·pageWorks·charts·knittingReportEntries·photoPages·pageRecognition·homeProjects·homeReports·preferences. v12 업그레이드는 Viewer의 과거 타임랩 필드와 이력 참조만 제거한다.
- 문서는 원본·표지·총/오늘/일별 작업시간·세션·날짜별 메모를 보관한다. 문서와 프로젝트 요약의 시간 합계는 같은 트랜잭션에서 갱신한다.
- 페이지 작업은 진행선 위치·마커·필기·구간 강조·컬러워크를 원본 페이지 기준 정규화 좌표로 저장한다. 진행선·펜·형광펜 두께는 PDF 페이지 좌표를 사용해 페이지 크기가 바뀌어도 상대 비율을 유지한다. 사진·이미지로 덧붙인 페이지는 크기가 픽셀이므로 저장값은 그대로 두고 그릴 때와 구간 선택 계산에서만 짧은 변 595(A4) 기준 `imagePageStrokeScale`을 곱한다. 선택한 진행선의 위·아래 이동은 표시 두께를 페이지 좌표로 환산해 기존 실행 취소·저장 경로를 사용하며, 회전된 차트 자동 따라가기는 실제 표시 오프셋을 기준으로 이동한다. Viewer가 페이지 작업을 처음 불러올 때 주 진행선이 없으면 기본선을 만들어 같은 경로로 저장한다.
- 구간 선택은 페이지 정규화 좌표에서 펜·형광펜 선분과 실제 두께, 텍스트 상자의 일부 교차를 계산한다. 선택 프레임은 세션 UI 상태이고, 묶음 이동은 하나의 페이지 작업으로 저장·실행 취소한다. 취소·도구/페이지 변경에서는 선택 상태만 폐기하며 저장 형식은 바꾸지 않는다.
- 집중선 밝은 띠 두께는 1~15% 범위에서 현재 값 기준 0.75%p씩 조절한다. 슬라이더 전체 이동 범위는 유지하고, 이전 저장값은 보존하되 표시·조절 시 15%로 제한한다. 저장 비율은 `ProgressGuide.focus.bandHeightRatio`에 유지한다.
- `ProgressGuide.chartRegion`은 행별 양끝 좌표·진행 순서·분석 회전·따라가기 상태를 선택 필드로 저장한다. 화면 표시와 카운터 저장이 공통 행 좌표 계산을 사용한다.
- `ViewerSnapshot`은 영역별 페이지·배율·중심·회전, 카운터·이력, 라벨·레일 순서를 보관한다.
- `ViewerSnapshot.patternGuide`(선택)는 PDF 글에서 나눈 파트·단 지시와 연결 카운터 ID·현재 파트·파트별 마지막 단을 저장한다. 단 번호는 연결 카운터 숫자를 그대로 쓰고 파트 전환 때 그 파트의 마지막 단으로 카운터를 옮긴다. 파트 전환·단 이동은 기존 카운터 저장·실행 취소 경로를 쓰며 `CounterHistoryEntry.patternPart`가 이전 파트 상태를 복원한다. 손상된 지시는 `normalizeViewerCounterState`에서 경고 후 제거하고 카운터가 바뀌면 메인 카운터로 다시 연결한다. 글 추출·분석은 기기 안에서만 하며 원문 PDF는 바꾸지 않고 GA4 이벤트를 보내지 않는다.
- `CounterSnapshot.knittingMode`는 선택 필드이며 누락값은 평면으로 정규화한다. 반복 카운터는 시작·종료 단, 목표 반복, 완료 단수와 별도 일반 카운터 연결 ID를 저장하며 진행 표시는 완료 단수에서 계산하며 회차 표시는 1부터 시작하고 목표 회차를 넘지 않는다. 연동한 반복은 일반 카운터가 시작 단에 닿을 때부터 세며, 범위를 벗어난 단 수를 선택 필드 `repeatRowOffset`에 두어 되돌아올 때 같은 위치로 복원한다. 연동한 반복은 일반 카운터의 증감을 따르며 자체 `+/−` 조작은 연동하지 않은 반복에만 있다. 일반 카운터의 최솟값은 1이며 진행 표시는 모두 `counterProgressState`에서 만든다. 메인 단 이동(진행·직접 입력·되돌리기)은 `moveLinkedCounters` 하나로 연결 카운터를 옮기고, 줄임·늘림 설정 변경과 새 연결은 `applyTaskSettings`·`applyRepeatSettings`·`alignCounterToRow`가 지금 단에 맞춘다. 편집 화면(`CounterEditor`)은 고친 칸만 들고 최신 저장값 위에 얹어 저장한다. 화면에서 뺀 `pinned`·`repeatCount`·`repeatStartNumber`·`patternPreviewEnabled`는 저장값을 보존한다. 연결된 일반 카운터의 단 진행·직접 보정은 반복 진행에도 반영한다. IndexedDB는 v12이며 백업은 v18을 내보내고 v1~v18을 가져온다. 구버전 백업에서 타임랩 필드는 가져오기 전에 제거한다.
- 자유 카운터는 단 단위만 사용한다. 기존 코·회 단위는 불러오기와 백업 복원에서 숫자·실행 취소 이력을 보존하며 단으로 정규화한다. 기존 단위 값은 구백업 검증용 타입에 유지한다. 저장·백업의 공통 카운터 호환성 변환은 `normalizeViewerCounterState`가 담당한다. 원래 단 단위의 메인 대상을 먼저 고른 뒤 현재 카운터와 실행 취소 이력을 정규화하며, 입력 검증·이력 한도와 DB 업그레이드는 각 경계에 유지한다.
- UI의 색·글자·간격·모서리는 `designTokens.ts`와 `index.css`의 시맨틱 토큰을 따른다. 홈·보고서·차트·Viewer는 같은 기준을 사용하고 목록은 가로 구분선으로 나눈다. 문서·사진·저장된 작업 객체 색은 변경하지 않는다. 현재 공통 디자인 규칙은 `AppDesignSystem.css`에 두고 `App.css` 다음, `Home.css` 전에 불러와 우선순위를 유지한다. 카운터 관리 팝업은 데스크톱에서 CSS scale `.75`를 사용하고 coarse-pointer에서는 배율을 해제해 실제 너비 기준 글자 크기로 전환한다. 푸터의 카운터·타이머는 일반 레이아웃과 44px 조작 영역을 사용한다. 카운터 관리창 내부 선택 목록은 라디오·체크와 1px 구분선으로 표현한다. 보고서 편집의 평면 UI 규칙은 `KnittingReport.tsx`에서 불러오는 `ReportDesignSystem.css`가 담당한다.
- 카운터 관리는 `CounterSnapshot`, 작업 타이머는 작업시간 상태를 표시한다. Viewer 푸터에는 메인 뒤에 모든 보조 카운터를 `counters` 배열 순서로 두고 관리 버튼·타이머를 배치한다. 새 카운터와 복제본은 배열 끝에 추가하고, 직접 재정렬한 순서는 관리창·푸터·재진입·백업 복원에서 유지한다. 저장 성공 후 새 항목만 보이도록 가로 목록을 최소한으로 이동한다. 축소·확대·화면 맞춤·회전·북마크는 썸네일 그룹 추가 행에서 썸네일 접기 버튼 왼쪽에 둔다. 이전 버튼·현재 페이지 표시·다음 버튼은 작업 기록을 여는 타이머 시간 오른쪽에 둔다. 종류별 진행값은 기존 카운터 상태에서 계산한다. 이름 버튼은 설정 편집으로, `− / +`는 기존 증감·완료 이력으로 연결한다. 상세 팝업은 연결 버튼 기준으로 Viewer 내부 스크롤과 크기 변경 때 재배치하며 버튼이 레일·화면에서 완전히 벗어나면 닫는다. 타이머 시간은 작업 기록 패널을 열고 재생·일시정지는 기존 저장·오류 복구 경로를 사용한다. 관리 팝오버의 상단과 하단은 고정되고 본문만 스크롤한다.
- 카운터 팝오버는 카운터·설정 탭을 제공한다. 카운터 탭에서 보조 카운터의 설정 수정·복제·단일/다중 삭제·재정렬을 제공하며 순서는 `counters` 배열에 저장한다. 직접 줄임·늘림은 완료 작업 기록을 갱신해 메인 단 진행에서 중복되지 않게 한다. 완료 기록이 현재 메인 단을 가리키면 해당 작업 알림을 유지하고, 메인 단 이동 후에는 해제한다. 반복 변경과 모든 보조 직접 조작은 counter-only 이력으로 저장해 진행선·다른 카운터·페이지 작업을 건드리지 않는다. `counterAlertState`는 알림 문구와 보조 카운터 ID를 제공하고, 소리·진동은 관리창과 관계없이 Viewer의 `useCounterAlertFeedback`이 낸다. 카운터가 바뀐 설정 저장은 실행 취소 이력에 남기고, 소리처럼 카운터가 그대로인 설정은 이력을 건드리지 않는다. 설정 탭에는 알림·타이머 연동만 둔다.
- 팝오버는 마우스 헤더 드래그, 600px 미만 터치의 기존 롱프레스, 또는 터치 태블릿(주 포인터 coarse·화면 폭 600px 이상)의 상단 핸들 즉시 드래그로 이동한다. 드래그는 Pointer Events·pointer capture와 화면 좌표를 사용하고 안전 영역 안에서 제한한다. 태블릿 위치는 버전 키 `knitpeek:viewer-tool-positions:v1`에 사용 가능 이동 범위 비율로 도구별 저장한다. DB·백업에는 포함하지 않는다. 좌측 도구 상자(`miniBar`)는 모든 기기에서 `useViewerMiniBarDrag`로 옮기며, 같은 키에 위치를 저장하고 `placeViewerMiniBar()`가 펼친 상자와 설정 패널의 자리를 정한다.
- 터치 태블릿의 카운터 관리 팝업은 가용 영역에 맞춰 표시하고 기존 44px 핸들로 크기를 조절한다. 포인터 캡처·프레임 단위 반영을 쓰고 취소·뷰포트 변경은 시작 크기로 복구한다. 크기 선호는 버전 키 `knitpeek:viewer-tool-sizes:v1`에 브라우저 로컬 UI 설정으로 저장한다. Viewer 영역, visualViewport와 safe area 안에서 표시 위치·크기를 보정한다. 작업 타이머는 푸터에 표시하며 이전 위치·크기 저장값은 변경하지 않고 새 배치에 적용하지 않는다.
- 문서 페이지는 덧붙이기만 한다. 사진 폴더는 모든 페이지가, PDF 문서는 `DocumentRecord.pdfPageCount` 뒤 페이지가 `photoPages`에 있다(`pdfPageCount`가 없으면 전부 PDF). `appendPhotoPages`가 두 종류 모두에 페이지·용량·홈 프로젝트 쪽수를 한 트랜잭션으로 갱신하고, 복제는 덧붙인 페이지까지 복사한다. Viewer·인식은 `openDocumentPages`로 PDF와 사진 페이지를 하나의 pdf.js 문서처럼 연다. 덧붙인 PDF는 `print` 렌더로 사진 한도(긴 변 2560px·600만 화소) 안의 JPEG가 되므로 글자 추출(단별 안내)은 원래 PDF 페이지에만 적용된다. 추가가 끝나면 기존 일시정지·재개 경로로 저장 후 문서를 다시 연다.
- `thumbnailGroups`는 라벨 순서, `thumbnailRailOrder`는 최상위 페이지·그룹 위치다. 소속 변경과 순서를 함께 정리·저장한다. 푸터의 썸네일 접기·펴기 버튼은 그룹 추가 행 오른쪽에 두며, 접힌 동안에도 그룹 행을 남기고 썸네일 레일만 숨긴다.
- 선택·팝오버·드래그 상태와 집중보기는 세션 UI 상태이며, 터치 태블릿 카운터 팝업 위치·크기만 브라우저 로컬 UI 설정이다. 집중보기는 카운터·타이머 푸터를 유지하고 페이지·배율·중심을 보존한다. 우측 상단 집중보기 해제 버튼이나 Escape로 돌아오며 Viewer 재진입 때 기본 UI로 시작한다. 저장 오류·필기 한도 안내는 숨기지 않는다.
- 첫 Viewer 사용 안내는 로딩과 활성 페이지 작업 불러오기가 끝난 뒤 브라우저 preferences의 viewer.tutorial.v1을 확인해 한 번 표시한다. 완료·나중에·건너뛰기 상태만 저장하며 도움말 버튼으로 재실행할 수 있다. 안내는 실제 기능을 실행하지 않고 임시 미리보기만 표시한다. 끝나면 임시로 바꾼 메뉴·집중보기·썸네일·내부 스크롤을 복원하며 도안 작업 데이터는 변경하지 않는다.
- Viewer 가용 너비 760px 이하에서는 썸네일 그룹 행과 페이지 도구 행을 나누며, 600px 이하 페이지 도구는 축소·확대 메뉴와 더보기 메뉴로 간소화한다. 썸네일 접기 버튼은 두 번째 행 오른쪽 끝에 두고 페이지 도구는 그 왼쪽에 둔다. 카운터 목록과 관리·타이머는 하단 푸터에 남으며 별도의 푸터 도구 접기 버튼은 제공하지 않는다. 실제 높이를 Canvas 계산에 반영하고 타이머 구성·실행 상태는 유지한다. 카운터 목록은 독립 가로 스크롤한다. CSS 동적 뷰포트 갱신과 safe area를 사용하며 저장 형식은 바꾸지 않는다.
- dirty 페이지는 순차 저장하고 이동·종료·탭 전환 시 flush한다. 메인 카운터·연결 진행선은 `saveViewerAndPageWorks`로 함께 저장한다. 반복과 보조 직접 조작은 페이지 작업을 읽거나 변경하지 않고 카운터 스냅샷·이력만 저장한다.
- 페이지 읽기는 문서·페이지·요청 ID별로 추적한다. 실패를 빈 작업으로 대체하지 않고 준비 전 편집을 차단한다. 저장 실패 시 기존 데이터와 재시도 상태를 유지한다.
- IndexedDB 불가 시 임시 메모리 경로를 사용하며 브라우저 종료 시 작업이 사라질 수 있음을 알린다.
- 내부 백업은 `.doanbogo` v18을 내보내고 v1~v18 입력을 지원한다. v18부터 PDF 문서의 `pdfPageCount`와 덧붙인 사진 페이지를 담고, 사진 페이지가 `pdfPageCount+1`~`pageCount`를 빠짐없이 채우는지와 PDF·사진 용량 합을 검증한다. v17부터 `ViewerSnapshot.patternGuide`를 검증·보존하고 v16 이하 입력에서는 제거한다. 구버전 Viewer의 타임랩 필드는 가져오지 않는다. 작업시간 합계·세션·일별 기록은 보존한다. 인식 캐시는 재생성 가능한 데이터다.
- 보고서는 기본 게이지 측정값을 `gauge.before/after*` 선택 필드에, 추가 게이지와 실측을 `fields['gauge.samples']` JSON 문자열에 저장한다. 화면 결과는 10cm 환산 코·단 수, 코 줍기 비율, 코·단 비율과 세탁 전후 변화로 계산하고 측정값은 계산기에서 기존 단위로 편집한다. PDF와 게이지 결과 이미지는 같은 계산 결과를 사용하며 파생값은 저장하지 않는다. 보고서 보기에서는 Viewer 타이머 막대를 숨기고, 본문 누계 기록은 `ReportWorkTime`이 유지한다. DB·백업 형식은 변경하지 않는다. 도안 정보·수정사항·부자재는 추가 정보 컨테이너 없이 본문에서 편집하고, `ReportYarn.memo`는 각 사용 실의 메모다. 제거된 사이즈 편집과 전체 실 메모의 기존 값은 이동·삭제하지 않고 공유·PDF 호환을 위해 보존한다. 수정사항 공유에는 구간·저장 메모·서로 다른 기존 변경 값을 쓰고, 변경/메모가 비면 원래 값을 대체 설명으로 쓴다. 시작·완성·작업 사진·수동 작업시간 날짜는 연도 0001~9999 범위의 완전한 `YYYY-MM-DD`만 저장한다. 공유 직전 보고서를 저장하며 실패 시 공유창을 열지 않는다. 공유 문구 생성에는 `#니트피크 #knitpeek`을 포함하고 데이터 타입·DB·백업 버전을 유지한다.

## 시간·카운터
- 측정은 시작 시각과 `Date.now()` 차이로 계산하고 화면 갱신은 타이머 내부에서 처리한다.
- 일시정지·저장하고 나가기·날짜 경계에서 세션을 저장한다. 매초 표시·일반 자동 저장은 측정 시간을 기록하지 않는다.
- `addDocumentWorkSessions`는 세션 ID로 중복을 방지한다. 실패 시 일시정지 상태와 미저장 세션을 유지한다.
- `addDocumentWorkTime`은 날짜별 수동 증가분만 합산하고 타이머 세션을 만들지 않는다.
- 작업 기록의 날짜별 초기화는 해당 날짜의 합계·세션만 제거하고 메모를 보존하며, 전체 초기화는 합계·세션 전체를 비운다. Viewer 타이머는 초기화 전에 저장하고 실행 중이면 새 세션으로 이어간다.
- 표시 시간 = 저장된 오늘 합계 − 현재 Viewer에서 이미 저장한 세션 시간 + 현재 Viewer의 오늘 측정 시간. 수동 추가 후 일시정지에서도 중복 합산하지 않는다.
- 작업 타이머는 Viewer 푸터 안에서 이동·크기 조절 없이 표시한다. 기존 위치·크기 저장값은 유지하며 푸터 표시 위치에는 반영하지 않는다.
- 카운터 타이머 시작 모드는 `auto/ask-once/independent`이며 기본은 `ask-once`다. 모드·확인 선택은 preference에 저장한다.
- 저장하고 나가기는 조작을 잠그고 진행 중 저장→타이머→최신 페이지·카운터·뷰어 저장을 완료한 뒤 `/projects`로 이동한다.

## 렌더·입력
| 자원 | PC | coarse pointer + 2개 이상 터치 |
|---|---:|---:|
| 단일/분할 PDF | 5MP / 영역당 3MP | 2.5MP / 영역당 1.5MP |
| 표시·staging 캔버스 | 44MiB | 24MiB |
| 컬러워크 | 1MP | 0.5MP |
| 썸네일 캐시 | 128개 / 8MiB | 8개 / 512KiB |
| 페이지 작업 캐시 | 8페이지 | 4페이지 |

- 공용 직렬 큐는 기본 페이지를 정밀 렌더보다 먼저 처리하고 취소 Promise 종료 후 메모리를 반환한다.
- 기본 페이지는 렌더 전에 QR 분석이 쥔 메모리를 돌려받고(`reclaimBackground`, 분석은 처음부터 다시 줄을 선다), staging과 표시 캔버스가 함께 들어가는 크기로 그린다(`pageRasterPixelLimit`). 표시 캔버스는 새 자리를 확보한 뒤에만 비운다.
- 기본 래스터가 확대율×DPR 목표보다 낮으면 입력 정착 200ms 후 보이는 원본 범위만 추가 렌더한다. DPR은 최대 2이며 정밀 캔버스도 공용 예산에 포함한다.
- 새 이동·확대·전환은 정밀 작업을 취소한다. 실패 시 기본 화면을 유지하고 오래된 결과는 반영하지 않는다. 사진 어댑터도 범위 렌더를 사용한다.
- PDF 렌더와 작업 데이터 대기는 각각 20초 뒤 오류·재시도를 제공한다.
- 한 이동 제스처의 영역 소유권은 종료·cancel·캡처 해제까지 유지한다. 화면 맞춤 배율에서는 영역 X/Y 스크롤바를 표시하지 않는다.
- 도안 영역(`.pdf-scroll-area`)의 8px 초과 터치 끌기는 `suppressTouchFling`이 소비한다. 그대로 두면 끌다가 바로 손을 뗀 뒤 브라우저가 관성을 멈추는 데 다음 첫 탭을 써서 ‘저장하고 나가기’ 같은 버튼이 눌리지 않는다. 입력창·슬라이더·메모 본문 스크롤은 브라우저에 맡긴다.
- 이동 도구의 100% 이하 배율에서 각 영역의 한 손가락 터치·PC 왼쪽 드래그를 페이지 이동으로 판정한다(수평 64px 이상, 수직 거리의 1.5배 이상, 1초 이내). 오른쪽 드래그는 이전, 왼쪽 드래그는 다음이며 드래그를 시작한 영역만 이동한다. 확대·객체·링크·팝오버 입력은 페이지 이동에서 제외한다.
- Viewer 배율은 50~1200% 범위에서 조절하며(500%까지 25%p, 그 위는 100%p 단위) 초기 100%를 유지한다. 버튼·메뉴·휠은 공통 단계를 사용하고 핀치는 부드럽게 미리 본 뒤 종료 시 가장 가까운 단계로 맞춘다. 과거 비정규 저장값은 표시 시 정규 단계로 보정한다. 중심은 페이지 정규화 좌표로 저장하며 확대 초점은 영역·페이지·회전과 함께 검증한다. 버튼은 보이는 페이지 영역 중심을, 휠·핀치는 포인터 중심을 사용하고 여백 입력은 페이지 경계로 제한한다. 미리보기와 최종 렌더는 같은 초점을 사용한다.
- 진행선 레이어는 텍스트·필기·강조 위에 있고 선 hit target만 이벤트를 받는다. 선 팝업은 변형되지 않는 Viewer 영역에 표시하고, 정규화된 선 기준점을 화면 좌표로 바꿔 위치를 유지한다. 바깥 클릭·한 손가락 페이지 탭·Escape로 닫고 포커스를 복원한다. 핀치와 Viewer 배율 버튼 조작 중에는 열어 두며 팝업 입력은 페이지 제스처로 전파하지 않는다.
- 썸네일 드래그 좌표·자동 스크롤은 ref·requestAnimationFrame으로 처리하며 대상 변경 때 UI를 갱신한다. 접힌 그룹과 화면 밖 썸네일 렌더를 제한한다.
- 사진은 시그니처·EXIF를 확인하고 한 장씩 최대 2560px·6MP JPEG·320px 표지로 처리한다.
- 덧붙인 사진 페이지는 `appendPhotoPages`로 문서 끝에 저장하고, `removeLastAddedPage`는 PDF 원본 페이지 뒤의 마지막 추가 페이지 한 장과 그 페이지의 필기·북마크·인식 캐시만 지운다(뒤 페이지 번호를 당기지 않는다). 모바일·태블릿은 화면이 가려지면 PDF를 해제하므로 페이지 추가 파일 선택창이 열린 동안은 해제를 미룬다.
- PDF 링크·텍스트 URL·QR은 Viewer에서 표시한 페이지를 300ms 안정 후 순차 인식한다. 인식이 실패하면 알림 없이 2.5초·6초 뒤 한 번씩 다시 검사하고, 그래도 실패하면 상단 알림(`다시 시도`)을 한 줄로 표시한다. 인식 캐시 v2는 DB 버전과 별개이며, v1 링크는 재분석 중 유지한다. 완료 캐시는 즉시 재사용하고 페이지 메뉴에서 현재 페이지를 다시 검사할 수 있다. 두 영역 보기에서는 활성 페이지를 먼저 분석하며 화면 전환·백그라운드에서 취소한다. URL 영역은 이동 도구에서만 클릭하고 8px 초과 드래그·핀치에서는 열지 않는다. QR은 저우선순위 렌더 큐에서 1400px 전체 검사 후 2×3 영역을 40% 겹쳐 검사한다. 미검출 시 최대 2800px 긴 변으로 다시 렌더하고 같은 영역을 순차 검사하며, 모든 단계가 성공한 경우에만 완료 캐시를 저장한다. URL 텍스트는 HTTP·HTTPS와 `www.` 주소를 지원하며 줄바꿈은 인접성·위치 조건이 맞을 때 연결한다.
- 터치 정책 기기의 비활성 탭은 PDF/Worker를 해제하고 저장한 영역 상태로 재개한다.

## 브랜드·홈페이지·전달
- 정적 자산은 저장소 루트 `assets/`에 모은다. `brand/`: 로고 원본 `logo-source.png`·화면 로고 `logo.png`·글자 로고 `wordmark-ko.png`(한국어)와 `wordmark-en.png`(그 외, `BrandWordmark.tsx`·홈페이지 `.brand span`)·Apple 아이콘 `app-icon.png`·파비콘 `favicon.png/.ico/.svg`; `pwa/`: `pwa-192.png`·`pwa-512.png`·`pwa-maskable-512.png`·원본 `pwa-icon.svg`; `homepage/`: 홈페이지 사진·아이콘 스프라이트·뷰어 캡처; `viewer/`: 뷰어 전용 아이콘·배너; `fonts/`: Pretendard와 `LICENSE.txt`.
- 앱은 `../assets/...`를 import하고, `vite.config.ts`가 PWA 아이콘을 빌드 루트(`pwa-*.png`)로 내보낸다. 매니페스트 아이콘 파일명은 참조 계약이다. `public/`에는 그대로 서비스하는 분석 스크립트·검색엔진 확인 파일·robots만 둔다. 모든 브랜드 이미지는 같은 그린 니트·돋보기 표식이다.
- 홈페이지 소스는 `homepage/index.html·homepage.css·pages.js·homepage.js`와 저장소 내부 `homepage/legal/`이다. `scripts/build-homepage.mjs`가 7개 언어 약관·개인정보 문서를 내장하고 `assets/`의 필요한 파일을 `site/homepage-assets/`로 복사하며 앱 URL을 `/app/`으로 연결한다. 배포 홈페이지는 언어(`/` 한국어·`/en/`·`/ja/`·`/de/`·`/da/`·`/nb/`·`/fi/`) × 페이지(홈·`about/`·`guide/`·`features/`·`faq/`·`terms/`·`privacy/`) 49개 고정 URL로 생성한다. 각 페이지는 `knitpeek-page-locale`·`knitpeek-page-route`, 언어·페이지별 title/description/canonical·`hreflang`(x-default 한국어)을 갖고, 비한국어 페이지는 `data-i18n` 문구를 HTML에 미리 번역해 넣는다. 각 URL에는 자기 화면 내용만 두고 다른 화면·언어별 약관 템플릿을 숨겨 넣지 않는다(검색엔진 중복 판정 방지, `finalize-site.mjs`가 검사). 없는 주소는 언어별 `404.html`(noindex)이 404로 응답한다. 홈페이지 내용을 바꿔 배포한 뒤 `npm run submit:indexnow`가 라이브 사이트맵 URL을 IndexNow(네이버·Bing 등)에 알린다. 공개 인증 키 파일은 `public/<key>.txt`이며 빌드에서는 제출하지 않는다. 크롤러는 영어 브라우저로 렌더링하고 `#` 조각을 무시하므로 고정 URL 페이지는 기기 언어·해시로 바꾸지 않는다. 빌드가 `site/sitemap.xml`(홈·소개·가이드·기능·FAQ 35개 URL, hreflang 포함)을 만들고, 앱 HTML은 `noindex`다.
- 사진 원본 프롬프트와 WebP 자산은 `assets/homepage/CRAFT_IMAGES.md`를 따른다. 홈페이지는 4개 WebP를 사용하며 진행선·카운터 동작 예시는 SVG·CSS로 표시한다.
- 안내 화면은 `#page/about|guide|features|faq|terms|privacy`다. 법률 문서는 초안 상태와 검토 필요를 표시한다.
- `scripts/markdown-to-html.mjs`는 HTML을 이스케이프하고 HTTPS 링크만 활성화한다. 단위 테스트는 저장소 밖 문서를 읽지 않는다.
- 7개 locale와 기기 언어 설정은 재마운트 없이 변경하며 사용자 입력을 보존한다.
- 웹 main push는 기존 GitHub Pages workflow를 유지한다. Cloudflare Pages는 연결 후 `main`을 운영 배포하고, `npm run build:deploy` 산출물 `site/`를 사용한다. 홈 `/`, 앱 `/app/`, HashRouter 경로 `/app/#/...`다. `site/_headers`는 HTML·서비스워커 재검증과 해시 자산 장기 캐시를 지정한다. 빌드·브라우저·실기 확인은 각각 구분한다.

게이지북의 코 줍기 비율은 보고서와 같은 `pickUpRatio()`로 계산한다. 게이지북은 보고서 다음 웹 메뉴인 `#/gaugebook`에서 보고서와 같은 앱 셸과 목록 스타일을 사용한다. 스와치와 사진은 브라우저 IndexedDB의 `knitpeek-gaugebook` 데이터베이스에 저장된다. 바늘 크기·종류는 자유 입력 문자열이며 숫자만 있는 크기에는 표시할 때 mm를 붙인다. 세탁 후 측정 추가는 직전 측정의 코수·단수만 이어받는다. 뜨개 조직은 더 이상 입력·표시하지 않지만 기존 기록의 `pattern` 값은 지우지 않는다. 실 소요량의 입력값만 기록의 `usage`(전체 코수·단수·가로·세로, 세탁 전후 건조 무게, 측정 기록을 쓰는지 나타내는 `measured`)와 `yarns[].usage`(작업 전후 무게)에 문자열로 저장하고 결과는 `yarnUsage()`가 계산한다. `measured`이면 `swatchSize()`가 ‘세탁 후 완전 건조’ 상태인 최근 측정의 코수·단수·길이를 읽고(없으면 빈 값), 직접 적은 값은 덮어쓰지 않는다. 전체 코수·단수가 없으면 전체 크기와 완전히 말린 최근 측정(없으면 최근 측정)의 게이지로 구하고, 합사의 가닥별 길이나 완성 스와치 무게와 어긋나는 무게(`weighingDoubts()`)처럼 결과가 틀릴 수 있는 조건은 `usageNotes()`가 결과 옆에 알린다. 첫 측정과 동일한 구간(`same`)이면 첫 측정의 코수·단수를 따라간다. 값이 서로 다른 예전 기록은 열 때 체크를 풀어 저장된 값을 지킨다. 테두리 코(`edge`)와 재는 방법(`usage.method`)은 더 이상 쓰지 않지만 기존 값은 지우지 않는다. AI에 붙여 넣을 글은 `yarnPrompt()`가 기록에서 만들며, 앱은 도안이나 기록을 AI로 보내지 않는다. 이 필드가 없는 기존 기록은 `withUsage()`가 빈 값으로 채워 연다. 실 라벨의 무게와 길이는 `yarns[].labelGrams`·`labelMeters`(문자열)에 저장하고 `yarnLength()`가 무게를 길이로 바꿀 때 쓴다. `price`는 라벨 무게만큼의 가격(원, 문자열)이고 `yarnCost()`가 프로젝트에 필요한 양의 실값으로 바꾼다. 섬유 혼용률은 `yarns[].fibers[]`(이름, 비율)에 저장한다. 예전 자유 입력 `fiber`는 전부 읽히고 합이 100%인 글만 행으로 옮겨 열고 원문은 지우지 않으며, 실 굵기 `weight`는 더 이상 입력·표시하지 않지만 값은 남긴다. 총 혼용률은 `fiberBlend()`가 실제 사용량, 없으면 합수 × 라벨 g/m로 가중해 계산한다. 프로젝트 연결은 기록의 `plans[]`(`HomeProject.key`, 연결 당시 제목, 예상 코수, 여유분, 실 순서대로의 보유량)에만 저장하고 프로젝트 데이터는 바꾸지 않는다. 실을 지우면 같은 순서의 보유량도 지운다. 프로젝트 상세는 `listProjectPlans()`로 연결된 기록을 읽어 `yarnPlan()` 결과를 표시한다.
