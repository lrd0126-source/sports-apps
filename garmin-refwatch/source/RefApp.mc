import Toybox.Application;
import Toybox.Lang;
import Toybox.WatchUi;
import Toybox.Timer;
import Toybox.System;

var gMatch = null;
var gRefreshTimer = null;
var gRefreshCallback = null;
const IDLE_SCREEN_MS = 3600000;
var gLastMainInput = null;
var gScreenSleeping = false;

// Return true only for the input that wakes the screen.
function mainInput() {
    $.gLastMainInput = System.getTimer();
    if (!$.gScreenSleeping) {
        return false;
    }
    $.gScreenSleeping = false;
    if ($.gRefreshTimer != null && $.gRefreshCallback != null) {
        $.gRefreshTimer.start($.gRefreshCallback, 500, true);
    }
    WatchUi.requestUpdate();
    return true;
}
// 경기 화면(RefView)이 지금 보이는지. 메뉴·숫자패드 등이 위에 떠 있으면 false
var gMainVisible = false;
// 경기 중 메뉴가 열려 있으면 그 메뉴의 '지금 03:30' 항목들 (1초마다 시간 갱신). 메뉴가 닫히면 null
var gLiveItems = null;

class RefApp extends Application.AppBase {
    var _timer = null;

    function initialize() {
        AppBase.initialize();
    }

    function onStart(state) {
        $.gMatch = new Match();
        $.gLastMainInput = System.getTimer();
        $.gScreenSleeping = false;
        _timer = new Timer.Timer();
        $.gRefreshTimer = _timer;
        $.gRefreshCallback = method(:onTick);
        _timer.start($.gRefreshCallback, 500, true);
    }

    function onStop(state) {
        $.gRefreshTimer = null;
        $.gRefreshCallback = null;
        $.gScreenSleeping = false;
        if (_timer != null) {
            _timer.stop();
        }
        if ($.gMatch != null) {
            $.gMatch.shutdown();
        }
    }

    var _lastDrawSec = null;

    // 0.5초마다: 알림 검사는 항상(메뉴가 떠 있어도 진동은 울림).
    // 화면 다시 그리기는 경기 화면이 보일 때, 표시되는 초가 바뀔 때만(1초에 한 번).
    // 예전처럼 매번 다시 그리면 그리는 동안 워치가 버튼 입력을 놓칠 수 있다.
    function onTick() as Void {
        if ($.gScreenSleeping) {
            return;
        }
        $.gMatch.tick();
        var now = System.getTimer();
        // Never blank during a match, break, shootout or an open menu.
        // Start a fresh idle period once the main screen becomes eligible.
        if (!$.gMainVisible || ($.gMatch.phase != PH_PRE && $.gMatch.phase != PH_FT)) {
            $.gLastMainInput = now;
        } else if ($.gLastMainInput == null) {
            $.gLastMainInput = now;
        } else if (now - $.gLastMainInput >= IDLE_SCREEN_MS) {
            $.gScreenSleeping = true;
            WatchUi.requestUpdate();
            _timer.stop();
            return;
        }
        if (!$.gMainVisible && $.gLiveItems == null) {
            return;
        }
        var sec = System.getTimer() / 1000;
        if (_lastDrawSec != null && sec == _lastDrawSec) {
            return;
        }
        _lastDrawSec = sec;
        if ($.gLiveItems != null) {
            updateLiveClock();
        }
        WatchUi.requestUpdate();
    }

    // 폰(Garmin Connect 앱)에서 설정(팀 이름)을 바꾸면 호출됨
    function onSettingsChanged() as Void {
        if ($.gMatch != null) {
            $.gMatch.loadNames();
        }
        WatchUi.requestUpdate();
    }

    function getInitialView() {
        return [new RefView(), new RefDelegate()];
    }
}
