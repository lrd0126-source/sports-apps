"""
뮤테이션 테스트: 실제 소스에 의도적으로 버그를 하나씩 심고, 테스트가 잡아내는지 확인한다.
잡지 못한(살아남은) 뮤턴트 = 테스트의 빈틈.   실행: python3 tests/mutate.py
"""
import os, shutil, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "source")

MUTANTS = [
    ("킥오프 기록을 시계 초기화 전에", "Match.mc", "        periodStart = now();\n        stopAccum = 0;\n        stopStart = null;\n        alertReg = false;\n        alertAddAt = 0;\n        addEvent(\"P\", label + \" (\" + teamName(periodKickoffHome()) + \")\", 0);",
     "        addEvent(\"P\", label + \" (\" + teamName(periodKickoffHome()) + \")\", 0);\n        periodStart = now();\n        stopAccum = 0;\n        stopStart = null;\n        alertReg = false;\n        alertAddAt = 0;"),
    ("중복입력 방지 제거", "Match.mc", "return d >= 0 && d < DEBOUNCE_MS;", "return false;"),
    ("재부팅 판정을 예전 방식(±120초)으로", "Match.mc", "var sameBoot = sinceT >= 0 && sinceT >= wallMs - 3000;",
     "var sameBoot = sinceT >= 0 && (sinceT - wallMs < 120000 && wallMs - sinceT < 120000);"),
    ("저장 데이터 검증 생략", "Match.mc", "        if (!validState(st)) {", "        if (false) {"),
    ("추가시간 재알림 제거", "Match.mc", "alertReg && add > alertAddAt", "alertReg && alertAddAt == 0 && add > 0"),
    ("아이콘 화면 처음부터 선택됨", "Events.mc", "class EventGridView extends WatchUi.View {\n    var sel = -1;", "class EventGridView extends WatchUi.View {\n    var sel = 2;"),
    ("경고/퇴장 아이콘 동작 뒤바뀜", "Events.mc", "    if (kind == EV_YELLOW) { return isHome ? :hy : :ay; }", "    if (kind == EV_YELLOW) { return isHome ? :hr : :ar; }"),
    ("기간 종료 점수 표시 제거", "Match.mc", "        events[events.size() - 1][\"s\"] = home.toString() + \"-\" + away.toString();", ""),
    ("저장 시 지난 경기 보관 안 함", "Match.mc", "        if (save) {\n            appendHistory();\n        }", ""),
    ("오래된 지난 경기 삭제 안 함", "Match.mc", "                    Application.Storage.deleteValue(\"hist\" + old[j].toString());", ""),
    ("손상된 지난 경기 검사 생략", "Match.mc", "            if (validHistory(r)) {", "            if (r != null) {"),
    ("타임라인 최신 기록이 위로", "Events.mc", "            var idx = offset + row;              // 킥오프가 맨 위, 시간 순서대로 아래로\n            if (idx >= n) {", "            var idx = n - 1 - offset - row;\n            if (idx < 0) {"),
    ("시간 보정 0 아래 허용", "Match.mc", "        if (el + ms < 0) {\n            ms = -el;\n        }", ""),
    ("시간 보정 후 알림 재설정 안 함", "Match.mc", "        if (el + ms < len) {\n            alertReg = false;\n        }", ""),
    ("시간 보정 저장 안 함", "Match.mc", "        addEvent(\"P\", \"시간 \" + (ms > 0 ? \"+\" : \"-\") + fmtMs(ms > 0 ? ms : -ms), 0);\n        buzz(0);\n        saveState();", "        addEvent(\"P\", \"시간 \" + (ms > 0 ? \"+\" : \"-\") + fmtMs(ms > 0 ? ms : -ms), 0);\n        buzz(0);"),
    ("시간 보정 후 커서 유지 안 함", "RefDelegate.mc", "            openMatchMenuAt(id);          // 메뉴를 그대로 두어 여러 번 누를 수 있게", "            openMatchMenuAt(null);"),
    ("타임라인 홈/원정 좌우 반대", "Events.mc", "        var side = home ? -1 : 1;", "        var side = home ? 1 : -1;"),
    ("경기 메뉴 첫 항목 '닫기' 제거", "RefDelegate.mc", "    if (m.phase != PH_PRE) {\n        menu.addItem(new WatchUi.MenuItem(\"닫기\", null, :close, null));\n    }", ""),
    ("복원 시 점수 재계산 제거", "Match.mc", "        home = countKind(\"HG\");", "        home = st[\"h\"];"),
    ("지연시간 누적 대신 덮어쓰기", "Match.mc", "        } else {\n            stopAccum += now() - stopStart;\n            stopStart = null;\n        }\n        buzz(0);",
     "        } else {\n            stopAccum = now() - stopStart;\n            stopStart = null;\n        }\n        buzz(0);"),
    ("추가 분 표기 경계 오류", "Match.mc", "        if (mm > len) {", "        if (mm >= len) {"),
    ("퇴장 선수 중복 퇴장 허용", "Match.mc", " && !hasCard(pre + \"R\", num)", ""),
    ("저장/삭제 후 상태 안 지움", "Match.mc", "        closeSession(save);\n        clearState();", "        closeSession(save);"),
    ("시스템 종료 시 상태까지 삭제", "Match.mc", "        if (session != null) {\n            closeSession(true);\n        }\n    }", "        finish(true);\n    }"),
    ("후반 시계 오프셋 0", "Match.mc", "        if (phase == PH_H2) { return halfLenMin * 60000; }", "        if (phase == PH_H2) { return 0; }"),
    ("승부차기 취소 팀 반대로", "Match.mc", "? !psoFirstHome : psoFirstHome;", "? psoFirstHome : !psoFirstHome;"),
    ("휴식 초과 '+'를 숫자 폰트로", "RefView.mc", "dc.drawText(cx, h * 0.545, Graphics.FONT_LARGE, \"+\" + fmtMs(-left), CENTER);",
     "dc.drawText(cx, h * 0.545, Graphics.FONT_NUMBER_HOT, \"+\" + fmtMs(-left), CENTER);"),
    ("숫자패드 2자리 제한 제거", "Input.mc", "            if (digits.length() < 2) {", "            if (true) {"),
    ("숫자패드 앞자리 0 처리 제거", "Input.mc", "            if (digits.equals(\"0\")) {\n                digits = \"\";\n            }", ""),
    ("숫자패드 빈 상태 BACK 취소 제거", "Input.mc", "            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);   // 취소: 아무것도 기록 안 함", ""),
    ("HSV 변환 구간 뒤바꿈", "Input.mc", "    else if (sector == 2) { g = c; b = x; }", "    else if (sector == 2) { g = x; b = c; }"),
    ("색상환 각도 → 칸 계산 오류", "Input.mc", "            hueIdx = (a * WHEEL_HUES / (2 * Math.PI)).toNumber() % WHEEL_HUES;", "            hueIdx = (a * WHEEL_HUES / Math.PI).toNumber() % WHEEL_HUES;"),
    ("연장 10분 마이그레이션 제거", "Match.mc", "            if (v < 3) {\n                Application.Storage.setValue(\"etLen\", DEFAULT_ET_MIN);\n            }", ""),
    ("[회귀] 경기 화면 탭이 START 로 처리됨", "RefDelegate.mc", "    function onSelect() {\n        return false;\n    }", "    function onSelect() {\n        return startPressed();\n    }"),
    ('[회귀] 숫자패드 탭이 확인으로 처리됨', 'Input.mc', 'class NumPadDelegate extends WatchUi.BehaviorDelegate {\n    var _v;\n    var _action;\n\n    function initialize(v, action) {\n        BehaviorDelegate.initialize();\n        _v = v;\n        _action = action;\n    }\n\n    // 가민 터치 화면에서는 탭·밀기도 onSelect/onNextPage/onPreviousPage 로 먼저 들어온다.\n    // 그래서 이 동작들은 처리하지 않고(false) 넘겨서, 실제 버튼은 onKey, 터치는 onTap/onSwipe 로 구분해 받는다.\n    function onSelect() {\n        return false;\n    }', 'class NumPadDelegate extends WatchUi.BehaviorDelegate {\n    var _v;\n    var _action;\n\n    function initialize(v, action) {\n        BehaviorDelegate.initialize();\n        _v = v;\n        _action = action;\n    }\n\n    // 가민 터치 화면에서는 탭·밀기도 onSelect/onNextPage/onPreviousPage 로 먼저 들어온다.\n    // 그래서 이 동작들은 처리하지 않고(false) 넘겨서, 실제 버튼은 onKey, 터치는 onTap/onSwipe 로 구분해 받는다.\n    function onSelect() {\n        return startPressed();\n    }'),
    ('[회귀] 아이콘 화면 탭이 START 로 처리됨', 'Events.mc', 'class EventGridDelegate extends WatchUi.BehaviorDelegate {\n    var _v;\n\n    function initialize(v) {\n        BehaviorDelegate.initialize();\n        _v = v;\n    }\n\n    // 가민 터치 화면에서는 탭·밀기도 onSelect/onNextPage/onPreviousPage 로 먼저 들어온다.\n    // 그래서 이 동작들은 처리하지 않고(false) 넘겨서, 실제 버튼은 onKey, 터치는 onTap/onSwipe 로 구분해 받는다.\n    function onSelect() {\n        return false;\n    }', 'class EventGridDelegate extends WatchUi.BehaviorDelegate {\n    var _v;\n\n    function initialize(v) {\n        BehaviorDelegate.initialize();\n        _v = v;\n    }\n\n    // 가민 터치 화면에서는 탭·밀기도 onSelect/onNextPage/onPreviousPage 로 먼저 들어온다.\n    // 그래서 이 동작들은 처리하지 않고(false) 넘겨서, 실제 버튼은 onKey, 터치는 onTap/onSwipe 로 구분해 받는다.\n    function onSelect() {\n        return startPressed();\n    }'),
    ('[회귀] 색상환 탭이 저장으로 처리됨', 'Input.mc', 'class ColorWheelDelegate extends WatchUi.BehaviorDelegate {\n    var _v;\n\n    function initialize(v) {\n        BehaviorDelegate.initialize();\n        _v = v;\n    }\n\n    // 가민 터치 화면에서는 탭·밀기도 onSelect/onNextPage/onPreviousPage 로 먼저 들어온다.\n    // 그래서 이 동작들은 처리하지 않고(false) 넘겨서, 실제 버튼은 onKey, 터치는 onTap/onSwipe 로 구분해 받는다.\n    function onSelect() {\n        return false;\n    }', 'class ColorWheelDelegate extends WatchUi.BehaviorDelegate {\n    var _v;\n\n    function initialize(v) {\n        BehaviorDelegate.initialize();\n        _v = v;\n    }\n\n    // 가민 터치 화면에서는 탭·밀기도 onSelect/onNextPage/onPreviousPage 로 먼저 들어온다.\n    // 그래서 이 동작들은 처리하지 않고(false) 넘겨서, 실제 버튼은 onKey, 터치는 onTap/onSwipe 로 구분해 받는다.\n    function onSelect() {\n        return startPressed();\n    }'),
    ('[회귀] 팀 선택 탭이 START 로 처리됨', 'Events.mc', 'class TeamPickDelegate extends WatchUi.BehaviorDelegate {\n    var _v;\n\n    function initialize(v) {\n        BehaviorDelegate.initialize();\n        _v = v;\n    }\n\n    // 가민 터치 화면에서는 탭·밀기도 onSelect/onNextPage/onPreviousPage 로 먼저 들어온다.\n    // 그래서 이 동작들은 처리하지 않고(false) 넘겨서, 실제 버튼은 onKey, 터치는 onTap/onSwipe 로 구분해 받는다.\n    function onSelect() {\n        return false;\n    }', 'class TeamPickDelegate extends WatchUi.BehaviorDelegate {\n    var _v;\n\n    function initialize(v) {\n        BehaviorDelegate.initialize();\n        _v = v;\n    }\n\n    // 가민 터치 화면에서는 탭·밀기도 onSelect/onNextPage/onPreviousPage 로 먼저 들어온다.\n    // 그래서 이 동작들은 처리하지 않고(false) 넘겨서, 실제 버튼은 onKey, 터치는 onTap/onSwipe 로 구분해 받는다.\n    function onSelect() {\n        return startPressed();\n    }'),
    ("팀 이름 3글자 제한 제거", "Input.mc", "        } else if (!k.equals(\"OK\") && text.length() < LP_MAX) {", "        } else if (!k.equals(\"OK\")) {"),
    ("팀 이름 12자 제한 제거", "Match.mc", "        if (s.length() > 12) {", "        if (false) {"),
    ("폰 설정 변경 반영 안 함", "RefApp.mc", "            $.gMatch.loadNames();", ""),
    ("알파벳 키보드 탭이 확인으로 처리됨", "Input.mc", "class LetterPadDelegate extends WatchUi.BehaviorDelegate {\n    var _v;\n\n    function initialize(v) {\n        BehaviorDelegate.initialize();\n        _v = v;\n    }\n\n    // 터치 화면에서는 탭도 onSelect 등으로 먼저 들어오므로 넘기고, 버튼은 onKey, 터치는 onTap 으로 받는다\n    function onSelect() {\n        return false;\n    }",
     "class LetterPadDelegate extends WatchUi.BehaviorDelegate {\n    var _v;\n\n    function initialize(v) {\n        BehaviorDelegate.initialize();\n        _v = v;\n    }\n\n    // 터치 화면에서는 탭도 onSelect 등으로 먼저 들어오므로 넘기고, 버튼은 onKey, 터치는 onTap 으로 받는다\n    function onSelect() {\n        accept();\n        return true;\n    }"),
    ("활동 종류가 러닝이 아님", "Match.mc", "                :sport => Activity.SPORT_RUNNING,", "                :sport => Activity.SPORT_SOCCER,"),
    ("후반 킥오프 팀이 바뀌지 않음", "Match.mc", "        if (phase == PH_HT || phase == PH_H2 || phase == PH_ETB || phase == PH_ET2) {\n            return !kickoffHome;", "        if (phase == PH_HT || phase == PH_H2 || phase == PH_ETB || phase == PH_ET2) {\n            return kickoffHome;"),
    ("경기 중에도 선축 변경 가능", "Match.mc", "        if (phase == PH_PRE) {\n            kickoffHome = home;", "        if (true) {\n            kickoffHome = home;"),
    ("복원 시 선축 팀 잊음", "Match.mc", "        kickoffHome = (d[\"kh\"] instanceof Boolean) ? d[\"kh\"] : true;", "        kickoffHome = true;"),
    ("선축 굵게 표시 반대편", "RefView.mc", "        var boldH = (kh != null && kh == true);", "        var boldH = (kh != null && kh == false);"),
    ("굵게 그리기 안 함", "RefView.mc", "    if (bold) {\n        for (var i = 0;", "    if (false) {\n        for (var i = 0;"),
    ("굵기 1픽셀로 줄어듦", "RefView.mc", "const BOLD_OFFSETS = [-1, 1, 2];", "const BOLD_OFFSETS = [1];"),
    ("[회귀] 메뉴가 떠 있어도 다시 그림", "RefApp.mc", "        if (!$.gMainVisible) {\n            return;\n        }", ""),
    ("[회귀] 0.5초마다 다시 그림", "RefApp.mc", "        if (_lastDrawSec != null && sec == _lastDrawSec) {", "        if (false) {"),
    ("기록 지우기 확인 없이 바로 지움", "RefDelegate.mc", "                WatchUi.switchToView(new WatchUi.Confirmation(t + \"\\n기록을 지울까요?\"), new ConfirmDelegate(:undo), WatchUi.SLIDE_IMMEDIATE);", "                WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);\n                m.undo();"),
    ("메뉴 시간 갱신 안 함", "RefApp.mc", "        if ($.gLiveItems != null) {\n            updateLiveClock();\n        }", ""),
    ("메뉴 닫아도 시간 갱신 계속", "RefDelegate.mc", "    function onBack() {\n        $.gLiveItems = null;\n        WatchUi.popView(WatchUi.SLIDE_DOWN);", "    function onBack() {\n        WatchUi.popView(WatchUi.SLIDE_DOWN);"),
    ("경고누적 문구 폭 맞춤 안 함", "Events.mc", "        dc.drawText(tx, y, F, fitText(dc, cands, F, avail),", "        dc.drawText(tx, y, F, cands[0],"),
    ("기간 종료 문구 폭 맞춤 안 함", "Events.mc", "            var txt = fitText(dc, cands, F, maxW - 12);", "            var txt = cands[0];"),
    ("자책골이 상대 팀 점수로", "Match.mc", "        if (benefitHome) {\n            home++;\n        } else {\n            away++;\n        }", "        if (!benefitHome) {\n            home++;\n        } else {\n            away++;\n        }"),
    ("자책골 표시 안 남김", "Match.mc", "        events[events.size() - 1][\"og\"] = true;", ""),
    ("자책골 번호를 같은 팀으로 물음", "Events.mc", "$.gMatch.teamName(!home) + \" 자책 선수 번호\"", "$.gMatch.teamName(home) + \" 자책 선수 번호\""),
    ("설정 마이그레이션 제거", "Match.mc", "        if (v >= SETTINGS_VERSION) {", "        if (true) {"),
    ("시계 글꼴을 항상 작은 것으로", "RefView.mc", "    var fonts = [Graphics.FONT_NUMBER_THAI_HOT, Graphics.FONT_NUMBER_HOT, Graphics.FONT_NUMBER_MEDIUM];",
     "    var fonts = [Graphics.FONT_NUMBER_MEDIUM];"),
    ("배지 숫자 색 대비 반대로", "RefView.mc", "dc.setColor(luma > 150 ? Graphics.COLOR_BLACK : Graphics.COLOR_WHITE", "dc.setColor(luma > 150 ? Graphics.COLOR_WHITE : Graphics.COLOR_BLACK"),
    ("저장 실패 예외 처리 제거", "Match.mc", "        try {\n            Application.Storage.setValue(\"match\", st);\n        } catch (e) {\n            // 저장 공간 부족 등: 경기 진행에는 영향 없음\n        }",
     "        Application.Storage.setValue(\"match\", st);"),
    ("벽시계 곱셈 오버플로 방지 제거", "Match.mc", "        if (wallS > 1000000) { wallS = 1000000; }", ""),
    ("진동 예외 처리 제거", "Match.mc", "        try {\n            Attention.vibrate(p);\n        } catch (e) {\n        }", "        Attention.vibrate(p);"),
    ("설정값 범위 검사 제거", "Match.mc", "        if (!(v instanceof Number) || v < lo || v > hi) {\n            return def;\n        }", ""),
    ("하프 종료 단계 검사 제거", "Match.mc", "    function endPeriod() {\n        if (!inPlay()) {\n            return;\n        }", "    function endPeriod() {"),
]

def main():
    killed, survived = 0, []
    only = os.environ.get("MUT_FILTER")
    for name, f, old, new in MUTANTS:
        if only and only not in name:
            continue
        tmp = tempfile.mkdtemp()
        dst = os.path.join(tmp, "source")
        shutil.copytree(SRC, dst)
        p = os.path.join(dst, f)
        src = open(p, encoding="utf-8").read()
        if src.count(old) != 1:
            print(f"[오류] 뮤턴트 적용 실패: {name}")
            survived.append(name + " (적용 실패)")
            continue
        open(p, "w", encoding="utf-8").write(src.replace(old, new))
        env = dict(os.environ, RW_SRC=dst, FAST="1")
        r = subprocess.run([sys.executable, "-m", "pytest", HERE, "-x", "-q", "-p", "no:cacheprovider",
                            "--ignore", os.path.join(HERE, "mutate.py")],
                           env=env, capture_output=True, text=True, timeout=600)
        if r.returncode != 0:
            killed += 1
            line = [l for l in r.stdout.splitlines() if l.startswith("FAILED")][:1]
            print(f"[잡음]   {name}  ← {line[0].split(' - ')[0].replace('FAILED ', '') if line else 'error'}")
        else:
            survived.append(name)
            print(f"[놓침]   {name}")
        shutil.rmtree(tmp)
    total = killed + len(survived)
    print(f"\n뮤테이션: {total}개 중 {killed}개 잡음, {len(survived)}개 놓침")
    return 1 if survived else 0

if __name__ == "__main__":
    sys.exit(main())
