import Toybox.Lang;
import Toybox.System;
import Toybox.Attention;
import Toybox.Application;
import Toybox.ActivityRecording;
import Toybox.Activity;
import Toybox.Position;
import Toybox.Sensor;
import Toybox.Time;

// START 버튼 중복 입력 무시 시간 (상태 전환 직후)
const DEBOUNCE_MS = 1500;
const PRE_ALERT_MS = 3 * 60000;
const BANNER_MS = 3000;            // 경고누적 퇴장 알림을 화면에 띄우는 시간   // 정규 시간 끝나기 몇 분 전에 짧게 알릴지
// 이보다 오래된 저장 경기는 복원하지 않음 (4시간)
const RESTORE_MAX_MS = 4 * 3600 * 1000;

const PH_PRE = 0;
const PH_H1 = 1;
const PH_HT = 2;
const PH_H2 = 3;
const PH_FT = 4;
const PH_ET1 = 5;
const PH_ETB = 6;
const PH_ET2 = 7;
const PH_PSO = 8;

// 유니폼 색상 팔레트
const TEAM_COLOR_NAMES = ["빨강", "파랑", "하늘", "흰색", "검정", "노랑", "초록", "주황", "보라", "분홍"];
const TEAM_COLORS = [0xFF0000, 0x0055FF, 0x55AAFF, 0xFFFFFF, 0x000000, 0xFFFF00, 0x00AA00, 0xFF8800, 0x8800FF, 0xFF66CC];
// 기본 경기 시간: 전반 25분, 후반 25분, 하프타임 10분
const DEFAULT_HALF_MIN = 25;
const DEFAULT_BREAK_MIN = 10;
const DEFAULT_ET_MIN = 10;
const SETTINGS_VERSION = 3;

const HISTORY_MAX = 10;

const CUSTOM_COLOR_NAME = "직접 고른 색";

// 색 밝기 (0~255). 비트 연산 대신 나눗셈 사용
function colorLuma(rgb) {
    var r = rgb / 65536;
    var g = (rgb / 256) % 256;
    var b = rgb % 256;
    return (r * 299 + g * 587 + b * 114) / 1000;
}

class Match {
    // 설정 (워치에 저장됨)
    var halfLenMin = DEFAULT_HALF_MIN;
    var etLenMin = DEFAULT_ET_MIN;
    var breakMin = DEFAULT_BREAK_MIN;
    var homeName as String = "";
    var awayName as String = "";
    var homeColor = 0xFF0000;   // 유니폼 색 (0xRRGGBB)
    var awayColor = 0x0055FF;
    var askNum = true;
    // 무승부일 때: 0 = 연장전 → 승부차기, 1 = 바로 승부차기 (연장 없음), 2 = 그냥 종료
    var drawMode = 0;
    var etOn = true;          // drawMode 0
    var psoOn = true;         // drawMode 0, 1
    var etKickoffHome = null; // 연장 전반 선축 (연장 시작 때 다시 정함)
    var psoAlerted = false;   // 승부차기 승부 결정 알림을 이미 했는지

    // 경기 상태
    var phase = PH_PRE;
    var periodStart = 0;
    var stopAccum = 0;
    var stopStart = null;
    var home = 0;
    var away = 0;
    var events = [];
    var alertReg = false;
    var bannerTeam = "";      // 경고누적 퇴장 알림 (화면 가운데 3초)
    var bannerNum = 0;
    var bannerUntil = 0;
    var beepsLeft = 0;       // 시간 종료 알림음 남은 횟수 (tick 마다 이어서 울림)
    var nextBeepAt = 0;
    var alertPre = false;    // 종료 3분 전 알림 (추가시간 받으러 가기)
    var alertAddAt = 0;      // 마지막으로 '추가시간 끝' 알림을 준 시점의 추가시간(ms)
    var alertBreak = false;
    var breakOver = false;   // 휴식이 끝나 다음 하프 킥오프 대기 중 (START 로 시작)
    var etPlayed = false;

    // 승부차기
    var psoH = [];
    var psoA = [];
    var psoFirstHome = true;

    // 선축 팀 (전반 킥오프). 후반은 규칙대로 반대 팀
    var kickoffHome = true;
    var psoDone = false;

    var session = null;
    var lastTransition = null;   // 마지막 상태 전환 시각 (getTimer)
    var restored = false;

    function initialize() {
        migrateSettings();
        halfLenMin = loadNum("halfLen", DEFAULT_HALF_MIN, 1, 60);
        etLenMin = loadNum("etLen", DEFAULT_ET_MIN, 1, 30);
        breakMin = loadNum("breakLen", DEFAULT_BREAK_MIN, 1, 60);
        homeColor = loadColor("homeRgb", "homeColor", TEAM_COLORS[0]);
        awayColor = loadColor("awayRgb", "awayColor", TEAM_COLORS[1]);
        var a = Application.Storage.getValue("askNum");
        askNum = (a instanceof Boolean) ? a : true;
        var dm = Application.Storage.getValue("drawMode");
        if (!(dm instanceof Number) || dm < 0 || dm > 2) {
            var eo = Application.Storage.getValue("etOn");      // 예전 '연장전 사용/안 함' 설정
            dm = (eo instanceof Boolean && !eo) ? 1 : 0;
        }
        setDrawMode(dm);
        loadNames();
        restoreState();
    }

    // 저장값이 깨졌거나 범위를 벗어나면 기본값 사용
    function loadNum(key, def, lo, hi) {
        var v = Application.Storage.getValue(key);
        if (!(v instanceof Number) || v < lo || v > hi) {
            return def;
        }
        return v;
    }

    // 설정 버전별 기본값 변경을 한 번씩만 적용 (그 뒤 사용자가 바꾼 값은 유지)
    //   v2: 전반·후반 25분, 하프타임 10분     v3: 연장전 10분
    function migrateSettings() {
        var ver = Application.Storage.getValue("settingsVer");
        var v = (ver instanceof Number) ? (ver as Number) : 1;
        if (v >= SETTINGS_VERSION) {
            return;
        }
        try {
            if (v < 2) {
                Application.Storage.setValue("halfLen", DEFAULT_HALF_MIN);
                Application.Storage.setValue("breakLen", DEFAULT_BREAK_MIN);
            }
            if (v < 3) {
                Application.Storage.setValue("etLen", DEFAULT_ET_MIN);
            }
            Application.Storage.setValue("settingsVer", SETTINGS_VERSION);
        } catch (e) {
        }
    }

    // 유니폼 색: 새 형식(RGB) → 없으면 예전 형식(기본색 번호) → 없으면 기본값
    function loadColor(key, oldKey, def) {
        var v = Application.Storage.getValue(key);
        if (v instanceof Number && v >= 0 && v <= 0xFFFFFF) {
            return v as Number;
        }
        var old = Application.Storage.getValue(oldKey);
        if (old instanceof Number && old >= 0 && old < TEAM_COLORS.size()) {
            return TEAM_COLORS[old as Number];
        }
        return def;
    }

    function markTransition() {
        lastTransition = now();
        restored = false;
    }

    // 상태 전환 직후 START 중복 입력인지 (타이머 랩어라운드에도 안전)
    function recentlyChanged() {
        if (lastTransition == null) {
            return false;
        }
        var d = now() - lastTransition;
        return d >= 0 && d < DEBOUNCE_MS;
    }

    function setSetting(key, val) {
        if (key == :half) { halfLenMin = val; Application.Storage.setValue("halfLen", val); }
        else if (key == :et) { etLenMin = val; Application.Storage.setValue("etLen", val); }
        else if (key == :brk) { breakMin = val; Application.Storage.setValue("breakLen", val); }
        else if (key == :hcol) { homeColor = val; Application.Storage.setValue("homeRgb", val); }
        else if (key == :acol) { awayColor = val; Application.Storage.setValue("awayRgb", val); }
        else if (key == :num) { askNum = val; Application.Storage.setValue("askNum", val); }
        else if (key == :draw) { setDrawMode(val); Application.Storage.setValue("drawMode", val); }
    }

    function setDrawMode(v) {
        drawMode = v;
        etOn = (v == 0);
        psoOn = (v != 2);
    }

    function drawModeName() {
        if (drawMode == 1) { return "바로 승부차기"; }
        if (drawMode == 2) { return "종료"; }
        return "연장 후 승부차기";
    }

    // ---- 팀 이름: 워치(알파벳 키보드) 또는 폰(Garmin Connect 앱 설정)에서 입력. 비어 있으면 홈/원정 ----
    function readName(key) {
        var v = null;
        try {
            v = Application.Properties.getValue(key);
        } catch (e) {
            v = null;
        }
        if (!(v instanceof String)) {
            return "";
        }
        var s = v as String;
        if (s.length() > 12) {
            s = s.substring(0, 12) as String;
        }
        return s;
    }

    function loadNames() {
        homeName = readName("homeName");
        awayName = readName("awayName");
    }

    function setTeamName(isHome, name) {
        if (isHome) {
            homeName = name;
        } else {
            awayName = name;
        }
        try {
            Application.Properties.setValue(isHome ? "homeName" : "awayName", name);
        } catch (e) {
        }
    }

    function hasNames() {
        return !homeName.equals("") || !awayName.equals("");
    }

    function teamName(isHome) {
        var n = isHome ? homeName : awayName;
        if (n.equals("")) {
            return isHome ? "홈" : "원정";
        }
        return n;
    }

    function shortName(isHome, max) {
        var n = teamName(isHome);
        if (n.length() > max) {
            return n.substring(0, max) as String;
        }
        return n;
    }

    function teamColor(isHome) {
        return isHome ? homeColor : awayColor;
    }

    // 킥오프 전: 홈 ↔ 원정 통째로 맞바꾸기 (이름·유니폼 색, 선축은 같은 팀이 그대로)
    function swapTeams() {
        if (phase != PH_PRE) {
            return;
        }
        var hn = homeName;
        setTeamName(true, awayName);
        setTeamName(false, hn);
        swapColors();
        kickoffHome = !kickoffHome;
    }

    // 홈·원정 유니폼 색 맞바꾸기 (경기 중 반대로 넣었을 때)
    function swapColors() {
        var h = homeColor;
        setSetting(:hcol, awayColor);
        setSetting(:acol, h);
    }

    function colorName(isHome) {
        var c = teamColor(isHome);
        for (var i = 0; i < TEAM_COLORS.size(); i++) {
            if (TEAM_COLORS[i] == c) {
                return TEAM_COLOR_NAMES[i];
            }
        }
        return CUSTOM_COLOR_NAME;
    }

    function now() {
        return System.getTimer();
    }

    function inPlay() {
        return phase == PH_H1 || phase == PH_H2 || phase == PH_ET1 || phase == PH_ET2;
    }

    function isBreak() {
        return phase == PH_HT || phase == PH_ETB;
    }

    function periodLenMs() {
        if (phase == PH_ET1 || phase == PH_ET2) {
            return etLenMin * 60000;
        }
        return halfLenMin * 60000;
    }

    function periodOffsetMs() {
        if (phase == PH_H2) { return halfLenMin * 60000; }
        if (phase == PH_ET1) { return 2 * halfLenMin * 60000; }
        if (phase == PH_ET2) { return (2 * halfLenMin + etLenMin) * 60000; }
        return 0;
    }

    function periodElapsed() {
        return now() - periodStart;
    }

    function isStopped() {
        return stopStart != null;
    }

    function stoppageMs() {
        var s = stopAccum;
        if (stopStart != null) {
            s += now() - stopStart;
        }
        return s;
    }

    function phaseLabel() {
        // 화면 맨 위(원이 좁은 곳)에 들어가도록 짧게
        if (phase == PH_PRE) { return "2x" + halfLenMin.toString() + "분"; }
        if (phase == PH_H1) { return "전반전"; }
        if (phase == PH_HT) { return breakOver ? "후반 대기" : "하프타임"; }
        if (phase == PH_H2) { return "후반전"; }
        if (phase == PH_ET1) { return "연장 전반"; }
        if (phase == PH_ETB) { return "연장 대기"; }
        if (phase == PH_ET2) { return "연장 후반"; }
        if (phase == PH_PSO) { return "승부차기"; }
        return "경기 종료";
    }

    // 자리가 좁을 때 쓰는 짧은 상태 글자
    function shortPhaseLabel() {
        if (phase == PH_PRE) { return halfLenMin.toString() + "분"; }
        if (phase == PH_H1) { return "전반"; }
        if (phase == PH_HT) { return breakOver ? "대기" : "휴식"; }
        if (phase == PH_H2) { return "후반"; }
        if (phase == PH_ET1) { return "연장1"; }
        if (phase == PH_ETB) { return "대기"; }
        if (phase == PH_ET2) { return "연장2"; }
        if (phase == PH_PSO) { return "PK"; }
        return "종료";
    }

    // 23' 또는 45+2' 형식
    function minuteLabel() {
        if (!inPlay()) {
            return "--";
        }
        var off = periodOffsetMs() / 60000;
        var len = periodLenMs() / 60000;
        var mm = periodElapsed() / 60000 + 1;
        if (mm > len) {
            return (off + len).toString() + "+" + (mm - len).toString() + "'";
        }
        return (off + mm).toString() + "'";
    }

    function addEvent(kind, text, num) {
        var t = text;
        if (num > 0) {
            t += " #" + num.toString();
        }
        events.add({"k" => kind, "m" => minuteLabel(), "t" => t, "n" => num});
    }

    // 방금 추가한 기록에 현재 점수 표시 (타임라인에서 "(2-0)" 으로 보임)
    function tagScore() {
        events[events.size() - 1]["s"] = home.toString() + "-" + away.toString();
    }

    function countKind(kind) {
        var c = 0;
        for (var i = 0; i < events.size(); i++) {
            if (events[i]["k"].equals(kind)) {
                c++;
            }
        }
        return c;
    }

    // ---- 선축 ----

    function setKickoff(home) {
        if (phase == PH_PRE) {
            kickoffHome = home;
        }
    }

    // 이번(또는 바로 다음) 기간에 킥오프하는 팀. 홈이면 true, 원정이면 false, 해당 없으면 null
    function periodKickoffHome() {
        if (phase == PH_PRE || phase == PH_H1) {
            return kickoffHome;
        }
        if (phase == PH_HT || phase == PH_H2) {
            return !kickoffHome;
        }
        // 연장전은 동전 던지기를 다시 하므로 연장 시작 때 정한 팀 (예전 저장 데이터엔 없음 → 전반 선축 팀)
        var ek = (etKickoffHome instanceof Boolean) ? etKickoffHome : kickoffHome;
        if (phase == PH_ET1) {
            return ek;
        }
        if (phase == PH_ETB || phase == PH_ET2) {
            return !ek;
        }
        return null;
    }

    // ---- 경기 진행 ----

    function kickOff() {
        var label;
        if (phase == PH_PRE) {
            startRecording();
            phase = PH_H1;
            label = "킥오프";
        } else if (phase == PH_HT && breakOver) {
            phase = PH_H2;
            label = "후반 시작";
        } else if (phase == PH_FT && etOn && !etPlayed && !psoDone && etKickoffHome != null) {
            phase = PH_ET1;
            etPlayed = true;
            label = "연장 전반 시작";
        } else if (phase == PH_ETB && breakOver) {
            phase = PH_ET2;
            label = "연장 후반 시작";
        } else {
            return;
        }
        // 시계를 먼저 0으로 맞춘 뒤 기록해야 분 표시가 맞음 (1', 46', 91', 106')
        periodStart = now();
        stopAccum = 0;
        stopStart = null;
        alertReg = false;
        alertPre = false;
        alertAddAt = 0;
        addEvent("P", label + " (" + teamName(periodKickoffHome()) + ")", 0);
        markTransition();
        buzz(1);
        saveState();
    }

    // 경기 시간 보정 (킥오프 버튼을 늦게 누른 경우 등). ms 만큼 경기 시계를 앞/뒤로. 0 아래로는 안 내려감
    function adjustTime(ms) {
        if (!inPlay()) {
            return;
        }
        var el = periodElapsed();
        if (el + ms < 0) {
            ms = -el;
        }
        if (ms == 0) {
            return;
        }
        periodStart -= ms;
        // 알림 다시 계산: 정규시간 전으로 돌아가면 다시 울리도록
        var len = periodLenMs();
        if (el + ms < len) {
            alertReg = false;
        }
        if (el + ms < len - PRE_ALERT_MS) {
            alertPre = false;
        }
        if (el + ms < len + stoppageMs()) {
            alertAddAt = 0;
        }
        buzz(0);
        saveState();
    }

    function toggleStop() {
        if (!inPlay()) {
            return;
        }
        if (stopStart == null) {
            stopStart = now();
        } else {
            stopAccum += now() - stopStart;
            stopStart = null;
            // 이미 추가시간 끝을 지난 상태에서 지연이 끝나면 바로 알림이 울리지 않게 함
            // (알림은 경기가 흐르다가 추가시간 끝을 '넘어서는' 순간에만)
            var add = stoppageMs();
            if (alertReg && periodElapsed() >= periodLenMs() + add && add > alertAddAt) {
                alertAddAt = add;
            }
        }
        buzz(0);
        saveState();
    }

    function endPeriod() {
        if (!inPlay()) {
            return;
        }
        if (stopStart != null) {
            stopAccum += now() - stopStart;
            stopStart = null;
        }
        if (phase == PH_H1) {
            addEvent("P", "전반 종료", 0);
            tagScore();
            phase = PH_HT;
            startBreak();
        } else if (phase == PH_H2) {
            addEvent("P", "후반 종료", 0);
            tagScore();
            phase = PH_FT;
        } else if (phase == PH_ET1) {
            addEvent("P", "연장 전반 종료", 0);
            tagScore();
            phase = PH_ETB;
            startBreak();
        } else if (phase == PH_ET2) {
            addEvent("P", "연장 후반 종료", 0);
            tagScore();
            phase = PH_FT;
        }
        markTransition();
        // 심판이 직접 메뉴에서 누른 종료라 소리·진동 없음 (시간 알림은 tick 에서만)
        saveState();
    }

    function startBreak() {
        periodStart = now();
        alertBreak = false;
        breakOver = (phase == PH_ETB);   // 연장 사이엔 정해진 휴식이 없어 바로 킥오프 대기
    }

    // 휴식 끝 (시간이 다 됐거나 심판이 '휴식 종료'). 바로 시작하지 않고 킥오프 대기 화면으로
    function endBreak() {
        if (!isBreak() || breakOver) {
            return;
        }
        breakOver = true;
        alertBreak = true;
        markTransition();
        saveState();
    }

    // 다음 하프가 시작될 때의 경기 시계 (후반 = 25:00 등)
    function nextPeriodOffsetMs() {
        if (phase == PH_HT) { return halfLenMin * 60000; }
        if (phase == PH_ETB) { return (2 * halfLenMin + etLenMin) * 60000; }
        return 0;
    }

    // 자책골: benefitHome = 점수를 얻는 팀. num = 자책한 상대 팀 선수 번호
    function ownGoal(benefitHome, num) {
        if (benefitHome) {
            home++;
        } else {
            away++;
        }
        addEvent(benefitHome ? "HG" : "AG", "자책골 " + teamName(benefitHome), num);
        events[events.size() - 1]["og"] = true;
        buzz(0);
        saveState();
    }

    function goal(isHome, num) {
        if (isHome) {
            home++;
            addEvent("HG", "골 " + teamName(true), num);
        } else {
            away++;
            addEvent("AG", "골 " + teamName(false), num);
        }
        buzz(0);
        saveState();
    }

    function hasCard(kind, num) {
        for (var i = 0; i < events.size(); i++) {
            if (events[i]["k"].equals(kind) && events[i]["n"] == num) {
                return true;
            }
        }
        return false;
    }

    // 같은 번호 선수가 경고 2장이면 자동 퇴장 (이미 퇴장한 선수는 중복 퇴장 없음)
    function card(isHome, isRed, num) {
        var t = teamName(isHome);
        var pre = isHome ? "H" : "A";
        if (isRed) {
            addEvent(pre + "R", "퇴장 " + t, num);
            buzz(2);
            saveState();
            return;
        }
        var second = num > 0 && hasCard(pre + "Y", num) && !hasCard(pre + "R", num);
        addEvent(pre + "Y", "경고 " + t, num);
        if (second) {
            addEvent(pre + "R", "경고누적 퇴장 " + t, num);
            events[events.size() - 1]["auto"] = true;
            // 화면에 3초 크게 알리고 삐 2번
            bannerTeam = t;
            bannerNum = num;
            bannerUntil = System.getTimer() + BANNER_MS;
            beepsLeft = PRE_BEEPS;
            nextBeepAt = 0;
            playBeeps();
            buzz(2);
        } else {
            buzz(0);
        }
        saveState();
    }

    function removeLast() {
        for (var i = events.size() - 1; i >= 0; i--) {
            var e = events[i];
            var k = e["k"];
            if (!k.equals("P")) {
                if (k.equals("HG")) { home--; }
                if (k.equals("AG")) { away--; }
                var rest = events.slice(0, i);
                if (i + 1 < events.size()) {
                    rest.addAll(events.slice(i + 1, null));
                }
                events = rest;
                return e;
            }
        }
        return null;
    }

    function bannerOn() {
        return bannerUntil != 0 && System.getTimer() - bannerUntil < 0;
    }

    // ---- 기록 수정 (아무 골·카드나 번호·팀·종류 바꾸기, 삭제) ----
    // 경고누적 퇴장은 직접 고치지 않고, 고친 뒤 경고 기록으로 다시 계산함

    // 고칠 수 있는 기록의 위치 (최근 것부터)
    function editableIndices() {
        var out = [];
        for (var i = events.size() - 1; i >= 0; i--) {
            var e = events[i];
            if (!e["k"].equals("P") && e["auto"] != true) {
                out.add(i);
            }
        }
        return out;
    }

    function eventLabel(i) {
        var e = events[i];
        return e["m"] + " " + e["t"];
    }

    function validEditIdx(i) {
        return i instanceof Number && i >= 0 && i < events.size()
            && !events[i]["k"].equals("P") && events[i]["auto"] != true;
    }

    function deleteEvent(i) {
        if (!validEditIdx(i)) {
            return;
        }
        var rest = events.slice(0, i);
        if (i + 1 < events.size()) {
            rest.addAll(events.slice(i + 1, null));
        }
        events = rest;
        normalizeEvents();
    }

    function setEventNum(i, num) {
        if (!validEditIdx(i)) {
            return;
        }
        events[i]["n"] = num;
        normalizeEvents();
    }

    // 홈 ↔ 원정
    function flipEventTeam(i) {
        if (!validEditIdx(i)) {
            return;
        }
        var k = events[i]["k"];
        events[i]["k"] = (k.substring(0, 1).equals("H") ? "A" : "H") + k.substring(1, 2);
        normalizeEvents();
    }

    // 경고 ↔ 퇴장, 골 ↔ 자책골
    function flipEventKind(i) {
        if (!validEditIdx(i)) {
            return;
        }
        var e = events[i];
        var side = e["k"].substring(0, 1);
        var t = e["k"].substring(1, 2);
        if (t.equals("Y")) {
            e["k"] = side + "R";
        } else if (t.equals("R")) {
            e["k"] = side + "Y";
        } else {
            if (e["og"] == true) {
                e.remove("og");
            } else {
                e["og"] = true;
            }
        }
        normalizeEvents();
    }

    // 이 기록을 바꾸면 바뀔 종류 이름 (메뉴에 보여줌)
    function otherKindName(i) {
        var e = events[i];
        var t = e["k"].substring(1, 2);
        if (t.equals("Y")) { return "퇴장"; }
        if (t.equals("R")) { return "경고"; }
        return e["og"] == true ? "골" : "자책골";
    }

    // 골·카드 하나: 글자 다시 쓰고 out 에 넣음. 같은 선수 두 번째 경고면 자동 퇴장도 넣음
    function normalizeOne(e, out, yellows, reds) {
        var k = e["k"];
        var home = k.substring(0, 1).equals("H");
        var t = k.substring(1, 2);
        var num = (e["n"] instanceof Number) ? e["n"] : 0;
        var text;
        if (t.equals("G")) {
            text = (e["og"] == true ? "자책골 " : "골 ") + teamName(home);
        } else if (t.equals("Y")) {
            text = "경고 " + teamName(home);
        } else {
            text = "퇴장 " + teamName(home);
        }
        if (num > 0) {
            text += " #" + num.toString();
        }
        e["t"] = text;
        out.add(e);
        if (num <= 0) {
            return;
        }
        var key = k.substring(0, 1) + num.toString();
        if (t.equals("R")) {
            reds[key] = true;
        } else if (t.equals("Y")) {
            var c = 1;
            if (yellows[key] instanceof Number) {
                c = (yellows[key] as Number) + 1;
            }
            yellows[key] = c;
            if (c == 2 && reds[key] == null) {
                reds[key] = true;
                var auto = "경고누적 퇴장 " + teamName(home) + " #" + num.toString();
                out.add({"k" => k.substring(0, 1) + "R", "m" => e["m"], "t" => auto, "n" => num, "auto" => true});
            }
        }
    }

    // 고친 뒤 정리: 글자 다시 쓰기, 경고누적 퇴장 다시 계산, 점수·하프 종료 점수 다시 계산
    function normalizeEvents() {
        var out = [];
        var yellows = {};
        var reds = {};
        for (var i = 0; i < events.size(); i++) {
            var e = events[i];
            var k = e["k"];
            if (k.equals("P")) {
                out.add(e);
            } else if (e["auto"] != true) {        // 경고누적 퇴장은 아래에서 다시 만듦
                normalizeOne(e, out, yellows, reds);
            }
        }
        events = out;
        // 점수와 하프 종료 줄의 "(2-1)" 다시 계산
        var h = 0;
        var a = 0;
        for (var j = 0; j < events.size(); j++) {
            var kk = events[j]["k"];
            if (kk.equals("HG")) { h++; }
            else if (kk.equals("AG")) { a++; }
            else if (kk.equals("P") && events[j]["s"] instanceof String) {
                events[j]["s"] = h.toString() + "-" + a.toString();
            }
        }
        home = h;
        away = a;
        buzz(0);
        saveState();
    }

    // 취소될 기록 설명 (확인창에 보여줌). 없으면 null
    function undoText() {
        for (var i = events.size() - 1; i >= 0; i--) {
            var e = events[i];
            if (!e["k"].equals("P")) {
                var t = e["m"] + " " + e["t"];
                if (e["auto"] == true) {
                    t = e["m"] + " " + "경고+" + e["t"];   // 경고누적 퇴장은 경고와 함께 지워짐
                }
                return t;
            }
        }
        return null;
    }

    // 마지막 골/카드 취소 (경고누적 퇴장이면 경고까지 함께)
    function undo() {
        var r = removeLast();
        if (r == null) {
            return false;
        }
        if (r["auto"] == true) {
            removeLast();
        }
        buzz(0);
        saveState();
        return true;
    }

    // ---- 승부차기 ----

    // 연장전 시작: 선축 팀을 정하고 바로 연장 전반 시작
    function startExtraTime(kickHome) {
        if (phase != PH_FT || !etOn || etPlayed || psoDone) {
            return;
        }
        etKickoffHome = kickHome;
        kickOff();
    }

    function startPso(firstHome) {
        if (phase != PH_FT || psoDone || !psoOn) {
            return;
        }
        phase = PH_PSO;
        psoAlerted = false;
        psoFirstHome = firstHome;
        psoH = [];
        psoA = [];
        addEvent("P", "승부차기 시작", 0);
        markTransition();
        buzz(1);
        saveState();
    }

    function psoNextHome() {
        if (psoH.size() == psoA.size()) {
            return psoFirstHome;
        }
        return !psoFirstHome;
    }

    function psoKick(scored) {
        if (phase != PH_PSO) {
            return;
        }
        if (psoNextHome()) {
            psoH.add(scored);
        } else {
            psoA.add(scored);
        }
        if (!psoAlerted && psoWinner() != 0) {
            psoAlerted = true;
            timeAlert();          // 승부가 났음: 강한 진동 + 소리
        } else {
            buzz(scored ? 0 : 1);
        }
        saveState();
    }

    // 승부차기 승부가 났는지: 0 = 아직, 1 = 홈 승, 2 = 원정 승
    //  처음 5번씩: 남은 킥을 다 넣어도 따라잡을 수 없으면 결정
    //  그 뒤(서든데스): 두 팀이 같은 횟수를 찼고 골 수가 다르면 결정
    function psoWinner() {
        var nh = psoH.size();
        var na = psoA.size();
        var gh = psoGoals(psoH);
        var ga = psoGoals(psoA);
        if (nh <= 5 && na <= 5) {
            var leftH = 5 - nh;
            var leftA = 5 - na;
            if (gh > ga + leftA) { return 1; }
            if (ga > gh + leftH) { return 2; }
            return 0;
        }
        if (nh == na && gh != ga) {
            return gh > ga ? 1 : 2;
        }
        return 0;
    }

    function psoUndo() {
        if (psoH.size() + psoA.size() == 0) {
            return;
        }
        var lastHome = (psoH.size() == psoA.size()) ? !psoFirstHome : psoFirstHome;
        if (lastHome) {
            psoH = psoH.slice(0, psoH.size() - 1);
        } else {
            psoA = psoA.slice(0, psoA.size() - 1);
        }
        if (psoWinner() == 0) {
            psoAlerted = false;       // 취소해서 다시 미정이면 다음 결정 때 또 알림
        }
        buzz(0);
        saveState();
    }

    function psoGoals(arr) {
        var c = 0;
        for (var i = 0; i < arr.size(); i++) {
            if (arr[i]) {
                c++;
            }
        }
        return c;
    }

    function endPso() {
        if (phase != PH_PSO) {
            return;
        }
        phase = PH_FT;
        addEvent("P", "승부차기 " + psoGoals(psoH).toString() + "-" + psoGoals(psoA).toString(), 0);
        tagScore();
        psoDone = true;
        markTransition();        // 직접 누른 종료라 소리·진동 없음
        saveState();
    }

    // 0.5초마다 호출. 시간은 tick 횟수가 아니라 getTimer 차이로 계산하므로
    // tick 이 늦거나 빠져도(화면 꺼짐, CPU 부하) 시계는 정확하고, 알림은 다음 tick 에 울림
    function tick() {
        playBeeps();
        if (inPlay()) {
            var el = periodElapsed();
            // 정규 시간 끝나기 3분 전: 짧은 진동 2번 (추가시간 받으러 가기). 하프가 3분보다 길 때만
            var len = periodLenMs();
            if (!alertPre && len > PRE_ALERT_MS && el >= len - PRE_ALERT_MS && el < len) {
                alertPre = true;
                beepsLeft = PRE_BEEPS;      // 삐 2번 (종료 때는 4번)
                nextBeepAt = 0;
                playBeeps();
                buzz(4);
                saveState();
            }
            if (!alertReg && el >= periodLenMs()) {
                alertReg = true;
                timeAlert();
                saveState();
            }
            var add = stoppageMs();
            // 추가시간 중에 지연이 더 생기면 늘어난 추가시간 끝에서 다시 알림
            if (alertReg && add > alertAddAt && !isStopped() && el >= periodLenMs() + add) {
                alertAddAt = add;
                timeAlert();
                saveState();
            }
        } else if (phase == PH_HT && !alertBreak && periodElapsed() >= breakMin * 60000) {
            alertBreak = true;
            breakOver = true;
            // 휴식 끝은 알림 없이 조용히 킥오프 대기 화면으로만
            saveState();
        }
    }

    // ---- 경기 상태 저장/복원 (앱 강제 종료·재부팅 대비) ----

    function saveState() {
        if (phase == PH_PRE) {
            return;
        }
        var st = {
            "v" => 1,
            "ph" => phase, "ps" => periodStart, "sa" => stopAccum,
            "sr" => stopStart != null, "ss" => (stopStart == null) ? 0 : stopStart,
            "h" => home, "a" => away, "ev" => events,
            "ar" => alertReg, "ap" => alertPre, "aa" => alertAddAt, "ab" => alertBreak, "bo" => breakOver, "et" => etPlayed,
            "pH" => psoH, "pA" => psoA, "pf" => psoFirstHome, "pd" => psoDone, "kh" => kickoffHome,
            "ek" => (etKickoffHome == null) ? 0 : (etKickoffHome ? 1 : 2), "pa" => psoAlerted,
            "t" => now(), "w" => Time.now().value()
        };
        try {
            Application.Storage.setValue("match", st);
        } catch (e) {
            // 저장 공간 부족 등: 경기 진행에는 영향 없음
        }
    }

    function clearState() {
        try {
            Application.Storage.deleteValue("match");
        } catch (e) {
        }
    }

    // ---- 저장 데이터 검증 ----
    // 가민에서 null 연산, 배열 범위 초과, 타입 오류는 try/catch 로 잡히지 않고 앱이 죽는다.
    // 손상된 저장 데이터를 그대로 쓰면 앱을 켤 때마다 죽으므로, 쓰기 전에 모든 값을 검사한다.
    function allNumbers(st, keys) {
        for (var i = 0; i < keys.size(); i++) {
            if (!(st[keys[i]] instanceof Number)) {
                return false;
            }
        }
        return true;
    }

    function allBooleans(st, keys) {
        for (var i = 0; i < keys.size(); i++) {
            if (!(st[keys[i]] instanceof Boolean)) {
                return false;
            }
        }
        return true;
    }

    function boolArray(a) {
        if (!(a instanceof Array)) {
            return false;
        }
        for (var i = 0; i < a.size(); i++) {
            if (!(a[i] instanceof Boolean)) {
                return false;
            }
        }
        return true;
    }

    function validEvents(ev) {
        if (!(ev instanceof Array)) {
            return false;
        }
        for (var i = 0; i < ev.size(); i++) {
            var e = ev[i];
            if (!(e instanceof Dictionary)) {
                return false;
            }
            if (!(e["k"] instanceof String) || !(e["m"] instanceof String) || !(e["t"] instanceof String)
                || !(e["n"] instanceof Number)) {
                return false;
            }
        }
        return true;
    }

    function validState(st) {
        if (!(st instanceof Dictionary)) {
            return false;
        }
        if (!(st["v"] instanceof Number) || st["v"] != 1) {
            return false;
        }
        if (!allNumbers(st, ["ph", "ps", "sa", "ss", "h", "a", "aa", "t", "w"])) {
            return false;
        }
        if (!allBooleans(st, ["sr", "ar", "ab", "et", "pf", "pd"])) {
            return false;
        }
        if (st["ph"] < PH_H1 || st["ph"] > PH_PSO || st["sa"] < 0 || st["aa"] < 0) {
            return false;
        }
        if (!validEvents(st["ev"]) || !boolArray(st["pH"]) || !boolArray(st["pA"])) {
            return false;
        }
        var d = st["pH"].size() - st["pA"].size();
        return d >= -1 && d <= 1;
    }

    function restoreState() {
        var st = null;
        try {
            st = Application.Storage.getValue("match");
        } catch (e) {
            st = null;
        }
        if (st == null) {
            return;
        }
        if (!validState(st)) {
            clearState();          // 손상 데이터는 버리고 새 경기로 시작
            return;
        }
        // 검증을 통과했으므로 Dictionary 로 확정 (컴파일러 타입 검사용)
        var d = st as Dictionary;
        var nowT = now();
        // 같은 부팅이면 getTimer 차이가 정확한 경과시간 (32비트 랩어라운드에도 안전)
        var sinceT = nowT - d["t"];
        // 벽시계 경과(초). 곱하기 전에 범위를 제한해서 32비트 오버플로 방지
        var wallS = Time.now().value() - d["w"];
        if (wallS > 1000000) { wallS = 1000000; }
        if (wallS < -1000000) { wallS = -1000000; }
        var wallMs = wallS * 1000;
        // 재부팅이면 새 업타임은 실제 경과보다 항상 짧다 → sinceT 가 벽시계 경과(-3초 오차)보다 작으면 재부팅으로 판단.
        // 벽시계가 뒤로 바뀐 경우(wallMs < 0)도 같은 부팅으로 처리되어 타이머 값을 그대로 씀.
        var sameBoot = sinceT >= 0 && sinceT >= wallMs - 3000;
        var gone = sameBoot ? sinceT : wallMs;
        if (gone < 0) {
            gone = 0;
        }
        if (gone > RESTORE_MAX_MS) {
            clearState();
            return;
        }
        // 저장 당시 타이머 기준 값을 현재 타이머 기준으로 옮김
        var shift = sameBoot ? 0 : (sinceT - gone);
        phase = d["ph"];
        periodStart = d["ps"] + shift;
        stopAccum = d["sa"];
        stopStart = d["sr"] ? (d["ss"] + shift) : null;
        events = d["ev"];
        home = countKind("HG");     // 점수는 기록에서 다시 계산 (저장값 불일치 방지)
        away = countKind("AG");
        alertReg = d["ar"];
        alertPre = (d["ap"] instanceof Boolean) ? d["ap"] : alertReg;   // 예전 저장 데이터엔 없음
        alertAddAt = d["aa"];
        alertBreak = d["ab"];
        // 예전 저장 데이터엔 없음: 휴식 알림이 이미 울렸으면 끝난 것으로
        breakOver = (d["bo"] instanceof Boolean) ? d["bo"] : (phase == PH_ETB || alertBreak);
        etPlayed = d["et"];
        psoH = d["pH"];
        psoA = d["pA"];
        psoFirstHome = d["pf"];
        kickoffHome = (d["kh"] instanceof Boolean) ? d["kh"] : true;   // 예전 저장 데이터엔 없음
        psoDone = d["pd"];
        var ek = d["ek"];
        etKickoffHome = (ek instanceof Number && ek == 1) ? true : ((ek instanceof Number && ek == 2) ? false : null);
        psoAlerted = (d["pa"] instanceof Boolean) ? d["pa"] : (psoWinner() != 0);
        restored = true;
        startRecording();       // 활동 기록은 새 세션으로 이어서 기록
        buzz(1);
        saveState();
    }

    // ---- 활동 기록 (심박, GPS, 거리 -> Garmin Connect) ----

    function startRecording() {
        if (!(Toybox has :ActivityRecording)) {
            return;
        }
        try {
            Sensor.setEnabledSensors([Sensor.SENSOR_HEARTRATE]);
            Position.enableLocationEvents(Position.LOCATION_CONTINUOUS, method(:onPosition));
            session = ActivityRecording.createSession({
                :name => "Referee",
                :sport => Activity.SPORT_RUNNING,      // Garmin Connect 에 '러닝'으로 기록
                :subSport => Activity.SUB_SPORT_GENERIC
            });
            session.start();
        } catch (e) {
            session = null;
        }
    }

    function onPosition(info as Position.Info) as Void {
    }

    function closeSession(save) {
        if (session != null) {
            try {
                if (session.isRecording()) {
                    session.stop();
                }
                if (save) {
                    session.save();
                } else {
                    session.discard();
                }
            } catch (e) {
            }
            session = null;
        }
        Position.enableLocationEvents(Position.LOCATION_DISABLE, method(:onPosition));
    }

    // 사용자가 저장/삭제를 고른 경우: 기록 종료 + 저장된 경기 상태 삭제 (저장이면 지난 경기 목록에 추가)
    function finish(save) {
        if (save) {
            appendHistory();
        }
        closeSession(save);
        clearState();
    }

    // ---- 지난 경기 기록 (최근 HISTORY_MAX 개, 경기마다 별도 키에 저장) ----

    // 타임라인 화면에 넘길 현재 경기 정보
    function currentRecord() {
        // 값 타입이 섞이므로(숫자, 배열, 문자열) 컴파일러 타입 검사를 위해 명시
        var r = {"v" => 1, "d" => 0, "h" => home, "a" => away, "hc" => homeColor, "ac" => awayColor, "ev" => events,
                 "hn" => teamName(true), "an" => teamName(false)} as Dictionary<String, Object>;
        if (psoDone || phase == PH_PSO) {
            r["pk"] = psoGoals(psoH).toString() + "-" + psoGoals(psoA).toString();
        }
        return r;
    }

    function historyIndex() {
        var idx = null;
        try {
            idx = Application.Storage.getValue("histIdx");
        } catch (e) {
            idx = null;
        }
        if (!(idx instanceof Array)) {
            return [];
        }
        var out = [];
        var arr = idx as Array;
        for (var i = 0; i < arr.size(); i++) {
            if (arr[i] instanceof Number) {
                out.add(arr[i]);
            }
        }
        return out;
    }

    function appendHistory() {
        if (phase == PH_PRE || events.size() == 0) {
            return;
        }
        var rec = currentRecord();
        rec["d"] = Time.now().value();
        try {
            var nx = Application.Storage.getValue("histNext");
            var slot = (nx instanceof Number) ? (nx as Number) : 0;
            Application.Storage.setValue("hist" + slot.toString(), rec);
            var old = historyIndex();
            var list = [slot];
            for (var i = 0; i < old.size() && list.size() < HISTORY_MAX; i++) {
                if (old[i] != slot) {
                    list.add(old[i]);
                }
            }
            // 목록에서 밀려난 오래된 경기 삭제
            for (var j = 0; j < old.size(); j++) {
                if (list.indexOf(old[j]) < 0) {
                    Application.Storage.deleteValue("hist" + old[j].toString());
                }
            }
            Application.Storage.setValue("histIdx", list);
            Application.Storage.setValue("histNext", (slot + 1) % 1000);
        } catch (e) {
            // 저장 공간 부족 등: 경기 저장(활동 기록)은 계속 진행
        }
    }

    function validHistory(r) {
        if (!(r instanceof Dictionary)) {
            return false;
        }
        if (!(r["v"] instanceof Number) || r["v"] != 1) {
            return false;
        }
        if (!allNumbers(r, ["d", "h", "a", "hc", "ac"])) {
            return false;
        }
        if (r["pk"] != null && !(r["pk"] instanceof String)) {
            return false;
        }
        if ((r["hn"] != null && !(r["hn"] instanceof String)) || (r["an"] != null && !(r["an"] instanceof String))) {
            return false;
        }
        return validEvents(r["ev"]);
    }

    // 최신 경기가 먼저. 손상된 기록은 건너뜀
    function loadHistory() {
        var out = [];
        var idx = historyIndex();
        for (var i = 0; i < idx.size(); i++) {
            var r = null;
            try {
                r = Application.Storage.getValue("hist" + idx[i].toString());
            } catch (e) {
                r = null;
            }
            if (validHistory(r)) {
                out.add(r);
            }
        }
        return out;
    }

    function clearHistory() {
        var idx = historyIndex();
        for (var i = 0; i < idx.size(); i++) {
            try {
                Application.Storage.deleteValue("hist" + idx[i].toString());
            } catch (e) {
            }
        }
        try {
            Application.Storage.deleteValue("histIdx");
        } catch (e) {
        }
    }

    // 시스템이 앱을 닫는 경우: 기록은 저장하되 경기 상태는 남겨 재실행 시 복원
    function shutdown() {
        if (session != null) {
            closeSession(true);
        }
    }

    // 시간 종료 알림: 강한 진동 4번 + 알림음 4번 (퇴장 등 다른 진동엔 소리 없음)
    const ALERT_BEEPS = 4;
    const PRE_BEEPS = 2;
    const BEEP_GAP_MS = 1000;

    function timeAlert() {
        beepsLeft = ALERT_BEEPS;
        nextBeepAt = 0;
        playBeeps();
        buzz(3);
    }

    // 소리는 한 번에 하나만 재생되므로 tick 에서 1초 간격으로 이어서 울린다
    function playBeeps() {
        if (beepsLeft <= 0) {
            return;
        }
        var t = System.getTimer();
        if (nextBeepAt != 0 && t - nextBeepAt < 0) {
            return;
        }
        beepsLeft--;
        nextBeepAt = t + BEEP_GAP_MS - 100;
        if (Attention has :playTone) {
            try {
                Attention.playTone(Attention.TONE_LOUD_BEEP);
            } catch (e) {
                beepsLeft = 0;
            }
        }
    }

    // 진동: 0 = 짧게, 1 = 길게, 2 = 3번, 3 = 시간 종료(최대 세기로 길게 4번)
    function buzz(level) {
        if (!(Attention has :vibrate)) {
            return;
        }
        var p;
        if (level == 0) {
            p = [new Attention.VibeProfile(60, 150)];
        } else if (level == 1) {
            p = [new Attention.VibeProfile(100, 600)];
        } else if (level == 4) {
            // 종료 3분 전: 최대 세기 0.5초 x 3번 (종료 알림 0.8초 x 4번보다 짧아 구분됨)
            p = [
                new Attention.VibeProfile(100, 500),
                new Attention.VibeProfile(0, 200),
                new Attention.VibeProfile(100, 500),
                new Attention.VibeProfile(0, 200),
                new Attention.VibeProfile(100, 500),
                new Attention.VibeProfile(0, 100)
            ];
        } else if (level == 3) {
            p = [
                new Attention.VibeProfile(100, 800),
                new Attention.VibeProfile(0, 200),
                new Attention.VibeProfile(100, 800),
                new Attention.VibeProfile(0, 200),
                new Attention.VibeProfile(100, 800),
                new Attention.VibeProfile(0, 200),
                new Attention.VibeProfile(100, 1200)
            ];
        } else {
            p = [
                new Attention.VibeProfile(100, 400),
                new Attention.VibeProfile(0, 200),
                new Attention.VibeProfile(100, 400),
                new Attention.VibeProfile(0, 200),
                new Attention.VibeProfile(100, 600)
            ];
        }
        try {
            Attention.vibrate(p);
        } catch (e) {
        }
    }
}
