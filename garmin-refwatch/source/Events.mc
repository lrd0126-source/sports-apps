import Toybox.WatchUi;
import Toybox.Graphics;
import Toybox.Math;
import Toybox.System;
import Toybox.Time;
import Toybox.Time.Gregorian;
import Toybox.Lang;

// =====================================================================
//  아이콘 그리기
// =====================================================================

function drawCardIcon(dc, x, y, size, color) {
    var w = (size * 0.62).toNumber();
    var h = size.toNumber();
    dc.setColor(color, Graphics.COLOR_TRANSPARENT);
    dc.fillRoundedRectangle((x - w / 2).toNumber(), (y - h / 2).toNumber(), w, h, 4);
}

// 축구공: 흰 원 + 가운데 검은 오각형 + 테두리 조각
function drawBallIcon(dc, x, y, r) {
    x = x.toNumber();
    y = y.toNumber();
    r = r.toNumber();
    dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
    dc.fillCircle(x, y, r);
    dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
    var p = r * 0.42;
    var pts = [
        [x, (y - p).toNumber()],
        [(x + p * 0.95).toNumber(), (y - p * 0.31).toNumber()],
        [(x + p * 0.59).toNumber(), (y + p * 0.81).toNumber()],
        [(x - p * 0.59).toNumber(), (y + p * 0.81).toNumber()],
        [(x - p * 0.95).toNumber(), (y - p * 0.31).toNumber()]
    ];
    dc.fillPolygon(pts as Array<Graphics.Point2D>);
    dc.setPenWidth(2);
    dc.drawLine(x, (y - p).toNumber(), x, (y - r * 0.92).toNumber());
    dc.drawLine((x + p * 0.95).toNumber(), (y - p * 0.31).toNumber(), (x + r * 0.88).toNumber(), (y - r * 0.29).toNumber());
    dc.drawLine((x + p * 0.59).toNumber(), (y + p * 0.81).toNumber(), (x + r * 0.54).toNumber(), (y + r * 0.74).toNumber());
    dc.drawLine((x - p * 0.59).toNumber(), (y + p * 0.81).toNumber(), (x - r * 0.54).toNumber(), (y + r * 0.74).toNumber());
    dc.drawLine((x - p * 0.95).toNumber(), (y - p * 0.31).toNumber(), (x - r * 0.88).toNumber(), (y - r * 0.29).toNumber());
    dc.setColor(Graphics.COLOR_DK_GRAY, Graphics.COLOR_TRANSPARENT);
    dc.drawCircle(x, y, r);
}

// kind: 0 경고, 1 퇴장, 2 골, 3 자책골(공 + 빨간 테두리)
function drawEventIcon(dc, kind, x, y, size) {
    if (kind == 0) {
        drawCardIcon(dc, x, y, size, Graphics.COLOR_YELLOW);
    } else if (kind == 1) {
        drawCardIcon(dc, x, y, size, Graphics.COLOR_RED);
    } else {
        drawBallIcon(dc, x, y, size * 0.55);
        if (kind == EV_OG) {
            dc.setColor(Graphics.COLOR_RED, Graphics.COLOR_TRANSPARENT);
            dc.setPenWidth(3);
            dc.drawCircle(x.toNumber(), y.toNumber(), (size * 0.55 + 3).toNumber());
        }
    }
}

const EV_YELLOW = 0;
const EV_RED = 1;
const EV_GOAL = 2;
const EV_OG = 3;
const EV_COUNT = 4;
const EV_NAMES = ["경고", "퇴장", "골", "자책골"];

function eventAction(kind, isHome) {
    if (kind == EV_GOAL) { return isHome ? :hg : :ag; }
    // 자책골: isHome = 자책한 선수의 팀 → 점수는 반대 팀
    if (kind == EV_OG) { return isHome ? :aog : :hog; }
    if (kind == EV_YELLOW) { return isHome ? :hy : :ay; }
    return isHome ? :hr : :ar;
}

// =====================================================================
//  1단계: 무엇을 기록할지 (경고 / 퇴장 / 골)
//    터치: 아이콘     버튼: UP/DOWN 선택 이동, START 결정, BACK 닫기
//    처음에는 아무것도 선택되지 않음 → 실수로 START 를 눌러도 그냥 닫힘
// =====================================================================

class EventGridView extends WatchUi.View {
    var sel = -1;

    function initialize() {
        View.initialize();
    }

    // 아이콘 i 의 [중심x, 중심y, 반지름]
    function slot(i, w, h) {
        if (i == EV_YELLOW) { return [w / 2 - w * 0.2, h * 0.36, w * 0.13]; }
        if (i == EV_RED) { return [w / 2 + w * 0.2, h * 0.36, w * 0.13]; }
        if (i == EV_GOAL) { return [w / 2 - w * 0.2, h * 0.66, w * 0.13]; }
        return [w / 2 + w * 0.2, h * 0.66, w * 0.13];
    }

    function hit(x, y, w, h) {
        for (var i = 0; i < EV_COUNT; i++) {
            var s = slot(i, w, h);
            var dx = x - s[0];
            var dy = y - s[1];
            if (dx * dx + dy * dy <= s[2] * s[2] * 1.6) {
                return i;
            }
        }
        return -1;
    }

    function onUpdate(dc) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var C = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        for (var i = 0; i < EV_COUNT; i++) {
            var s = slot(i, w, h);
            var x = s[0].toNumber();
            var y = s[1].toNumber();
            var r = s[2].toNumber();
            dc.setColor(0x17212E, Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(x, y, r);
            if (i == sel) {
                dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
                dc.setPenWidth(4);
                dc.drawCircle(x, y, r);
            }
            drawEventIcon(dc, i, x, y, r * 1.0);
            // 윗줄(경고·퇴장) 글자는 아래 아이콘에 가려서 빼고, 아이콘만 보여준다
            if (i >= EV_GOAL) {
                dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
                var fh = dc.getFontHeight(Graphics.FONT_XTINY);
                dc.drawText(x, y + r + fh / 2 + 4, Graphics.FONT_XTINY, EV_NAMES[i], C);
            }
        }
        // 'BACK 닫기' 안내는 실제 글꼴에서 골·자책골 글자와 겹쳐서 뺌 (BACK 은 어디서나 닫기)
    }
}

class EventGridDelegate extends WatchUi.BehaviorDelegate {
    var _v;

    function initialize(v) {
        BehaviorDelegate.initialize();
        _v = v;
    }

    // 가민 터치 화면에서는 탭·밀기도 onSelect/onNextPage/onPreviousPage 로 먼저 들어온다.
    // 그래서 이 동작들은 처리하지 않고(false) 넘겨서, 실제 버튼은 onKey, 터치는 onTap/onSwipe 로 구분해 받는다.
    function onSelect() {
        return false;
    }

    function onPreviousPage() {
        return false;
    }

    function onNextPage() {
        return false;
    }

    function onKey(evt) {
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

    function choose(kind) {
        var tv = new TeamPickView(kind);
        WatchUi.switchToView(tv, new TeamPickDelegate(tv), WatchUi.SLIDE_LEFT);
    }

    function onTap(evt) {
        var c = evt.getCoordinates();
        var s = System.getDeviceSettings();
        var k = _v.hit(c[0], c[1], s.screenWidth, s.screenHeight);
        if (k >= 0) {
            choose(k);
        }
        return true;
    }

    function onSwipe(evt) {
        return true;
    }

    function downPressed() {
        _v.sel = (_v.sel < 0) ? 0 : (_v.sel + 1) % EV_COUNT;
        WatchUi.requestUpdate();
        return true;
    }

    function upPressed() {
        _v.sel = (_v.sel < 0) ? EV_COUNT - 1 : (_v.sel + EV_COUNT - 1) % EV_COUNT;
        WatchUi.requestUpdate();
        return true;
    }

    function startPressed() {
        if (_v.sel < 0) {
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        } else {
            choose(_v.sel);
        }
        return true;
    }

    function onBack() {
        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        return true;
    }
}

function openEventGrid() {
    var v = new EventGridView();
    WatchUi.pushView(v, new EventGridDelegate(v), WatchUi.SLIDE_UP);
}

// =====================================================================
//  2단계: 어느 팀 (유니폼 색 원 두 개)
// =====================================================================

class TeamPickView extends WatchUi.View {
    var kind;
    var sel = -1;

    function initialize(k) {
        View.initialize();
        kind = k;
    }

    function slot(i, w, h) {
        return [w / 2 + (i == 0 ? -1 : 1) * w * 0.2, h * 0.53, w * 0.15];
    }

    function hit(x, y, w, h) {
        for (var i = 0; i < 2; i++) {
            var s = slot(i, w, h);
            var dx = x - s[0];
            var dy = y - s[1];
            if (dx * dx + dy * dy <= s[2] * s[2] * 1.6) {
                return i;
            }
        }
        return -1;
    }

    function onUpdate(dc) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var C = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        var m = $.gMatch;
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        drawEventIcon(dc, kind, w / 2, h * 0.17, w * 0.09);
        dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h * 0.29, Graphics.FONT_XTINY, kind == EV_OG ? "자책골 - 자책한 팀" : EV_NAMES[kind] + " - 팀 선택", C);
        for (var i = 0; i < 2; i++) {
            var s = slot(i, w, h);
            var home = (i == 0);
            var nm = m.shortName(home, 4);
            drawColorBadge(dc, s[0], s[1], s[2], m.teamColor(home), nm, nm.length() > 3 ? Graphics.FONT_XTINY : Graphics.FONT_SMALL);
            if (i == sel) {
                dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
                dc.setPenWidth(4);
                dc.drawCircle(s[0].toNumber(), s[1].toNumber(), (s[2] + 7).toNumber());
            }
            dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
            dc.drawText(s[0], s[1] + s[2] + h * 0.05, Graphics.FONT_XTINY, m.colorName(home), C);
        }
    }
}

class TeamPickDelegate extends WatchUi.BehaviorDelegate {
    var _v;

    function initialize(v) {
        BehaviorDelegate.initialize();
        _v = v;
    }

    // 가민 터치 화면에서는 탭·밀기도 onSelect/onNextPage/onPreviousPage 로 먼저 들어온다.
    // 그래서 이 동작들은 처리하지 않고(false) 넘겨서, 실제 버튼은 onKey, 터치는 onTap/onSwipe 로 구분해 받는다.
    function onSelect() {
        return false;
    }

    function onPreviousPage() {
        return false;
    }

    function onNextPage() {
        return false;
    }

    function onKey(evt) {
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

    function choose(i) {
        var home = (i == 0);
        var action = eventAction(_v.kind, home);
        if ($.gMatch.askNum) {
            var title = (_v.kind == EV_OG) ? $.gMatch.teamName(home) + " 자책 선수 번호" : $.gMatch.teamName(home) + " " + EV_NAMES[_v.kind] + " 등번호";
            var pad = new NumPadView(title);
            WatchUi.switchToView(pad, new NumPadDelegate(pad, action), WatchUi.SLIDE_LEFT);
        } else {
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            recordAction(action, 0);
        }
    }

    function onTap(evt) {
        var c = evt.getCoordinates();
        var s = System.getDeviceSettings();
        var k = _v.hit(c[0], c[1], s.screenWidth, s.screenHeight);
        if (k >= 0) {
            choose(k);
        }
        return true;
    }

    function onSwipe(evt) {
        return true;
    }

    function downPressed() {
        _v.sel = (_v.sel == 0) ? 1 : 0;
        WatchUi.requestUpdate();
        return true;
    }

    function upPressed() {
        return downPressed();
    }

    function startPressed() {
        if (_v.sel < 0) {
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        } else {
            choose(_v.sel);
        }
        return true;
    }

    function onBack() {
        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        return true;
    }
}

// =====================================================================
//  경기 기록 타임라인 (진행 중인 경기 / 지난 경기 모두)
//    가운데 세로선 + 분, 홈 기록은 왼쪽, 원정 기록은 오른쪽, 킥오프부터 시간 순서대로 위→아래
//    UP/DOWN 또는 위아래로 밀어서 스크롤, BACK 닫기
// =====================================================================

function formatDate(epoch) {
    if (!(epoch instanceof Number) || epoch <= 0) {
        return "";
    }
    var g = Gregorian.info(new Time.Moment(epoch), Time.FORMAT_SHORT);
    return g.month.toString() + "/" + g.day.toString() + " " + g.hour.format("%02d") + ":" + g.min.format("%02d");
}

const TL_ROWS = 4;      // 실제 글꼴(XTINY 34px)에선 5줄이면 맨 아래 줄이 둥근 화면에 잘림

// 경기 기록의 팀 이름 (예전 기록엔 이름이 없음)
function recName(rec, key, def, max) {
    var n = rec[key];
    if (!(n instanceof String) || n.equals("")) {
        return def;
    }
    if (n.length() > max) {
        return n.substring(0, max);
    }
    return n;
}

class TimelineView extends WatchUi.View {
    var rec;
    var offset = 0;

    function initialize(r) {
        View.initialize();
        rec = r;
    }

    function count() {
        return rec["ev"].size();
    }

    function scroll(d) {
        var max = count() - TL_ROWS;
        if (max < 0) { max = 0; }
        offset += d;
        if (offset < 0) { offset = 0; }
        if (offset > max) { offset = max; }
        WatchUi.requestUpdate();
    }

    function onUpdate(dc) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var cx = w / 2;
        var C = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();

        // 머리글: 날짜 + 유니폼 색 점수
        var date = formatDate(rec["d"]);
        if (!date.equals("")) {
            dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
            dc.drawText(cx, h * 0.065, Graphics.FONT_XTINY, date, C);
        }
        drawColorBadge(dc, cx - w * 0.13, h * 0.16, w * 0.065, rec["hc"], rec["h"].toString(), Graphics.FONT_SMALL);
        drawColorBadge(dc, cx + w * 0.13, h * 0.16, w * 0.065, rec["ac"], rec["a"].toString(), Graphics.FONT_SMALL);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx, h * 0.16, Graphics.FONT_SMALL, "-", C);
        // 팀 이름: 점수 원 바로 아래, 들어가는 만큼만 (승부차기 결과는 기록 맨 끝 줄에 있음)
        var nameW = w * 0.24;
        dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx - w * 0.13, h * 0.235, Graphics.FONT_XTINY, fitText(dc, prefixes(recName(rec, "hn", "홈", 4)), Graphics.FONT_XTINY, nameW), C);
        dc.drawText(cx + w * 0.13, h * 0.235, Graphics.FONT_XTINY, fitText(dc, prefixes(recName(rec, "an", "원정", 4)), Graphics.FONT_XTINY, nameW), C);

        var ev = rec["ev"];
        var n = ev.size();
        var top = (h * 0.28).toNumber();
        var rowH = (h * 0.14).toNumber();
        if (n == 0) {
            dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
            dc.drawText(cx, h * 0.55, Graphics.FONT_SMALL, "기록 없음", C);
            return;
        }
        // 세로선
        dc.setColor(Graphics.COLOR_DK_GRAY, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(2);
        dc.drawLine(cx, top, cx, (h * 0.93).toNumber());

        for (var row = 0; row < TL_ROWS; row++) {
            var idx = offset + row;              // 킥오프가 맨 위, 시간 순서대로 아래로
            if (idx >= n) {
                break;
            }
            drawRow(dc, ev[idx], cx, top + row * rowH + rowH / 2, w, rowH);
        }
        // 스크롤 표시
        if (n > TL_ROWS) {
            dc.setColor(Graphics.COLOR_DK_GRAY, Graphics.COLOR_TRANSPARENT);
            var barH = (h * 0.5 * TL_ROWS / n).toNumber();
            var barY = (h * 0.3 + (h * 0.5 - barH) * offset / (n - TL_ROWS)).toNumber();
            dc.fillRectangle((w * 0.945).toNumber(), barY, 4, barH);
        }
    }

    // 킥오프 / 후반 시작 / 연장 전·후반 시작 줄 (시간 표시 안 함)
    function isStartRow(label) {
        return label.find("킥오프") == 0 || label.find(" 시작") != null;
    }

    function drawRow(dc, e, cx, y, w, rowH) {
        var C = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        var F = Graphics.FONT_XTINY;
        var k = e["k"];
        if (k.equals("P")) {
            var label = e["t"];
            var cands = [];
            if (e["s"] instanceof String) {
                cands.add(label + " (" + e["s"] + ")");
                cands.add(label + " " + e["s"]);
            }
            cands.add(label);
            // "연장 전반 시작 (BRA)" → 자리가 부족하면 괄호 부분 빼고 "연장 전반 시작"
            var p = label.find(" (");
            if (p != null && p > 0) {
                cands.add(label.substring(0, p));
            }
            var bh = (rowH * 0.88).toNumber();
            // 둥근 화면에서 이 줄에 쓸 수 있는 폭 안에 들어가는 가장 긴 문구
            var maxW = 2 * halfChord(w, y - cx, bh) - 12;
            var txt = fitText(dc, cands, F, maxW - 12);
            var bw = dc.getTextWidthInPixels(txt, F) + 20;
            if (bw < w * 0.40) { bw = w * 0.40; }
            if (bw > maxW) { bw = maxW; }
            bw = bw.toNumber();
            dc.setColor(0x2E2E2E, Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(cx - bw / 2, y - bh / 2, bw, bh, 6);
            dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
            if (isStartRow(label)) {
                dc.drawText(cx, y, F, txt, C);              // 킥오프·후반 시작 등은 시간 없이 한 줄
            } else {
                dc.drawText(cx, y - bh / 4, F, e["m"], C);  // 종료 줄은 몇 분에 끝났는지 (추가시간 포함)
                dc.drawText(cx, y + bh / 4, F, txt, C);
            }
            return;
        }
        // 분 상자
        // 시간 상자: 글자(실제 글꼴 폭)에 맞춤
        var mw = dc.getTextWidthInPixels(e["m"], F) + 12;
        if (mw < w * 0.12) { mw = w * 0.12; }
        mw = mw.toNumber();
        var mh = (rowH * 0.62).toNumber();
        dc.setColor(0x2E2E2E, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(cx - mw / 2, y - mh / 2, mw, mh, 6);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx, y, F, e["m"], C);

        var home = k.substring(0, 1).equals("H");
        var t = k.substring(1, 2);
        var kind = t.equals("G") ? EV_GOAL : (t.equals("Y") ? EV_YELLOW : EV_RED);
        var og = (e["og"] == true);
        if (og) {
            kind = EV_OG;
        }
        var side = home ? -1 : 1;
        var ih = (rowH * 0.2).toNumber();                  // 아이콘 반폭
        var ix = cx + side * (mw / 2 + ih + 5);
        var auto = (e["auto"] == true);
        if (auto) {
            // 경고누적 퇴장: 노란 카드 위에 빨간 카드를 겹쳐 그림
            drawEventIcon(dc, EV_YELLOW, ix + side * 5, y - 3, rowH * 0.36);
        }
        drawEventIcon(dc, kind, ix, y, rowH * 0.36);
        var base = (e["n"] instanceof Number && e["n"] > 0) ? "#" + e["n"].toString() : EV_NAMES[kind];
        var cands = [base];
        if (auto) {
            cands = [base + " 경고누적", base + " 누적", base];
        } else if (og && e["n"] instanceof Number && e["n"] > 0) {
            cands = [base + " OG", "OG"];
        } else if (og) {
            cands = ["OG"];
        }
        var gapX = mw / 2 + 2 * ih + (auto ? 5 : 0) + 10;    // 시간 상자 + 아이콘 다음부터 글자
        var tx = cx + side * gapX;
        var avail = halfChord(w, y - cx, dc.getFontHeight(F)) - gapX - 4;
        if (!home && avail > w * 0.435 - gapX) {
            avail = w * 0.435 - gapX;                        // 오른쪽 스크롤 막대와 겹치지 않게
        }
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(tx, y, F, fitText(dc, cands, F, avail),
            (home ? Graphics.TEXT_JUSTIFY_RIGHT : Graphics.TEXT_JUSTIFY_LEFT) | Graphics.TEXT_JUSTIFY_VCENTER);
    }
}

// 둥근 화면에서 세로 위치 dy(중심 기준)에 높이 h 인 글자를 놓을 때 쓸 수 있는 반폭
function halfChord(w, dy, h) {
    var r = w / 2;
    var d = (dy < 0 ? -dy : dy) + h / 2;
    if (d >= r) {
        return 0;
    }
    return Math.sqrt(r * r - d * d);
}

// "BRAZ" → ["BRAZ", "BRA", "BR", "B"]
function prefixes(t) {
    var out = [];
    for (var n = t.length(); n >= 1; n--) {
        out.add(t.substring(0, n));
    }
    if (out.size() == 0) {
        out.add("");
    }
    return out;
}

// 후보 문구 중 폭 안에 들어가는 첫 번째 (모두 넘치면 마지막 = 가장 짧은 것)
function fitText(dc, cands, font, maxW) {
    for (var i = 0; i < cands.size(); i++) {
        if (dc.getTextWidthInPixels(cands[i], font) <= maxW) {
            return cands[i];
        }
    }
    return cands[cands.size() - 1];
}

class TimelineDelegate extends WatchUi.BehaviorDelegate {
    var _v;

    function initialize(v) {
        BehaviorDelegate.initialize();
        _v = v;
    }

    // 가민 터치 화면에서는 탭·밀기도 onSelect/onNextPage/onPreviousPage 로 먼저 들어온다.
    // 그래서 이 동작들은 처리하지 않고(false) 넘겨서, 실제 버튼은 onKey, 터치는 onTap/onSwipe 로 구분해 받는다.
    function onSelect() {
        return false;
    }

    function onPreviousPage() {
        return false;
    }

    function onNextPage() {
        return false;
    }

    function onKey(evt) {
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

    function upPressed() {
        _v.scroll(-1);   // 위 = 앞선 기록 쪽
        return true;
    }

    function downPressed() {
        _v.scroll(1);
        return true;
    }

    function onSwipe(evt) {
        var d = evt.getDirection();
        if (d == WatchUi.SWIPE_UP) {
            _v.scroll(1);
        } else if (d == WatchUi.SWIPE_DOWN) {
            _v.scroll(-1);
        }
        return true;
    }

    function onTap(evt) {
        return true;
    }

    function startPressed() {
        return true;
    }
}

function openTimeline(rec, replace) {
    var v = new TimelineView(rec);
    if (replace) {
        WatchUi.switchToView(v, new TimelineDelegate(v), WatchUi.SLIDE_LEFT);
    } else {
        WatchUi.pushView(v, new TimelineDelegate(v), WatchUi.SLIDE_LEFT);
    }
}

// =====================================================================
//  지난 경기 목록
// =====================================================================

function openHistoryMenu() {
    var list = $.gMatch.loadHistory();
    var menu = new WatchUi.Menu2({:title => "지난 경기"});
    if (list.size() == 0) {
        menu.addItem(new WatchUi.MenuItem("저장된 경기 없음", null, :none, null));
    }
    for (var i = 0; i < list.size(); i++) {
        var r = list[i];
        var label = recName(r, "hn", "홈", 6) + " " + r["h"].toString() + " : " + r["a"].toString() + " " + recName(r, "an", "원정", 6);
        if (r["pk"] instanceof String) {
            label = label + " (PK)";
        }
        menu.addItem(new WatchUi.MenuItem(label, formatDate(r["d"]), i, null));
    }
    if (list.size() > 0) {
        menu.addItem(new WatchUi.MenuItem("기록 모두 삭제", null, :histclear, null));
    }
    WatchUi.switchToView(menu, new HistoryMenuDelegate(list), WatchUi.SLIDE_LEFT);
}

class HistoryMenuDelegate extends WatchUi.Menu2InputDelegate {
    var _list;

    function initialize(list) {
        Menu2InputDelegate.initialize();
        _list = list;
    }

    function onSelect(item) {
        var id = item.getId();
        if (id instanceof Number) {
            openTimeline(_list[id as Number], false);
        } else if (id == :histclear) {
            WatchUi.switchToView(new WatchUi.Confirmation("기록을 모두 삭제할까요?"), new ConfirmDelegate(:histclear), WatchUi.SLIDE_IMMEDIATE);
        } else if (id == :none) {
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        }
    }
}

