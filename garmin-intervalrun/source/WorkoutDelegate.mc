import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

// 버튼
//  START          : 일시정지 / 재개 (완료 후엔 종료 메뉴) - 물리 버튼만, 터치 무시
//  BACK 짧게      : 다음 구간으로 넘기기 (일시정지 중/완료 후엔 종료 메뉴)
//  BACK 길게(1.2초): 미완료 운동 기록 폐기 후 종료
//  UP 길게        : 종료 메뉴
class WorkoutDelegate extends WatchUi.BehaviorDelegate {

    const LONG_MS = 1200;

    var _e;
    var _escTimer = null;
    var _escDown = false;
    var _longFired = false;
    var _escStart = 0;
    var _discardOnHold = false;

    function initialize(engine) {
        BehaviorDelegate.initialize();
        _e = engine;
    }

    // ---- 물리 버튼 ----
    // START는 여기서만 처리 (onSelect는 화면 터치로도 불리기 때문에 막아둠)
    function onKeyPressed(evt) {
        IdlePower.touch();
        var key = evt.getKey();
        if (key == WatchUi.KEY_ENTER) {
            startButton();
            return true;
        }
        if (key == WatchUi.KEY_ESC) {
            if (_escDown) { return true; }
            _escDown = true;
            _longFired = false;
            _escStart = System.getTimer();
            _discardOnHold = _e.state != ST_DONE;
            if (_escTimer == null) {
                _escTimer = new Timer.Timer();
            }
            _escTimer.start(method(:onLongBack), LONG_MS, false);
            return true;
        }
        return false;
    }

    function onKeyReleased(evt) {
        IdlePower.touch();
        if (evt.getKey() == WatchUi.KEY_ESC) {
            if (_escTimer != null) {
                _escTimer.stop();
                _escTimer = null;
            }
            var held = _escDown && (_longFired || System.getTimer()-_escStart>=LONG_MS);
            var tapped = _escDown && !held;
            _escDown = false;
            _longFired = false;
            if (held) {
                // Finish on release so the same key cannot close the exposed menu.
                if (_discardOnHold) { discardAndExit(false); }
                else { showEndMenu(); }
            } else if (tapped) { shortBack(); }
            return true;
        }
        return false;
    }

    function onLongBack() as Void {
        if (!_escDown) {
            return;
        }
        _longFired = true;
        Beeper.click();
        // The release handler performs the discard. No result is saved.
    }

    // BACK은 위에서 직접 처리
    function onBack() {
        IdlePower.touch();
        return true;
    }

    function shortBack() {
        if (_e.state == ST_DONE || _e.paused) {
            showEndMenu();
        } else {
            _e.skipPhase();
        }
    }

    function startButton() {
        if (_e.state == ST_DONE) {
            showEndMenu();
        } else {
            _e.togglePause();
        }
    }

    // 터치로 들어오는 선택은 무시 (START 버튼은 onKeyPressed에서 처리)
    function onSelect() {
        IdlePower.touch();
        return true;
    }

    function onMenu() {
        IdlePower.touch();
        showEndMenu();
        return true;
    }

    // 운동 중 화면 터치/스와이프 전부 무시 (오작동 방지)
    function onTap(evt) {
        IdlePower.touch();
        return true;
    }

    function onHold(evt) {
        IdlePower.touch();
        return true;
    }

    function onRelease(evt) {
        IdlePower.touch();
        return true;
    }

    function onDrag(evt) {
        IdlePower.touch();
        return true;
    }

    function onFlick(evt) {
        IdlePower.touch();
        return true;
    }

    function onSwipe(evt) {
        IdlePower.touch();
        return true;
    }

    function onNextPage() {
        IdlePower.touch();
        return true;
    }

    function onPreviousPage() {
        IdlePower.touch();
        return true;
    }

    // 저장 → 운동화면 닫기 → 결과 화면
    // fromMenu = 종료 메뉴 위에서 호출됐으면 메뉴도 닫음
    function saveAndExit(fromMenu) {
        var rec = _e.finishAndSave();
        if (fromMenu) {
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        }
        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        if (rec != null) {
            var v = new ResultView(rec);
            WatchUi.pushView(v, new ResultDelegate(v), WatchUi.SLIDE_UP);
        }
    }

    function discardAndExit(fromMenu) {
        _e.discard();
        if (fromMenu) { WatchUi.popView(WatchUi.SLIDE_IMMEDIATE); }
        WatchUi.popView(WatchUi.SLIDE_DOWN);
    }

    function showEndMenu() {
        if (_e.state != ST_DONE && !_e.paused) {
            _e.togglePause();
        }
        var m = new IdleMenu({:title => "운동 종료"});
        if (_e.state != ST_DONE) {
            m.addItem(new IdleMenuItem("계속하기", null, :resume, false, false));
        }
        m.addItem(new IdleMenuItem("저장", null, :save, false, false));
        m.addItem(new IdleMenuItem("삭제", null, :discard, false, false));
        WatchUi.pushView(m, new EndMenuDelegate(m, _e, self), WatchUi.SLIDE_UP);
    }
}

class EndMenuDelegate extends IdleMenuDelegate {

    var _e;
    var _wd;

    function initialize(menu, engine, workoutDelegate) {
        IdleMenuDelegate.initialize(menu);
        _e = engine;
        _wd = workoutDelegate;
    }

    function onItem(item) {
        var id = item.getId();
        if (id == :resume) {
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            if (_e.paused) {
                _e.togglePause();
            }
        } else if (id == :save) {
            _wd.saveAndExit(true);
        } else if (id == :discard) {
            _wd.discardAndExit(true);
        }
    }
}
