RefWatch - 가민 Forerunner 265 / 265S 축구 심판 앱 (Connect IQ)

[버튼]
  START          킥오프 / 지연시간 측정 켜기·끄기 / 후반·연장 시작 / 종료 후 저장
  UP / DOWN      경고·퇴장·골 아이콘 화면 (터치로 선택 → 팀 → 등번호 숫자패드)
                 (승부차기 중: UP 성공 / DOWN 실패)
  BACK, UP 길게  경기 메뉴 (전반 종료, 기록 취소, 경기 기록, 연장전, 승부차기)
  킥오프 전 UP/DOWN = 설정 (유니폼 색, 하프·휴식·연장 시간, 등번호 입력, 지난 경기 기록)
  선축: 킥오프 전 화면에서 팀 원을 터치(또는 메뉴 "선축 팀") → 그 팀 점수·이름이 살짝 굵게 표시
        후반은 자동으로 반대 팀이 굵게 (하프타임 중에도 후반 킥오프 팀이 굵게 보임)
  기본 시간: 전반 25분 / 후반 25분 / 하프타임 10분 / 연장 10분

[빌드 & 설치]
  1. VS Code + "Monkey C" 확장 + Connect IQ SDK Manager 설치
     (developer.garmin.com/connect-iq/sdk) -> SDK 최신버전과 fr265 기기 다운로드
  2. VS Code: Ctrl+Shift+P -> "Monkey C: Generate a Developer Key" (최초 1회)
  3. 이 폴더 열기 -> Ctrl+Shift+P -> "Monkey C: Build for Device" -> fr265 -> RefWatch.prg 생성
     (먼저 "Monkey C: Run"으로 시뮬레이터 테스트 가능)
  4. 워치를 USB로 연결 -> RefWatch.prg 를 GARMIN/APPS/ 폴더에 복사 -> 연결 해제
     (맥은 OpenMTP 앱으로 워치 폴더를 열 수 있음)
  5. 워치: START 버튼 -> 앱 목록 -> RefWatch
