import Toybox.WatchUi;
import Toybox.Graphics;
import Toybox.System;
import Toybox.Activity;
import Toybox.Lang;
import Toybox.Math;

const CENTER = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;

function fmtMs(ms) {
    if (ms < 0) { ms = 0; }
    var s = ms / 1000;
    return (s / 60).format("%02d") + ":" + (s % 60).format("%02d");
}

// 유니폼 색 원 + 숫자
function drawBadge(dc, x, y, r, isHome, text, font) {
    drawColorBadgeB(dc, x, y, r, $.gMatch.teamColor(isHome), text, font, false);
}

function drawBadgeB(dc, x, y, r, isHome, text, font, bold) {
    drawColorBadgeB(dc, x, y, r, $.gMatch.teamColor(isHome), text, font, bold);
}

// 굵게: 가민 기본 글꼴엔 굵은 글씨가 없어서 같은 글자를 옆으로 겹쳐 그려 3픽셀 두껍게 함
// (가운데가 거의 그대로 있도록 왼쪽 1픽셀, 오른쪽 2픽셀)
const BOLD_OFFSETS = [-1, 1, 2];

function drawBoldText(dc, x, y, font, text, just, bold) {
    dc.drawText(x, y, font, text, just);
    if (bold) {
        for (var i = 0; i < BOLD_OFFSETS.size(); i++) {
            dc.drawText(x + BOLD_OFFSETS[i], y, font, text, just);
        }
    }
}

// 아무 색이든 그릴 수 있는 원. 아주 어두운 색은 검은 화면에서 안 보이므로 흰 테두리를 그림
function drawColorBadge(dc, x, y, r, col, text, font) {
    drawColorBadgeB(dc, x, y, r, col, text, font, false);
}

function drawColorBadgeB(dc, x, y, r, col, text, font, bold) {
    x = x.toNumber();
    y = y.toNumber();
    r = r.toNumber();
    var luma = colorLuma(col);
    dc.setColor(luma < 20 ? 0x222222 : col, Graphics.COLOR_TRANSPARENT);
    dc.fillCircle(x, y, r);
    if (luma < 60) {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(2);
        dc.drawCircle(x, y, r);
    }
    dc.setColor(luma > 150 ? Graphics.COLOR_BLACK : Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
    drawBoldText(dc, x, y, font, text, CENTER, bold);
}

// ---- 메인 화면 배치 (화면 높이 대비 비율) ----
const Y_LABEL = 0.12;       // 팀 이름이 없을 때 상태 글자 (있으면 이름 줄 가운데)
const Y_NAMES = 0.138;     // 팀 이름 (점수 원 위)
const Y_BADGE = 0.237;     // 점수 원 중심
const R_BADGE = 0.098;     // 점수 원 반지름 (화면 폭 대비)
const X_BADGE = 0.189;     // 점수 원 좌우 간격 (화면 폭 대비)
const Y_CARDS = 0.352;     // 경고/퇴장 카드
const Y_CLOCK = 0.543;     // 큰 시계 중심
const H_CLOCK = 0.305;     // 큰 시계 최대 높이
const Y_INFO = 0.794;       // 지연/추가 시간, 안내 문구
const Y_BOTTOM = 0.893;     // 심박·현재 시각

// 메인 화면 팀 원의 [중심x, 중심y, 반지름] (0 = 홈, 1 = 원정)
function badgeSlot(i, w, h) {
    return [w / 2 + (i == 0 ? -1 : 1) * w * X_BADGE, h * Y_BADGE, w * R_BADGE];
}

// 화면 폭에 맞춰 만든 큰 숫자 글꼴 (resources-<기기>/fonts). 한 번만 불러옴
var gClockFonts = null;

function clockFonts() {
    if (gClockFonts == null) {
        gClockFonts = [
            WatchUi.loadResource(Rez.Fonts.ClockXL),
            WatchUi.loadResource(Rez.Fonts.ClockL),
            WatchUi.loadResource(Rez.Fonts.ClockM)
        ];
    }
    return gClockFonts;
}

// 킥오프 전 터치: 팀 원(조금 넉넉하게)을 눌렀는지. 홈 0, 원정 1, 아니면 -1
function badgeHit(x, y, w, h) {
    for (var i = 0; i < 2; i++) {
        var b = badgeSlot(i, w, h);
        var dx = x - b[0];
        var dy = y - b[1];
        if (dx >= -w*0.17 && dx <= w*0.17 && dy >= -h*0.095 && dy <= h*0.095) {
            return i;
        }
    }
    return -1;
}

// 경기 시계 글꼴: 주어진 높이와 그 높이에서의 원형 화면 폭 안에 들어가는 가장 큰 글꼴
// (직접 만든 큰 숫자 글꼴 → 가민 숫자 글꼴 순)
function clockFont(dc, text, maxH, cy) {
    var w = dc.getWidth();
    var fonts = clockFonts();
    for (var i = 0; i < fonts.size(); i++) {
        var fh = dc.getFontHeight(fonts[i]);
        if (fh <= maxH && dc.getTextWidthInPixels(text, fonts[i]) <= 2 * halfChordBand(w, cy, fh) - w * 0.03) {
            return fonts[i];
        }
    }
    // 아주 긴 시간: 가민 숫자 글꼴엔 '+' 가 없으므로 그때는 일반 큰 글꼴
    return text.find("+") != null ? Graphics.FONT_LARGE : Graphics.FONT_NUMBER_MILD;
}

// 후보 문구 중 maxW 안에 들어가는 첫 번째 (실제 시계 글꼴 크기로 재므로 기기마다 알맞게 고름). 없으면 null
function pickFit(dc, font, cands, maxW) {
    for (var i = 0; i < cands.size(); i++) {
        if (dc.getTextWidthInPixels(cands[i], font) <= maxW) {
            return cands[i];
        }
    }
    return null;
}

// 경고누적 퇴장: 화면 가운데 빨간 띠에 크게 (3초)
function drawRedBanner(dc, m) {
    var w = dc.getWidth();
    var h = dc.getHeight();
    var C = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
    dc.setColor(Graphics.COLOR_RED, Graphics.COLOR_RED);
    dc.fillRectangle(0, (h * 0.3).toNumber(), w, (h * 0.4).toNumber());
    dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
    var who = m.bannerNum > 0 ? "#" + m.bannerNum.toString() : "";
    dc.drawText(w / 2, h * 0.42, Graphics.FONT_LARGE, who, C);
    drawFit(dc, h * 0.58, Graphics.FONT_SMALL, [m.bannerTeam + " 경고누적 퇴장", "경고누적 퇴장", "퇴장"]);
}

// "BRA 골 등번호" → ["BRA 골 등번호", "골 등번호", "등번호"]
function wordSuffixes(t) {
    var out = [t];
    var rest = t;
    var p = rest.find(" ");
    while (p != null) {
        rest = rest.substring(p + 1, rest.length());
        out.add(rest);
        p = rest.find(" ");
    }
    return out;
}

// 화면 가운데 높이 y 줄에, 그 높이의 원형 화면 폭 안에 들어가는 후보를 그림 (다 안 들어가면 가장 짧은 것)
function drawFit(dc, y, font, cands) {
    var w = dc.getWidth();
    var maxW = 2 * halfChordBand(w, y, dc.getFontHeight(font)) - 10;
    var t = pickFit(dc, font, cands, maxW);
    if (t == null) {
        t = cands[cands.size() - 1];
    }
    dc.drawText(w / 2, y, font, t, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
}

// 원형 화면에서 중심 높이 cy, 글자 높이 fh 인 줄이 쓸 수 있는 반쪽 폭 (위·아래 끝 중 좁은 쪽)
function halfChordBand(w, cy, fh) {
    var r = w / 2.0;
    var dy = cy - r;
    if (dy < 0) {
        dy = -dy;
    }
    dy += fh / 2.0;
    if (dy >= r) {
        return 0;
    }
    return Math.sqrt(r * r - dy * dy);
}

// 큰 시계 (점수 아래 ~ 지연시간 위 공간을 최대한 사용)
function drawClock(dc, text) {
    var h = dc.getHeight();
    var cy = h * Y_CLOCK;
    dc.drawText(dc.getWidth() / 2, cy, clockFont(dc, text, h * H_CLOCK, cy), text, CENTER);
}

class RefView extends WatchUi.View {
    function initialize() {
        View.initialize();
    }

    function onShow() {
        $.gMainVisible = true;
        mainInput();
    }

    function onHide() {
        $.gMainVisible = false;
    }

    function onUpdate(dc) {
        var m = $.gMatch;
        var w = dc.getWidth();
        var h = dc.getHeight();
        var cx = w / 2;

        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        if ($.gScreenSleeping) {
            return; // All-black AMOLED frame; no other UI is drawn.
        }

        dc.setColor(0xACBED3, Graphics.COLOR_TRANSPARENT);
        var kh = m.periodKickoffHome();
        var accent = m.isBreak() ? 0x62CCFF : 0x52EAC4;
        if (m.inPlay()) {
            if (m.periodElapsed() >= m.periodLenMs()) { accent = 0xFFAB43; }
            if (m.isStopped()) { accent = 0xFF6172; }
        }
        dc.setColor(accent, Graphics.COLOR_TRANSPARENT);
        drawFit(dc,h*0.094,Graphics.FONT_XTINY,[m.restored ? "복구 " + m.shortPhaseLabel() : m.phaseLabel(),m.shortPhaseLabel()]);
        if (m.phase == PH_PSO) {
            drawPso(dc,m,w,h,cx);
            return;
        }
        for (var side=0; side<2; side++) {
            var home = side == 0;
            var bx = (cx + (home ? -1 : 1)*w*X_BADGE).toNumber();
            var by = (h*Y_BADGE).toNumber();
            var bw = (w*0.327).toNumber();
            var bh = (h*0.158).toNumber();
            var sign = home ? -1 : 1;
            dc.setColor(0x17212E, Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(bx-bw/2,by-bh/2,bw,bh,16);
            var kit = m.teamColor(home);
            var stripe = bx+sign*(bw/2-11);
            if (colorLuma(kit)<45) {
                dc.setColor(0xB2BFCC,Graphics.COLOR_TRANSPARENT);
                dc.fillRoundedRectangle(stripe-5,by-19,10,38,5);
            }
            dc.setColor(kit,Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(stripe-4,by-18,8,36,4);
            var score = (home ? m.home : m.away).toString();
            var sf = Graphics.FONT_LARGE;
            if (dc.getTextWidthInPixels(score,sf)>bw*0.42) { sf=Graphics.FONT_SMALL; }
            dc.setColor(Graphics.COLOR_WHITE,Graphics.COLOR_TRANSPARENT);
            dc.drawText(bx-sign*(bw*0.255),by,sf,score,CENTER);
            var nm = pickFit(dc,Graphics.FONT_XTINY,[m.shortName(home,3),m.shortName(home,2),m.shortName(home,1)],bw*0.43);
            dc.setColor(0xD6E1F0,Graphics.COLOR_TRANSPARENT);
            if (nm!=null) { dc.drawText(bx+sign*(bw*0.126),by,Graphics.FONT_XTINY,nm,CENTER); }
            if (kh!=null && kh==home) {
                dc.setColor(0x52EAC4,Graphics.COLOR_TRANSPARENT);
                dc.fillRoundedRectangle(bx-14,by+bh/2-5,28,4,2);
            }
        }
        dc.setColor(0x899BB1,Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(cx,(h*Y_BADGE).toNumber()-7,3);
        dc.fillCircle(cx,(h*Y_BADGE).toNumber()+7,3);
        drawCards(dc, cx - w * X_BADGE, h * Y_CARDS, m.countKind("HY"), m.countKind("HR"));
        drawCards(dc, cx + w * X_BADGE, h * Y_CARDS, m.countKind("AY"), m.countKind("AR"));

        var hint = null;
        if (m.phase == PH_PRE) {
            dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
            drawClock(dc, "00:00");
            hint = ["START 킥오프  UP 설정", "START 킥오프"];
        } else if (m.inPlay()) {
            var el = m.periodElapsed();
            var off = m.periodOffsetMs();
            // 정규 시간이 지나도 화면 모양은 그대로, 시계만 계속 흐름 (10:00 → 10:01 → ...)
            // 정규 시간이 지나면 시계를 주황색으로
            dc.setColor(el >= m.periodLenMs() ? 0xFFAB43 : Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
            drawClock(dc, fmtMs(off + el));
            var add = m.stoppageMs();
            if (m.isStopped()) {
                dc.setColor(Graphics.COLOR_RED, Graphics.COLOR_TRANSPARENT);
                drawFit(dc, h * Y_INFO, Graphics.FONT_SMALL, ["지연 " + fmtMs(add), fmtMs(add)]);
            } else if (add > 0) {
                dc.setColor(0xFFDA48, Graphics.COLOR_TRANSPARENT);
                drawFit(dc, h * Y_INFO, Graphics.FONT_SMALL, ["추가 " + fmtMs(add), "+" + fmtMs(add)]);
            }
        } else if (m.isBreak()) {
            if (!m.breakOver) {
                // 남은 휴식 (0 에서 멈춤)
                var left = m.breakMin * 60000 - m.periodElapsed();
                dc.setColor(0x62CCFF, Graphics.COLOR_TRANSPARENT);   // 햇빛 아래 잘 보이는 밝은 하늘색
                drawClock(dc, fmtMs(left));
                hint = ["START 휴식 종료", "START 종료"];
            } else {
                // 킥오프 대기: 경기 시작 전처럼 다음 하프 시작 시각을 보여주고 START 를 기다림
                dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
                drawClock(dc, fmtMs(m.nextPeriodOffsetMs()));
                hint = m.phase == PH_HT ? ["START 후반 시작", "START 시작"] : ["START 연장 후반 시작", "START 시작"];
            }
        } else {
            dc.setColor(0x52EAC4, Graphics.COLOR_TRANSPARENT);
            dc.drawText(cx, h * Y_CLOCK, Graphics.FONT_LARGE, "경기 종료", CENTER);
            if (m.etOn && !m.etPlayed) {
                hint = ["START 저장  BACK 연장·PK", "START 저장 BACK 연장", "START 저장"];
            } else if (m.psoOn && !m.psoDone) {
                hint = ["START 저장  BACK 승부차기", "START 저장 BACK PK", "START 저장"];
            } else {
                hint = ["START 저장"];
            }
        }
        if (m.inPlay()) {
            var span = (w*0.62).toNumber();
            var pos = (h*0.718).toNumber();
            var elapsed = m.periodElapsed();
            var duration = m.periodLenMs();
            var fill = elapsed >= duration ? span : (span * (elapsed.toFloat()/duration)).toNumber();
            dc.setColor(0x253344,Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(cx-span/2,pos,span,6,3);
            dc.setColor(accent,Graphics.COLOR_TRANSPARENT);
            if (fill>=6) { dc.fillRoundedRectangle(cx-span/2,pos,fill,6,3); }
        }
        if (hint != null) {
            dc.setColor(0xACBED3, Graphics.COLOR_TRANSPARENT);
            drawFit(dc, h * Y_INFO, Graphics.FONT_XTINY, hint);
        }

        drawBottom(dc, cx, h);      // 킥오프 대기 화면에도 현재 시각
        if (m.bannerOn()) {
            drawRedBanner(dc, m);
        }
    }

    function drawPso(dc, m, w, h, cx) {
        var r = w * 0.085;
        drawBadge(dc, cx - w * 0.17, h * 0.25, r, true, m.psoGoals(m.psoH).toString(), Graphics.FONT_MEDIUM);
        drawBadge(dc, cx + w * 0.17, h * 0.25, r, false, m.psoGoals(m.psoA).toString(), Graphics.FONT_MEDIUM);

        drawKicks(dc, w, h * 0.43, m.psoH, true);
        drawKicks(dc, w, h * 0.53, m.psoA, false);

        var win = m.psoWinner();
        if (win != 0) {
            // 승부 결정: 이긴 팀을 크게 알려주고 종료 방법 안내 (잘못 눌렀으면 메뉴에서 킥 취소)
            dc.setColor(0x52EAC4, Graphics.COLOR_TRANSPARENT);
            drawFit(dc, h * 0.65, Graphics.FONT_SMALL, [m.teamName(win == 1) + " 승리", "승부 결정"]);
            dc.setColor(0xACBED3, Graphics.COLOR_TRANSPARENT);
            drawFit(dc, h * 0.75, Graphics.FONT_XTINY, ["BACK: 승부차기 종료", "BACK 종료"]);
        } else {
            var next = m.psoNextHome();
            dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
            drawFit(dc, h * 0.65, Graphics.FONT_SMALL, ["다음: " + m.teamName(next) + " (" + m.colorName(next) + ")", "다음: " + m.teamName(next)]);
            dc.setColor(0xACBED3, Graphics.COLOR_TRANSPARENT);
            drawFit(dc, h * 0.75, Graphics.FONT_XTINY, ["UP 성공   DOWN 실패", "UP 성공 DOWN 실패"]);
        }
        drawFit(dc, h * 0.85, Graphics.FONT_XTINY, ["경기 " + m.home.toString() + "-" + m.away.toString()]);
    }

    // 승부차기 기록: 초록 = 성공, 빨강 X = 실패 (최근 8개)
    function drawKicks(dc, w, y, arr, isHome) {
        y = y.toNumber();
        var cx = w / 2;
        drawBadge(dc, cx - w * 0.31, y, 8, isHome, "", Graphics.FONT_XTINY);
        var start = arr.size() > 8 ? arr.size() - 8 : 0;
        var x = (cx - w * 0.22).toNumber();
        for (var i = start; i < arr.size(); i++) {
            if (arr[i]) {
                dc.setColor(0x52EAC4, Graphics.COLOR_TRANSPARENT);
                dc.fillCircle(x, y, 9);
            } else {
                dc.setColor(Graphics.COLOR_RED, Graphics.COLOR_TRANSPARENT);
                dc.setPenWidth(3);
                dc.drawLine(x - 7, y - 7, x + 7, y + 7);
                dc.drawLine(x - 7, y + 7, x + 7, y - 7);
            }
            x += 26;
        }
    }

    function drawBottom(dc, cx, h) {
        var ct = System.getClockTime();
        var time = ct.hour.format("%02d") + ":" + ct.min.format("%02d");
        var cands = [time];
        var info = Activity.getActivityInfo();
        if (info != null && info.currentHeartRate != null) {
            var hr = info.currentHeartRate.toString();
            cands = [hr + " bpm  " + time, hr + "  " + time, time];
        }
        dc.setColor(0xACBED3, Graphics.COLOR_TRANSPARENT);
        drawFit(dc, h * Y_BOTTOM, Graphics.FONT_XTINY, cands);
    }

    function drawCards(dc, x, y, yellow, red) {
        var n = yellow + red;
        if (n == 0) { return; }
        if (n > 7) {
            for (var j=0; j<2; j++) {
                var xx = x.toNumber() + (j==0 ? -25 : 25);
                dc.setColor(j==0 ? 0xFFDA48 : 0xFF5266,Graphics.COLOR_TRANSPARENT);
                dc.drawText(xx,y,Graphics.FONT_XTINY,(j==0 ? yellow : red).toString(),CENTER);
            }
            return;
        }
        var shown = n;
        var step = 14;
        var sx = (x - (shown-1)*step/2).toNumber();
        for (var i=0; i<shown; i++) {
            dc.setColor(i < shown-red ? 0xFFDA48 : 0xFF5266,Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(sx+i*step-5,y.toNumber()-7,10,14,2);
        }
    }
}

