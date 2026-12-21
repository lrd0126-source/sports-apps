# 스포츠 앱 프로젝트

| 프로그램 | 최신 이관 기준 | 환경 |
| --- | --- | --- |
| [가민 심판앱 RefWatch](garmin-refwatch/) | v1.0.4 파일명 호환성 수정판 | Garmin Connect IQ |
| [가민 인터벌 IntervalRun](garmin-intervalrun/) | Growth v2 | Garmin Connect IQ |
| [운동앱 리프트로그](liftlog/) | GitHub 자동 백업판 (1797755142344) | Web / AppDeploy |

세 앱은 각각 독립 폴더에서 소스와 변경 이력을 관리합니다. Garmin 빌드용 개인 서명 키와 인증정보는 별도로 보관합니다. 리프트로그는 소유자가 공개에 동의한 완료 운동 기록만 자동 백업합니다.

## 프로젝트별 복구용 ZIP

| 프로젝트 | 다운로드 |
|---|---|
| 가민 인터벌 Growth v2 | [복구 ZIP 다운로드](garmin-intervalrun/releases/garmin-intervalrun_recovery.zip?raw=true) |
| 가민 심판앱 RefWatch v1.0.4 | [복구 ZIP 다운로드](garmin-refwatch/releases/garmin-refwatch_recovery.zip?raw=true) |
| 리프트로그 GitHub 자동 백업판 | [복구 ZIP 다운로드](liftlog/releases/liftlog_recovery.zip?raw=true) |

2026-12-21 기준. 해당 ZIP만 내려받아 압축을 푼 뒤 프로젝트의 README 및 실행 안내를 따라 복구합니다. 인증정보는 제외하며 ZIP은 기준 소스의 스냅샷입니다. 소스나 설정 변경 시 복구 ZIP도 함께 갱신합니다.

리프트로그 운동기록은 ZIP 작성 시점의 스냅샷입니다. 이후 자동 백업된 최신 기록은 [workouts.json](liftlog/backup/workouts.json)을 별도로 확인하세요. 가민 개인 서명 키와 AppDeploy 비밀값은 별도 준비합니다.
