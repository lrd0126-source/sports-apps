import Toybox.WatchUi;
import Toybox.Graphics;
import Toybox.Math;
import Toybox.System;
import Toybox.Lang;

// =====================================================================
//  등번호 입력: 터치 숫자패드 (버튼으로도 입력 가능)
//    터치  : 숫자 / 지움 / 확인
//    START : 확인      UP/DOWN : 번호 +1 / -1      BACK : 한 자리 지움, 비어 있으면 취소
//    번호 없이 확인하면 번호 없음(0)으로 기록
// =====================================================================

const PAD_KEYS = [1, 2, 3, 4, 5, 6, 7, 8, 9, -1, 0, -2];   // -1 = 지움, -2 = 확인
const PAD_DEL = -1;
const PAD_OK = -2;

class NumPadView extends WatchUi.View {
    var digits as String = "";
    var title;

    function initialize(t) {
        View.initialize();
        title = t;
    }

    function value() {
        if (digits.equals("")) {
            return 0;
        }
        return digits.toNumber();
    }

    function press(k) {
        if (k == PAD_DEL) {
            if (digits.length() > 0) {
                digits = digits.substring(0, digits.length() - 1) as String;
            }
        } else if (k >= 0 && k <= 9) {
            if (digits.equals("0")) {
                digits = "";
            }
            if (digits.length() < 2) {
                digits = digits + k.toString();
            }
        }
        WatchUi.requestUpdate();
    }

    function bump(d) {
        var v = value() + d;
        if (v < 0) { v = 99; }
        if (v > 99) { v = 0; }
        digits = (v == 0) ? "" : v.toString();
        WatchUi.requestUpdate();
    }

    // 키 i 의 중심과 반폭/반높이 [cx, cy, hw, hh] (원형 화면 안에 들어가도록 배치)
    function keyRect(i, w, h) {
        var col = i % 3;
        var row = i / 3;
        var x = w / 2 + (col - 1) * w * 0.22;
        var y = h * (0.30 + row * 0.155);
        return [x, y, w * 0.095, h * 0.068];
    }

    function keyAt(x, y, w, h) {
        for (var i = 0; i < PAD_KEYS.size(); i++) {
            var r = keyRect(i, w, h);
            if (x >= r[0] - r[2] && x <= r[0] + r[2] && y >= r[1] - r[3] && y <= r[1] + r[3]) {
                return PAD_KEYS[i];
            }
        }
        return null;
    }

    function onUpdate(dc) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var C = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();

        dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
        drawFit(dc, h * 0.08, Graphics.FONT_XTINY, wordSuffixes(title));   // 맨 위는 좁아서 앞 단어부터 줄임
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h * 0.17, Graphics.FONT_MEDIUM, digits.equals("") ? "번호 없음" : "#" + digits, C);

        for (var i = 0; i < PAD_KEYS.size(); i++) {
            var r = keyRect(i, w, h);
            var k = PAD_KEYS[i];
            var x = (r[0] - r[2]).toNumber();
            var y = (r[1] - r[3]).toNumber();
            var bw = (r[2] * 2).toNumber();
            var bh = (r[3] * 2).toNumber();
            if (k == PAD_OK) {
                dc.setColor(0x007B68, Graphics.COLOR_TRANSPARENT);
            } else if (k == PAD_DEL) {
                dc.setColor(0x672637, Graphics.COLOR_TRANSPARENT);
            } else {
                dc.setColor(0x17212E, Graphics.COLOR_TRANSPARENT);
            }
            dc.fillRoundedRectangle(x, y, bw, bh, 14);
            dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
            var label = (k == PAD_OK) ? "확인" : ((k == PAD_DEL) ? "지움" : k.toString());
            dc.drawText(r[0], r[1], (k >= 0) ? Graphics.FONT_MEDIUM : Graphics.FONT_XTINY, label, C);
        }
    }
}

class NumPadDelegate extends WatchUi.BehaviorDelegate {
    var _v;
    var _action;

    function initialize(v, action) {
        BehaviorDelegate.initialize();
        _v = v;
        _action = action;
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

    function accept() {
        var n = _v.value();
        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        recordAction(_action, n);
    }

    function onTap(evt) {
        var c = evt.getCoordinates();
        var s = System.getDeviceSettings();
        var k = _v.keyAt(c[0], c[1], s.screenWidth, s.screenHeight);
        if (k == null) {
            return true;
        }
        if (k == PAD_OK) {
            accept();
        } else {
            _v.press(k);
        }
        return true;
    }

    function onSwipe(evt) {
        return true;
    }

    function startPressed() {
        accept();
        return true;
    }

    function upPressed() {
        _v.bump(1);
        return true;
    }

    function downPressed() {
        _v.bump(-1);
        return true;
    }

    function onBack() {
        if (_v.digits.length() > 0) {
            _v.press(PAD_DEL);
        } else {
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);   // 취소: 아무것도 기록 안 함
        }
        return true;
    }
}

// =====================================================================
//  유니폼 색: 터치 색상환
//    색상환 터치 : 색상(둘레 방향) + 진하기(안쪽 → 바깥쪽 갈수록 진함)
//    아래 동그라미 3개 터치 : 밝기 (밝게 / 중간 / 어둡게)
//    UP/DOWN : 색상 돌리기   MENU(UP 길게) : 진하기 바꾸기   START : 저장   BACK : 취소
// =====================================================================

const WHEEL_HUES = 24;          // 15도 간격
const WHEEL_RINGS = 4;          // 진하기 25 / 50 / 75 / 100 %
const WHEEL_VALS = [100, 65, 35];

function iabs(x) {
    return x < 0 ? -x : x;
}

// HSV(색상 0~359, 진하기 0~100, 밝기 0~100) → 0xRRGGBB (정수 계산)
function hsvToRgb(hue, sat, val) {
    hue = hue % 360;
    if (hue < 0) { hue += 360; }
    var c = val * sat * 255 / 10000;
    var x = c * (60 - iabs(hue % 120 - 60)) / 60;
    var m = val * 255 / 100 - c;
    var r = 0;
    var g = 0;
    var b = 0;
    var sector = hue / 60;
    if (sector == 0) { r = c; g = x; }
    else if (sector == 1) { r = x; g = c; }
    else if (sector == 2) { g = c; b = x; }
    else if (sector == 3) { g = x; b = c; }
    else if (sector == 4) { r = x; b = c; }
    else { r = c; b = x; }
    return (r + m) * 65536 + (g + m) * 256 + (b + m);
}

function colorDist(a, b) {
    var dr = a / 65536 - b / 65536;
    var dg = (a / 256) % 256 - (b / 256) % 256;
    var db = a % 256 - b % 256;
    return dr * dr + dg * dg + db * db;
}

class ColorWheelView extends WatchUi.View {
    var isHome;
    var hueIdx = 0;
    var ringIdx = WHEEL_RINGS - 1;
    var valIdx = 0;

    function initialize(home, startRgb) {
        View.initialize();
        isHome = home;
        // 지금 색과 가장 가까운 칸에서 시작
        var best = -1;
        for (var v = 0; v < WHEEL_VALS.size(); v++) {
            for (var k = 0; k < WHEEL_RINGS; k++) {
                for (var j = 0; j < WHEEL_HUES; j++) {
                    var d = colorDist(cellColor(j, k, v), startRgb);
                    if (best < 0 || d < best) {
                        best = d;
                        hueIdx = j;
                        ringIdx = k;
                        valIdx = v;
                    }
                }
            }
        }
    }

    function cellColor(j, k, v) {
        return hsvToRgb(j * 360 / WHEEL_HUES, (k + 1) * 100 / WHEEL_RINGS, WHEEL_VALS[v]);
    }

    function color() {
        return cellColor(hueIdx, ringIdx, valIdx);
    }

    // 화면 크기 기준 기하 정보 [중심x, 중심y, 반지름]
    function geom(w, h) {
        return [w / 2, h * 0.45, w * 0.33];
    }

    function valButton(i, w, h) {
        return [w / 2 + (i - 1) * w * 0.15, h * 0.865, w * 0.05];
    }

    function rotate(d) {
        hueIdx = (hueIdx + d + WHEEL_HUES) % WHEEL_HUES;
        WatchUi.requestUpdate();
    }

    function cycleRing() {
        ringIdx = (ringIdx + 1) % WHEEL_RINGS;
        WatchUi.requestUpdate();
    }

    // 터치 위치 → 색 선택. 처리했으면 true
    function tapAt(x, y, w, h) {
        var g = geom(w, h);
        var dx = x - g[0];
        var dy = y - g[1];
        var dist = Math.sqrt(dx * dx + dy * dy);
        if (dist <= g[2] * 1.08) {
            var a = Math.atan2(dy, dx);
            if (a < 0) { a += 2 * Math.PI; }
            hueIdx = (a * WHEEL_HUES / (2 * Math.PI)).toNumber() % WHEEL_HUES;
            var k = (dist * WHEEL_RINGS / g[2]).toNumber();
            if (k >= WHEEL_RINGS) { k = WHEEL_RINGS - 1; }
            ringIdx = k;
            WatchUi.requestUpdate();
            return true;
        }
        for (var i = 0; i < WHEEL_VALS.size(); i++) {
            var b = valButton(i, w, h);
            var bx = x - b[0];
            var by = y - b[1];
            if (bx * bx + by * by <= b[2] * b[2] * 2.25) {
                valIdx = i;
                WatchUi.requestUpdate();
                return true;
            }
        }
        return false;
    }

    function onUpdate(dc) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var C = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h * 0.06, Graphics.FONT_XTINY, (isHome ? "홈" : "원정") + " 유니폼 색", C);

        var g = geom(w, h);
        var rw = g[2] / WHEEL_RINGS;
        var step = 2 * Math.PI / WHEEL_HUES;
        for (var k = WHEEL_RINGS - 1; k >= 0; k--) {
            var r0 = k * rw;
            var r1 = (k + 1) * rw;
            for (var j = 0; j < WHEEL_HUES; j++) {
                var a0 = j * step;
                var a1 = a0 + step;
                var am = (a0 + a1) / 2;
                var pts = [
                    [(g[0] + r1 * Math.cos(a0)).toNumber(), (g[1] + r1 * Math.sin(a0)).toNumber()],
                    [(g[0] + r1 * Math.cos(am)).toNumber(), (g[1] + r1 * Math.sin(am)).toNumber()],
                    [(g[0] + r1 * Math.cos(a1)).toNumber(), (g[1] + r1 * Math.sin(a1)).toNumber()],
                    [(g[0] + r0 * Math.cos(a1)).toNumber(), (g[1] + r0 * Math.sin(a1)).toNumber()],
                    [(g[0] + r0 * Math.cos(a0)).toNumber(), (g[1] + r0 * Math.sin(a0)).toNumber()]
                ];
                dc.setColor(cellColor(j, k, valIdx), Graphics.COLOR_TRANSPARENT);
                dc.fillPolygon(pts as Array<Graphics.Point2D>);   // 컴파일러 타입 검사용 명시
            }
        }
        // 선택 표시
        var sa = (hueIdx + 0.5) * step;
        var sr = (ringIdx + 0.5) * rw;
        var mx = (g[0] + sr * Math.cos(sa)).toNumber();
        var my = (g[1] + sr * Math.sin(sa)).toNumber();
        dc.setPenWidth(3);
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
        dc.drawCircle(mx, my, 9);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawCircle(mx, my, 12);

        // 밝기 3단계
        for (var i = 0; i < WHEEL_VALS.size(); i++) {
            var b = valButton(i, w, h);
            dc.setColor(cellColor(hueIdx, ringIdx, i), Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(b[0].toNumber(), b[1].toNumber(), b[2].toNumber());
            if (i == valIdx) {
                dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
                dc.setPenWidth(3);
                dc.drawCircle(b[0].toNumber(), b[1].toNumber(), (b[2] + 5).toNumber());
            }
        }
        dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h * 0.95, Graphics.FONT_XTINY, "START 저장", C);
    }
}

class ColorWheelDelegate extends WatchUi.BehaviorDelegate {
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

    function onTap(evt) {
        var c = evt.getCoordinates();
        var s = System.getDeviceSettings();
        _v.tapAt(c[0], c[1], s.screenWidth, s.screenHeight);
        return true;
    }

    function onSwipe(evt) {
        return true;
    }

    function upPressed() {
        _v.rotate(1);
        return true;
    }

    function downPressed() {
        _v.rotate(-1);
        return true;
    }

    function onMenu() {
        _v.cycleRing();
        return true;
    }

    function startPressed() {
        $.gMatch.setSetting(_v.isHome ? :hcol : :acol, _v.color());
        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        openMatchMenu();
        return true;
    }

    function onBack() {
        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        openMatchMenu();
        return true;
    }
}

// =====================================================================
//  팀 이름 입력: 터치 알파벳 키보드 (최대 3글자, 예: BRA)
//    터치 : 글자 / 지움 / 확인      START : 확인      BACK : 한 글자 지움, 비어 있으면 취소
//    아무것도 입력하지 않고 확인하면 기본 이름(홈/원정)으로 돌아감
//    긴 이름·한글 이름은 폰 Garmin Connect 앱의 이 앱 설정에서 입력
// =====================================================================

const LP_KEYS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N",
                 "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z", "DEL", "OK"];
const LP_ROWS = [5, 6, 6, 6, 5];     // 둥근 화면에 맞게 위아래 줄은 짧게
const LP_MAX = 3;

class LetterPadView extends WatchUi.View {
    var text as String = "";
    var isHome;

    function initialize(home, cur) {
        View.initialize();
        isHome = home;
        if (cur instanceof String && cur.length() <= LP_MAX) {
            text = cur;
        }
    }

    // 키 i 의 [중심x, 중심y, 반폭, 반높이]
    function keyRect(i, w, h) {
        var row = 0;
        var start = 0;
        while (row < LP_ROWS.size() - 1 && i >= start + LP_ROWS[row]) {
            start += LP_ROWS[row];
            row++;
        }
        var n = LP_ROWS[row];
        var col = i - start;
        var x = w / 2 + (col - (n - 1) / 2.0) * w * 0.142;
        var y = h * (0.30 + row * 0.12);
        return [x, y, w * 0.065, h * 0.05];
    }

    function keyAt(x, y, w, h) {
        for (var i = 0; i < LP_KEYS.size(); i++) {
            var r = keyRect(i, w, h);
            if (x >= r[0] - r[2] && x <= r[0] + r[2] && y >= r[1] - r[3] && y <= r[1] + r[3]) {
                return i;
            }
        }
        return -1;
    }

    function press(i) {
        var k = LP_KEYS[i];
        if (k.equals("DEL")) {
            if (text.length() > 0) {
                text = text.substring(0, text.length() - 1) as String;
            }
        } else if (!k.equals("OK") && text.length() < LP_MAX) {
            text = text + k;
        }
        WatchUi.requestUpdate();
    }

    function onUpdate(dc) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var C = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
        var tn = isHome ? "홈팀" : "원정팀";
        drawFit(dc, h * 0.07, Graphics.FONT_XTINY, [tn + " 이름 (3글자)", tn + " 이름", "이름"]);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h * 0.165, Graphics.FONT_MEDIUM, text.equals("") ? (isHome ? "홈" : "원정") : text, C);
        for (var i = 0; i < LP_KEYS.size(); i++) {
            var r = keyRect(i, w, h);
            var k = LP_KEYS[i];
            if (k.equals("OK")) {
                dc.setColor(0x007B68, Graphics.COLOR_TRANSPARENT);
            } else if (k.equals("DEL")) {
                dc.setColor(0x672637, Graphics.COLOR_TRANSPARENT);
            } else {
                dc.setColor(0x17212E, Graphics.COLOR_TRANSPARENT);
            }
            dc.fillRoundedRectangle((r[0] - r[2]).toNumber(), (r[1] - r[3]).toNumber(), (r[2] * 2).toNumber(), (r[3] * 2).toNumber(), 6);
            dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
            var label = k.equals("OK") ? "확인" : (k.equals("DEL") ? "지움" : k);
            dc.drawText(r[0], r[1], k.length() == 1 ? Graphics.FONT_SMALL : Graphics.FONT_XTINY, label, C);
        }
    }
}

class LetterPadDelegate extends WatchUi.BehaviorDelegate {
    var _v;

    function initialize(v) {
        BehaviorDelegate.initialize();
        _v = v;
    }

    // 터치 화면에서는 탭도 onSelect 등으로 먼저 들어오므로 넘기고, 버튼은 onKey, 터치는 onTap 으로 받는다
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
        if (evt.getKey() == WatchUi.KEY_ENTER) {
            accept();
            return true;
        }
        return false;
    }

    function accept() {
        $.gMatch.setTeamName(_v.isHome, _v.text);
        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        openMatchMenu();
    }

    function onTap(evt) {
        var c = evt.getCoordinates();
        var s = System.getDeviceSettings();
        var i = _v.keyAt(c[0], c[1], s.screenWidth, s.screenHeight);
        if (i < 0) {
            return true;
        }
        if (LP_KEYS[i].equals("OK")) {
            accept();
        } else {
            _v.press(i);
        }
        return true;
    }

    function onSwipe(evt) {
        return true;
    }

    function onBack() {
        if (_v.text.length() > 0) {
            _v.press(LP_KEYS.size() - 2);      // 지움
        } else {
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            openMatchMenu();
        }
        return true;
    }
}

