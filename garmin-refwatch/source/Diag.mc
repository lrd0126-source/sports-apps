import Toybox.WatchUi;
import Toybox.Graphics;
import Toybox.Lang;

// 화면 점검: 실제 시계의 글꼴 크기(높이·폭)를 보여줌. 사진을 찍어 보내면 테스트 기준을 실제 값에 맞출 수 있음
class FontCheckView extends WatchUi.View {
    function initialize() {
        View.initialize();
    }

    function onUpdate(dc) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        var F = Graphics.FONT_XTINY;
        var C = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        var names = ["XT", "T", "S", "M", "L"];
        var fonts = [Graphics.FONT_XTINY, Graphics.FONT_TINY, Graphics.FONT_SMALL, Graphics.FONT_MEDIUM, Graphics.FONT_LARGE];
        dc.setColor(Graphics.COLOR_YELLOW, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h * 0.13, F, "화면 " + w.toString() + "x" + h.toString(), C);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        // 글꼴: 높이 / '가나다라마' 폭 / 'START' 폭
        for (var i = 0; i < fonts.size(); i++) {
            var line = names[i] + " " + dc.getFontHeight(fonts[i]).toString()
                + " 가" + dc.getTextWidthInPixels("가나다라마", fonts[i]).toString()
                + " A" + dc.getTextWidthInPixels("START", fonts[i]).toString();
            dc.drawText(w / 2, h * (0.25 + i * 0.09), F, line, C);
        }
        var nf = [Graphics.FONT_NUMBER_MILD, Graphics.FONT_NUMBER_MEDIUM, Graphics.FONT_NUMBER_HOT, Graphics.FONT_NUMBER_THAI_HOT];
        var nl = "N";
        for (var j = 0; j < nf.size(); j++) {
            nl += " " + dc.getFontHeight(nf[j]).toString();
        }
        dc.drawText(w / 2, h * 0.70, F, nl, C);
        dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h * 0.82, F, "사진 찍어 보내기", C);
    }
}

class FontCheckDelegate extends WatchUi.BehaviorDelegate {
    function initialize() {
        BehaviorDelegate.initialize();
    }

    function onBack() {
        WatchUi.popView(WatchUi.SLIDE_RIGHT);
        return true;
    }
}
