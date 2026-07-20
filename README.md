# Portfolio Deck Editor

Claude 디자인에서 가져온 포트폴리오 덱을 편집 가능한 정적 프로젝트로 나눈 버전입니다.

## 실행

```bash
npm run dev
```

브라우저에서 `http://127.0.0.1:4173`을 열면 됩니다.

## 편집 위치

- `slides/*.html`: 각 슬라이드의 본문
- `src/deck-base.css`: 원본 덱 공통 스타일
- `src/styles.css`: 편집기 UI 스타일
- `src/slides-manifest.json`: 슬라이드 순서, 라벨, 발표 노트
- `source/portfolio-deck.dc.html`: Claude에서 가져온 원본 보관본

원본에서 다시 분해해야 하면:

```bash
npm run extract
```

## PDF 내보내기 점검

PDF 출력이 웹 화면과 다르거나 회색 띠/블록이 보이면 먼저 `src/styles.css`의 `@media print`를 확인합니다.

- PDF는 `src/app.js`가 `?print=1` 인쇄 라우트를 열고 이미지 슬롯, 이미지, 폰트 로딩 후 `window.print()`를 호출하는 구조입니다.
- PDF에서만 `box-shadow`, `backdrop-filter`, `filter: blur(...)`가 깨질 수 있으므로 웹용 슬라이드 스타일을 직접 지우지 말고 `@media print` 안에서만 보정합니다.
- 다른 포트나 다른 로컬 서버로 열어도 최신 `src/styles.css`를 서빙하면 같은 보정이 적용됩니다. 이상하면 브라우저 캐시를 비우고 강력 새로고침합니다.
- `tmp/pdfs/latest-print.html` 같은 정적 인쇄 HTML은 생성 시점의 CSS를 포함하므로, CSS 수정 후에는 다시 생성해야 합니다.

```bash
node scripts/build-print-html.mjs
```
