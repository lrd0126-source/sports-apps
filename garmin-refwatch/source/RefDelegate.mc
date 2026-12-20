import Toybox.WatchUi;
import Toybox.Graphics;
import Toybox.System;
import Toybox.Lang;

// Forerunner 265 버튼
//   START : 킥오프 / 지연시간 측정 켜기·끄기 / 휴식 종료 → 후반 시작 / 종료 후 저장
//   UP    : 골 기록   (승부차기: 성공)
//   DOWN  : 카드 기록 (승부차기: 실패)
//   BACK 또는 UP 길게 : 경기 메뉴
class RefDelegate extends WatchUi.BehaviorDelegate {
    function initialize() {
        BehaviorDelegate.initialize();
    }

    // 가민 터치 화면에서는 탭·밀기도 onSelect/onNextPage/onPreviousPage 로 먼저 들어온다.
    // 그래서 이 동작들은 처리하지 않고(false) 넘겨서, 실제 버튼은 onKey, 터치는 onTap/onSwipe 로 구분해 받는다.
    function onSelect() {
        return mainInput();
    }

    function onPreviousPage() {
        return mainInput();
    }

    function onNextPage() {
        return mainInput();
    }

    function onKey(evt) {
        if (mainInput()) { return true; }
        var k = evt.getKey();
        if (k == WatchUi.KEY_ENTER) {
            return startPressed();
        }
        if (k == WatchUi.KEY_UP) {
            return upPressed();
        }
        if (k == WatchUi.KEY_DOWN) {
            return downPressed();
        }
        return false;
    }

    function startPressed() {
        var m = $.gMatch;
        // 킥오프·하프 종료 직후 1.5초 안의 START 는 손가락 중복 입력으로 보고 무시
        if (m.recentlyChanged()) {
            return true;
        }
        if (m.isBreak() && !m.breakOver) {
            m.endBreak();            // 휴식 중 START = 휴식 종료 → 킥오프 대기 화면 (다시 START 로 시작)
        } else if (m.phase == PH_PRE || m.isBreak()) {
            m.kickOff();
        } else if (m.inPlay()) {
            m.toggleStop();
        } else if (m.phase == PH_FT) {
            WatchUi.pushView(new WatchUi.Confirmation("저장하고\n새 경기 준비할까요?"), new ConfirmDelegate(:save), WatchUi.SLIDE_IMMEDIATE);
        }
        WatchUi.requestUpdate();
        return true;
    }

    // 화면 터치는 무시 (실수 방지). 단, 킥오프 전에는 팀 원을 터치해 선축 팀을 고를 수 있음
    function onTap(evt) {
        if (mainInput()) { return true; }
        var m = $.gMatch;
        if (m.phase == PH_PRE) {
            var c = evt.getCoordinates();
            var s = System.getDeviceSettings();
            var t = badgeHit(c[0], c[1], s.screenWidth, s.screenHeight);
            if (t >= 0) {
                m.setKickoff(t == 0);
                WatchUi.requestUpdate();
            }
        }
        return true;
    }

    function onSwipe(evt) {
        if (mainInput()) { return true; }
        return true;
    }

    // UP / DOWN: 경기 중엔 경고·퇴장·골 아이콘 화면, 승부차기 중엔 성공/실패, 킥오프 전엔 설정
    function upPressed() {
        var m = $.gMatch;
        if (m.inPlay()) {
            openEventGrid();
        } else if (m.phase == PH_PSO) {
            m.psoKick(true);
            WatchUi.requestUpdate();
        } else if (m.phase == PH_PRE) {
            openMatchMenu();
        }
        return true;
    }

    function downPressed() {
        var m = $.gMatch;
        if (m.inPlay()) {
            openEventGrid();
        } else if (m.phase == PH_PSO) {
            m.psoKick(false);
            WatchUi.requestUpdate();
        } else if (m.phase == PH_PRE) {
            openMatchMenu();
        }
        return true;
    }

    function onMenu() {
        if (mainInput()) { return true; }
        openMatchMenu();
        return true;
    }

    function onBack() {
        if (mainInput()) { return true; }
        if ($.gMatch.phase == PH_PRE) {
            return false; // 킥오프 전엔 앱 나가기
        }
        openMatchMenu();
        return true;
    }
}

function openMatchMenu() {
    openMatchMenuAt(null);
}

function liveClockText() {
    var m = $.gMatch;
    return "지금 " + fmtMs(m.periodOffsetMs() + m.periodElapsed());
}

// 열린 메뉴의 경기 시간 표시를 지금 시간으로
function updateLiveClock() {
    var items = $.gLiveItems;
    if (items == null) {
        return;
    }
    if (!$.gMatch.inPlay()) {
        $.gLiveItems = null;
        return;
    }
    var t = liveClockText();
    for (var i = 0; i < items.size(); i++) {
        items[i].setSubLabel(t);
    }
}

// focusId: 메뉴를 다시 열 때 커서를 둘 항목 (시간 +1분을 여러 번 누를 수 있게)
function openMatchMenuAt(focusId) {
    var m = $.gMatch;
    var menu = new WatchUi.Menu2({:title => "메뉴"});
    // 뛰다가 BACK/UP/DOWN 이 눌린 뒤 START 를 연타해도 아무 일도 일어나지 않도록 첫 항목은 '닫기'
    if (m.phase != PH_PRE) {
        menu.addItem(new WatchUi.MenuItem("닫기", null, :close, null));
    }
    if (m.phase == PH_PRE) {
        menu.addItem(new WatchUi.MenuItem("킥오프", null, :kick, null));
        menu.addItem(new WatchUi.MenuItem("선축 팀", m.teamName(m.kickoffHome), :kteam, null));
        menu.addItem(new WatchUi.MenuItem("홈 유니폼", m.colorName(true), :hcol, null));
        menu.addItem(new WatchUi.MenuItem("원정 유니폼", m.colorName(false), :acol, null));
        menu.addItem(new WatchUi.MenuItem("홈팀 이름", m.teamName(true), :hname, null));
        menu.addItem(new WatchUi.MenuItem("원정팀 이름", m.teamName(false), :aname, null));
        menu.addItem(new WatchUi.MenuItem("하프 시간", m.halfLenMin.toString() + "분", :half, null));
        menu.addItem(new WatchUi.MenuItem("하프타임 휴식", m.breakMin.toString() + "분", :brk, null));
        menu.addItem(new WatchUi.MenuItem("무승부 시", m.drawModeName(), :draw, null));
        menu.addItem(new WatchUi.MenuItem("연장 시간", m.etLenMin.toString() + "분", :et, null));
        menu.addItem(new WatchUi.MenuItem("홈·원정 서로 바꾸기", m.teamName(false) + " : " + m.teamName(true), :swapteams, null));
        menu.addItem(new WatchUi.MenuItem("홈·원정 색만 바꾸기", m.colorName(false) + " : " + m.colorName(true), :swapcol, null));
        menu.addItem(new WatchUi.ToggleMenuItem("선수 번호 입력", {:enabled => "켜짐", :disabled => "꺼짐"}, :num, m.askNum, null));
        menu.addItem(new WatchUi.MenuItem("지난 경기 기록", null, :hist, null));
        menu.addItem(new WatchUi.MenuItem("앱 종료", null, :exit, null));
    } else if (m.phase == PH_FT) {
        menu.addItem(new WatchUi.MenuItem("저장 후 새 경기", null, :save, null));
        if (m.etOn && !m.etPlayed && !m.psoDone) {
            menu.addItem(new WatchUi.MenuItem("연장전 시작", "2x" + m.etLenMin.toString() + "분", :etstart, null));
        }
        if (m.psoOn && !m.psoDone) {
            menu.addItem(new WatchUi.MenuItem("승부차기", null, :pso, null));
        }
        menu.addItem(new WatchUi.MenuItem("경기 기록", null, :log, null));
        menu.addItem(new WatchUi.MenuItem("마지막 기록 취소", "골 / 카드", :undo, null));
        menu.addItem(new WatchUi.MenuItem("기록 수정", "번호·팀·종류·삭제", :edit, null));
        menu.addItem(new WatchUi.MenuItem("유니폼 색", m.colorName(true) + " : " + m.colorName(false), :colors, null));
        menu.addItem(new WatchUi.MenuItem("지난 경기 기록", null, :hist, null));
        menu.addItem(new WatchUi.MenuItem("경기 삭제", null, :discard, null));
    } else if (m.phase == PH_PSO) {
        menu.addItem(new WatchUi.MenuItem("마지막 킥 취소", null, :psoundo, null));
        menu.addItem(new WatchUi.MenuItem("승부차기 종료", null, :psoend, null));
        menu.addItem(new WatchUi.MenuItem("경기 기록", null, :log, null));
        menu.addItem(new WatchUi.MenuItem("지난 경기 기록", null, :hist, null));
        menu.addItem(new WatchUi.MenuItem("경기 삭제", null, :discard, null));
    } else {
        // 경기 기록을 맨 위(닫기 다음)에: 경기 중 가장 자주 보는 항목
        menu.addItem(new WatchUi.MenuItem("경기 기록", null, :log, null));
        if (m.inPlay()) {
            var label = "전반 종료";
            if (m.phase == PH_H2) { label = "후반 종료"; }
            else if (m.phase == PH_ET1) { label = "연장 전반 종료"; }
            else if (m.phase == PH_ET2) { label = "연장 후반 종료"; }
            menu.addItem(new WatchUi.MenuItem(label, null, :end, null));
            var clock = liveClockText();
            var ip = new WatchUi.MenuItem("경기 시간 +1분", clock, :tplus, null);
            var im = new WatchUi.MenuItem("경기 시간 -1분", clock, :tminus, null);
            menu.addItem(ip);
            menu.addItem(im);
            $.gLiveItems = [ip, im];      // 메뉴가 열려 있는 동안 1초마다 시간 갱신
        } else {
            if (m.breakOver) {
                menu.addItem(new WatchUi.MenuItem(m.phase == PH_HT ? "후반 시작" : "연장 후반 시작", null, :kick, null));
            } else {
                menu.addItem(new WatchUi.MenuItem("휴식 종료", null, :endbreak, null));
            }
        }
        menu.addItem(new WatchUi.MenuItem("마지막 기록 취소", "골 / 카드", :undo, null));
        menu.addItem(new WatchUi.MenuItem("기록 수정", "번호·팀·종류·삭제", :edit, null));
        menu.addItem(new WatchUi.MenuItem("유니폼 색", m.colorName(true) + " : " + m.colorName(false), :colors, null));
        menu.addItem(new WatchUi.MenuItem("지난 경기 기록", null, :hist, null));
        menu.addItem(new WatchUi.MenuItem("경기 삭제", null, :discard, null));
    }
    if (focusId != null) {
        var idx = menu.findItemById(focusId);
        if (idx >= 0) {
            menu.setFocus(idx);
        }
    }
    WatchUi.pushView(menu, new ActionMenuDelegate(), WatchUi.SLIDE_UP);
}

// 설정값 선택 메뉴 (시간, 색상)
function valueMenu(title, key, values, labels, current) {
    var menu = new WatchUi.Menu2({:title => title});
    for (var i = 0; i < values.size(); i++) {
        menu.addItem(new WatchUi.MenuItem(labels[i], values[i] == current ? "선택됨" : null, values[i], null));
    }
    WatchUi.switchToView(menu, new ValueMenuDelegate(key), WatchUi.SLIDE_LEFT);
}

function minuteLabels(values) {
    var out = [];
    for (var i = 0; i < values.size(); i++) {
        out.add(values[i].toString() + "분");
    }
    return out;
}

// 유니폼 색 메뉴: 기본색 10개 + 직접 고르기
function colorMenu(isHome) {
    var m = $.gMatch;
    var cur = m.teamColor(isHome);
    var menu = new WatchUi.Menu2({:title => isHome ? "홈 유니폼" : "원정 유니폼"});
    var custom = m.colorName(isHome).equals(CUSTOM_COLOR_NAME);
    menu.addItem(new WatchUi.MenuItem("직접 고르기", custom ? "선택됨" : "색상환 터치", :custom, null));
    for (var i = 0; i < TEAM_COLORS.size(); i++) {
        menu.addItem(new WatchUi.MenuItem(TEAM_COLOR_NAMES[i], TEAM_COLORS[i] == cur ? "선택됨" : null, TEAM_COLORS[i], null));
    }
    WatchUi.switchToView(menu, new ValueMenuDelegate(isHome ? :hcol : :acol), WatchUi.SLIDE_LEFT);
}

function recordAction(id, num) {
    var m = $.gMatch;
    if (id == :hg) { m.goal(true, num); }
    else if (id == :hog) { m.ownGoal(true, num); }
    else if (id == :aog) { m.ownGoal(false, num); }
    else if (id == :ag) { m.goal(false, num); }
    else if (id == :hy) { m.card(true, false, num); }
    else if (id == :hr) { m.card(true, true, num); }
    else if (id == :ay) { m.card(false, false, num); }
    else if (id == :ar) { m.card(false, true, num); }
    else if (id == :editnum) { m.setEventNum($.gEditIdx, num); }
    WatchUi.requestUpdate();
}

// ---- 기록 수정 ----
var gEditIdx = -1;

// 고칠 기록 목록 (최근 것부터). push: 새로 띄우기 / 아니면 지금 화면(메뉴)을 바꿈
function openEditList(push) {
    var m = $.gMatch;
    var menu = new WatchUi.Menu2({:title => "기록 수정"});
    var idx = m.editableIndices();
    for (var i = 0; i < idx.size(); i++) {
        menu.addItem(new WatchUi.MenuItem(m.eventLabel(idx[i]), null, idx[i], null));
    }
    if (idx.size() == 0) {
        menu.addItem(new WatchUi.MenuItem("기록 없음", null, :none, null));
    }
    if (push) {
        WatchUi.pushView(menu, new EditListDelegate(), WatchUi.SLIDE_LEFT);
    } else {
        WatchUi.switchToView(menu, new EditListDelegate(), WatchUi.SLIDE_LEFT);
    }
}

class EditListDelegate extends WatchUi.Menu2InputDelegate {
    function initialize() {
        Menu2InputDelegate.initialize();
    }

    function onSelect(item) {
        var id = item.getId();
        if (!(id instanceof Number)) {
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            return;
        }
        var m = $.gMatch;
        $.gEditIdx = id;
        var e = m.events[id];
        var home = e["k"].substring(0, 1).equals("H");
        var n = (e["n"] instanceof Number && e["n"] > 0) ? "#" + e["n"].toString() : "번호 없음";
        var am = new WatchUi.Menu2({:title => m.eventLabel(id)});
        am.addItem(new WatchUi.MenuItem("번호 바꾸기", n, :num, null));
        am.addItem(new WatchUi.MenuItem("팀 바꾸기", m.teamName(!home) + " 팀으로", :team, null));
        am.addItem(new WatchUi.MenuItem(m.otherKindName(id) + "(으)로 바꾸기", null, :kind, null));
        am.addItem(new WatchUi.MenuItem("삭제", null, :del, null));
        WatchUi.switchToView(am, new EditActionDelegate(), WatchUi.SLIDE_LEFT);
    }
}

class EditActionDelegate extends WatchUi.Menu2InputDelegate {
    function initialize() {
        Menu2InputDelegate.initialize();
    }

    function onBack() {
        openEditList(false);       // 목록으로 돌아감
    }

    function onSelect(item) {
        var id = item.getId();
        var m = $.gMatch;
        var i = $.gEditIdx;
        if (!m.validEditIdx(i)) {
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            return;
        }
        if (id == :num) {
            var e = m.events[i];
            // 지금 번호는 제목에만 보여주고, 새 번호를 처음부터 입력 (이어 붙지 않게)
            var cur = (e["n"] instanceof Number && e["n"] > 0) ? "지금 #" + e["n"].toString() + " 새 번호" : "새 번호";
            var pad = new NumPadView(cur);
            WatchUi.switchToView(pad, new NumPadDelegate(pad, :editnum), WatchUi.SLIDE_LEFT);
            return;
        }
        if (id == :del) {
            WatchUi.switchToView(new WatchUi.Confirmation(m.eventLabel(i) + "\n지울까요?"), new ConfirmDelegate(:delev), WatchUi.SLIDE_IMMEDIATE);
            return;
        }
        if (id == :team) { m.flipEventTeam(i); }
        else if (id == :kind) { m.flipEventKind(i); }
        openEditList(false);       // 고친 결과를 목록에서 바로 확인
        WatchUi.requestUpdate();
    }
}

class ActionMenuDelegate extends WatchUi.Menu2InputDelegate {
    function initialize() {
        Menu2InputDelegate.initialize();
    }

    // 메뉴를 닫을 때 시간 갱신 중지
    function onBack() {
        $.gLiveItems = null;
        WatchUi.popView(WatchUi.SLIDE_DOWN);
    }

    function onSelect(item) {
        $.gLiveItems = null;           // 어떤 항목이든 고르면 이 메뉴는 닫히거나 다시 만들어짐
        var id = item.getId();
        var m = $.gMatch;

        // 골/카드: 선수 번호 입력
        if (id == :hg || id == :ag || id == :hy || id == :hr || id == :ay || id == :ar) {
            if (m.askNum) {
                var pad = new NumPadView(item.getLabel() + " 등번호");
                WatchUi.switchToView(pad, new NumPadDelegate(pad, id), WatchUi.SLIDE_IMMEDIATE);
            } else {
                WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
                recordAction(id, 0);
            }
            return;
        }

        if (id == :num) {
            m.setSetting(:num, (item as WatchUi.ToggleMenuItem).isEnabled());
            return;
        }
        if (id == :draw) {
            valueMenu("무승부 시", :draw, [0, 1, 2], ["연장 후 승부차기", "바로 승부차기", "종료"], m.drawMode);
            return;
        }
        if (id == :etstart) {
            // 연장전은 동전 던지기를 다시 함 → 선축 팀을 고르고 시작
            var em = new WatchUi.Menu2({:title => "연장 선축 팀"});
            em.addItem(new WatchUi.MenuItem(m.teamName(true), m.colorName(true), :etH, null));
            em.addItem(new WatchUi.MenuItem(m.teamName(false), m.colorName(false), :etA, null));
            WatchUi.switchToView(em, new ActionMenuDelegate(), WatchUi.SLIDE_LEFT);
            return;
        }
        if (id == :half) {
            var v = [10, 15, 20, 25, 30, 35, 40, 45];
            valueMenu("하프 시간", :half, v, minuteLabels(v), m.halfLenMin);
            return;
        }
        if (id == :brk) {
            var v2 = [5, 10, 15, 20];
            valueMenu("하프타임 휴식", :brk, v2, minuteLabels(v2), m.breakMin);
            return;
        }
        if (id == :et) {
            var v3 = [5, 10, 15];
            valueMenu("연장 시간", :et, v3, minuteLabels(v3), m.etLenMin);
            return;
        }
        if (id == :hcol) {
            colorMenu(true);
            return;
        }
        if (id == :acol) {
            colorMenu(false);
            return;
        }
        if (id == :end) {
            WatchUi.switchToView(new WatchUi.Confirmation(item.getLabel() + "?"), new ConfirmDelegate(:end), WatchUi.SLIDE_IMMEDIATE);
            return;
        }
        if (id == :save) {
            WatchUi.switchToView(new WatchUi.Confirmation("저장하고\n새 경기 준비할까요?"), new ConfirmDelegate(:save), WatchUi.SLIDE_IMMEDIATE);
            return;
        }
        if (id == :discard) {
            WatchUi.switchToView(new WatchUi.Confirmation("경기를 삭제할까요?"), new ConfirmDelegate(:discard), WatchUi.SLIDE_IMMEDIATE);
            return;
        }
        if (id == :psoend) {
            WatchUi.switchToView(new WatchUi.Confirmation("승부차기 종료?"), new ConfirmDelegate(:psoend), WatchUi.SLIDE_IMMEDIATE);
            return;
        }
        if (id == :log) {
            openTimeline(m.currentRecord(), true);
            return;
        }
        if (id == :tplus || id == :tminus) {
            m.adjustTime(id == :tplus ? 60000 : -60000);
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            openMatchMenuAt(id);          // 메뉴를 그대로 두어 여러 번 누를 수 있게
            return;
        }
        if (id == :kteam) {
            m.setKickoff(!m.kickoffHome);
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            openMatchMenu();
            return;
        }
        if (id == :hname || id == :aname) {
            var home = (id == :hname);
            var lp = new LetterPadView(home, home ? m.homeName : m.awayName);
            WatchUi.switchToView(lp, new LetterPadDelegate(lp), WatchUi.SLIDE_LEFT);
            return;
        }
        if (id == :hist) {
            openHistoryMenu();
            return;
        }
        if (id == :edit) {
            openEditList(false);
            return;
        }
        if (id == :colors) {
            // 경기 중에도 유니폼 색 고치기 (반대로 넣은 경우 '서로 바꾸기' 한 번이면 됨)
            var cm = new WatchUi.Menu2({:title => "유니폼 색"});
            cm.addItem(new WatchUi.MenuItem("홈·원정 서로 바꾸기", m.colorName(false) + " : " + m.colorName(true), :swapcol, null));
            cm.addItem(new WatchUi.MenuItem("홈 유니폼", m.colorName(true), :hcol, null));
            cm.addItem(new WatchUi.MenuItem("원정 유니폼", m.colorName(false), :acol, null));
            WatchUi.switchToView(cm, new ActionMenuDelegate(), WatchUi.SLIDE_LEFT);
            return;
        }
        if (id == :swapteams) {
            m.swapTeams();
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            WatchUi.requestUpdate();
            return;
        }
        if (id == :swapcol) {
            m.swapColors();
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            WatchUi.requestUpdate();
            return;
        }
        if (id == :pso) {
            var pm = new WatchUi.Menu2({:title => "먼저 차는 팀"});
            pm.addItem(new WatchUi.MenuItem("홈 먼저", m.colorName(true), :psoH, null));
            pm.addItem(new WatchUi.MenuItem("원정 먼저", m.colorName(false), :psoA, null));
            WatchUi.switchToView(pm, new ActionMenuDelegate(), WatchUi.SLIDE_LEFT);
            return;
        }
        if (id == :exit) {
            System.exit();
        }
        if (id == :close) {
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            return;
        }
        // 골/경고/퇴장 기록 지우기: 어떤 기록인지 보여주고 한 번 더 확인
        if (id == :undo) {
            var t = m.undoText();
            if (t == null) {
                WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);      // 지울 기록 없음
            } else {
                WatchUi.switchToView(new WatchUi.Confirmation(t + "\n기록을 지울까요?"), new ConfirmDelegate(:undo), WatchUi.SLIDE_IMMEDIATE);
            }
            return;
        }

        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        if (id == :kick) { m.kickOff(); }
        else if (id == :endbreak) { m.endBreak(); }
        else if (id == :etH) { m.startExtraTime(true); }
        else if (id == :etA) { m.startExtraTime(false); }
        else if (id == :psoundo) { m.psoUndo(); }
        else if (id == :psoH) { m.startPso(true); }
        else if (id == :psoA) { m.startPso(false); }
        WatchUi.requestUpdate();
    }
}

class ValueMenuDelegate extends WatchUi.Menu2InputDelegate {
    var _key;

    function initialize(key) {
        Menu2InputDelegate.initialize();
        _key = key;
    }

    function onSelect(item) {
        var id = item.getId();
        if (id == :custom) {
            var home = (_key == :hcol);
            var v = new ColorWheelView(home, $.gMatch.teamColor(home));
            WatchUi.switchToView(v, new ColorWheelDelegate(v), WatchUi.SLIDE_LEFT);
            return;
        }
        $.gMatch.setSetting(_key, id);
        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        openMatchMenu();
    }
}

// 경기를 끝낸 뒤 새 경기 (설정·팀 이름·색은 그대로, 점수·기록은 0) → 경기 전 화면
function newMatch() {
    $.gMatch = new Match();
}

class ConfirmDelegate extends WatchUi.ConfirmationDelegate {
    var _action;

    function initialize(action) {
        ConfirmationDelegate.initialize();
        _action = action;
    }

    function onResponse(response) {
        if (response != WatchUi.CONFIRM_YES) {
            return true;
        }
        var m = $.gMatch;
        if (_action == :end) {
            m.endPeriod();
        } else if (_action == :psoend) {
            m.endPso();
        } else if (_action == :save) {
            m.finish(true);
            newMatch();              // 앱을 끄지 않고 다음 경기 준비 화면으로
        } else if (_action == :undo) {
            m.undo();
        } else if (_action == :delev) {
            m.deleteEvent($.gEditIdx);
        } else if (_action == :histclear) {
            m.clearHistory();
        } else if (_action == :discard) {
            m.finish(false);
            newMatch();
        }
        WatchUi.requestUpdate();
        return true;
    }
}
