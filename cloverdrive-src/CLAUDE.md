# CloverDrive 프로젝트 지침

## 프로젝트 개요
- 서비스명: `CloverDrive - a Primer project` (`powered by Primer` 표기 금지)
- 기술 스택: React 19, Vite, TypeScript, Astryx 디자인 시스템, Supabase
- 배포 경로: `https://minj725.github.io/primer/cloverdrive/` (GitHub Pages `minj725/primer` 저장소의 `cloverdrive/` 폴더)

## UI 문구 및 표기 규칙
- **가운뎃점 사용 금지**: 화면 텍스트, 배너, 버튼, 문서 등에서 항목을 가운뎃점(U+00B7)으로 이어 적지 않는다.
  - 나쁜 예: `생화학 (가운뎃점) 3주차`
  - 좋은 예: `생화학 3주차`, 쉼표(`,`), 줄바꿈, 또는 별도 뱃지/요소로 분리
  - 빌드 전 검증: `grep -rn $'\u00b7' src/ index.html || echo "NO_MIDDLE_DOTS"`
- **한국어 UI**: 사용자가 보는 모든 안내 문구와 버튼은 쉽고 자연스러운 한국어로 작성한다.

## 개발 및 배포 규칙
- **저장소 키 충돌 방지**: `localStorage` 키는 반드시 `primer_rec_` 접두사만 사용한다. 같은 `minj725.github.io` 도메인의 다른 Primer 서비스 키(`claude_ac_`, `biochem_autocomplete_` 등)는 절대 수정하거나 삭제하지 않는다.
- **빌드 태그**: `yymmdda` 형식(예: `261202c`)을 사용하며, 날짜는 추측하지 말고 `TZ=Asia/Seoul date +%y%m%d`로 확인해 `src/config/app.ts`의 `BUILD_TAG`에 반영한다.
- **디자인 시스템**: UI 수정 시 `.agents/skills/astryx-project/SKILL.md` 규칙을 따르고, 빌드 후 `npx astryx doctor --built dist`로 점검한다.
