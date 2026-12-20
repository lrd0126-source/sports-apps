import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

// ===== 최근 기록 (최대 5개) =====
module History {

    const MAX = 5;

    function list() {
        var l = Application.Storage.getValue("history");
        return (l == null) ? [] : l;
    }

    function add(rec) {
        var old = list();
        var l = [rec];
        for (var i = 0; i < old.size() && l.size() < MAX; i++) {
            l.add(old[i]);
        }
        Settings.set("history", l);
    }

    function avgPace(rec) {
        var d = rec["dist"];
        if (d == null || d < 10) {
            return "--:--";
        }
        return Fmt.time(rec["sec"] * 1000 / d);
    }

    function openMenu() {
        var l = list();
        var m = new IdleMenu({:title => "최근 기록"});
        if (l.size() == 0) {
            m.addItem(new IdleMenuItem("기록 없음", null, -1, false, false));
        }
        for (var i = 0; i < l.size(); i++) {
            var r = l[i];
            m.addItem(new IdleMenuItem(
                r["t"],
                Fmt.dist(r["dist"]) + " · " + avgPace(r) + "/km",
                i, false, false));
        }
        WatchUi.pushView(m, new HistoryMenuDelegate(m), WatchUi.SLIDE_LEFT);
    }
}

class HistoryMenuDelegate extends IdleMenuDelegate {

    function initialize(menu) {
        IdleMenuDelegate.initialize(menu);
    }

    function onItem(item) {
        var idx = item.getId() as Number;
        var l = History.list();
        if (idx >= 0 && idx < l.size()) {
            var v = new ResultView(l[idx]);
            WatchUi.pushView(v, new ResultDelegate(v), WatchUi.SLIDE_LEFT);
        }
    }
}

// ===== 결과 화면 (운동 직후 / 최근 기록에서) =====
class ResultView extends WatchUi.View {
    const ROWS=4;
    var _rec;
    var _page=0;
    function initialize(rec) { View.initialize(); _rec=rec; }
    function onShow() { IdlePower.arm(); }
    function extraPages() {
        if (_rec["perf"]!=null) { return 2; }
        return _rec["perfNote"]!=null?1:0;
    }
    function pageCount() {
        var n=_rec["reps"].size();
        return 2+extraPages()+((n==0)?1:(n+ROWS-1)/ROWS);
    }
    function scroll(dir) {
        _page+=dir;
        if (_page<0) { _page=0; }
        if (_page>=pageCount()) { _page=pageCount()-1; }
        WatchUi.requestUpdate();
    }
    function footer(dc) {
        var w=dc.getWidth(); var h=dc.getHeight();
        Draw.caption(dc,w/2,h*0.865,w*0.66,(_page+1).toString()+"/"+pageCount().toString(),Draw.MUTED);
        if (_page+1<pageCount()) { Draw.arrow(dc,w/2,h*0.925,w*0.014,true,Draw.MUTED); }
    }
    function summary(dc) {
        var w=dc.getWidth(); var h=dc.getHeight(); var cx=w/2;
        Draw.caption(dc,cx,h*0.135,w*0.75,_rec["t"],Draw.MUTED);
        Draw.mid(dc,cx,h*0.23,w*0.76,h*0.12,
            [Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],"총 거리",Draw.ACCENT);
        Draw.mid(dc,cx,h*0.395,w*0.86,h*0.255,
            [Graphics.FONT_NUMBER_HOT,Graphics.FONT_NUMBER_MEDIUM,Graphics.FONT_NUMBER_MILD,Graphics.FONT_LARGE],
            (_rec["dist"]/1000.0).format("%.2f"),Draw.WHITE);
        var hr=_rec["hr"];
        Draw.caption(dc,cx,h*0.55,w*0.80,"km · 심박 "+((hr!=null && hr>0)?hr.toString():"--"),Draw.MUTED);
        Draw.rule(dc,h*0.60,w*0.18,w*0.82);
        Draw.caption(dc,w*0.30,h*0.66,w*0.34,"시간",Draw.MUTED);
        Draw.caption(dc,w*0.70,h*0.66,w*0.34,"평균 /km",Draw.MUTED);
        Draw.mid(dc,w*0.30,h*0.755,w*0.37,h*0.11,
            [Graphics.FONT_MEDIUM,Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],Fmt.time(_rec["sec"]),Draw.WHITE);
        Draw.mid(dc,w*0.70,h*0.755,w*0.37,h*0.11,
            [Graphics.FONT_MEDIUM,Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],History.avgPace(_rec),Draw.ACCENT);
        Draw.caption(dc,cx,h*0.865,w*0.65,"DOWN 상세",Draw.MUTED);
    }
    function planPage(dc) {
        var w=dc.getWidth(); var h=dc.getHeight(); var cx=w/2;
        var plan=_rec["plan"]; var target="없음";
        var at=plan.find(" @");
        if (at!=null) { target=plan.substring(at+2,plan.length())+"/km"; plan=plan.substring(0,at); }
        var run=plan; var rest="--";
        var slash=plan.find(" / ");
        if (slash!=null) { run=plan.substring(0,slash); rest=plan.substring(slash+3,plan.length()); }
        Draw.mid(dc,cx,h*0.13,w*0.72,h*0.12,[Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],"훈련 구성",Draw.WHITE);
        Draw.caption(dc,cx,h*0.245,w*0.73,"질주",Draw.MUTED);
        Draw.mid(dc,cx,h*0.335,w*0.80,h*0.14,[Graphics.FONT_LARGE,Graphics.FONT_MEDIUM,Graphics.FONT_SMALL,Graphics.FONT_TINY],run,Draw.ACCENT);
        Draw.rule(dc,h*0.418,w*0.21,w*0.79);
        Draw.caption(dc,cx,h*0.475,w*0.75,"휴식",Draw.MUTED);
        Draw.mid(dc,cx,h*0.565,w*0.77,h*0.12,[Graphics.FONT_MEDIUM,Graphics.FONT_SMALL,Graphics.FONT_TINY],rest,Draw.CYAN);
        Draw.caption(dc,cx,h*0.67,w*0.78,"목표 페이스",Draw.MUTED);
        Draw.mid(dc,cx,h*0.755,w*0.74,h*0.11,[Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],target,Draw.WHITE);
        footer(dc);
    }
    function splitPage(dc) {
        var w=dc.getWidth(); var h=dc.getHeight(); var cx=w/2;
        var reps=_rec["reps"];
        Draw.mid(dc,cx,h*0.135,w*0.74,h*0.12,[Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],"회차별 기록",Draw.WHITE);
        if (reps.size()==0) {
            Draw.caption(dc,cx,h*0.50,w*0.82,"회차 기록 없음",Draw.MUTED);
            footer(dc); return;
        }
        Draw.caption(dc,w*0.26,h*0.26,w*0.21,"회차",Draw.MUTED);
        Draw.caption(dc,cx,h*0.26,w*0.29,"/km",Draw.MUTED);
        Draw.caption(dc,w*0.74,h*0.26,w*0.21,"심박",Draw.MUTED);
        Draw.rule(dc,h*0.32,w*0.17,w*0.83);
        var start=(_page-2-extraPages())*ROWS;
        for (var k=0;k<ROWS;k++) {
            var i=start+k;
            if (i>=reps.size()) { break; }
            var r=reps[i];
            var y=h*(0.383+k*0.109);
            if (k%2==0) { Draw.card(dc,w*0.15,y-h*0.047,w*0.70,h*0.094,Draw.PANEL); }
            Draw.mid(dc,w*0.26,y,w*0.20,h*0.10,[Graphics.FONT_TINY,Graphics.FONT_XTINY],(i+1).format("%02d"),Draw.MUTED);
            Draw.mid(dc,cx,y,w*0.29,h*0.10,[Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],
                r[0]>0?Fmt.time(r[0]):"--:--",Draw.ACCENT);
            Draw.mid(dc,w*0.74,y,w*0.21,h*0.10,[Graphics.FONT_TINY,Graphics.FONT_XTINY],r[1]>0?r[1].toString():"--",Draw.WHITE);
        }
        footer(dc);
    }
    function onUpdate(dc as Graphics.Dc) as Void {
        Draw.clear(dc);
        var perf=_rec["perf"];
        if (_page==0) { summary(dc); }
        else if (perf!=null && _page==1) {
            Performance.growth(dc,perf);
            Draw.arrow(dc,dc.getWidth()/2,dc.getHeight()*0.925,dc.getWidth()*0.014,true,Draw.MUTED);
        } else if (perf!=null && _page==2) {
            Performance.forecast(dc,perf); footer(dc);
        } else if (perf==null && _rec["perfNote"]!=null && _page==1) {
            var w=dc.getWidth(); var h=dc.getHeight(); var cx=w/2;
            Performance.title(dc,"성장 제외");
            Draw.mid(dc,cx,h*0.42,w*0.82,h*0.15,
                [Graphics.FONT_MEDIUM,Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],_rec["perfNote"],Draw.AMBER);
            Draw.caption(dc,cx,h*0.65,w*0.82,"최근 기록만 저장",Draw.MUTED);
            footer(dc);
        } else if (_page==1+extraPages()) { planPage(dc); }
        else { splitPage(dc); }
    }
}

class ResultDelegate extends WatchUi.BehaviorDelegate {

    var _v;
    var _openedAt;

    function initialize(v) {
        BehaviorDelegate.initialize();
        _v = v;
        _openedAt = System.getTimer();
    }

    // BACK 길게 눌러 종료한 직후, 손 뗄 때 결과화면이 바로 닫히지 않게 1초 보호
    function onKeyPressed(evt) { IdlePower.touch(); return false; }
    function onTap(evt) { IdlePower.touch(); return false; }
    function onSwipe(evt) { IdlePower.touch(); return false; }
    function onHold(evt) { IdlePower.touch(); return false; }

    function justOpened() {
        return System.getTimer() - _openedAt < 1000;
    }

    function onNextPage() {
        IdlePower.touch();
        _v.scroll(1);
        return true;
    }

    function onPreviousPage() {
        IdlePower.touch();
        _v.scroll(-1);
        return true;
    }

    function onSelect() {
        IdlePower.touch();
        if (!justOpened()) {
            WatchUi.popView(WatchUi.SLIDE_RIGHT);
        }
        return true;
    }

    function onBack() {
        IdlePower.touch();
        if (!justOpened()) {
            WatchUi.popView(WatchUi.SLIDE_RIGHT);
        }
        return true;
    }
}
