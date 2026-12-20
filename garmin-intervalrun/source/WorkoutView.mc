import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.Position;
import Toybox.WatchUi;

class WorkoutView extends WatchUi.View {
    var _e;
    function initialize(engine) { View.initialize(); _e=engine; }
    function onShow() {
        if (_e.paused || _e.state==ST_DONE) { IdlePower.arm(); }
        else { IdlePower.stop(); }
    }
    function phaseName(st) {
        if (st==ST_PREP) { return "준비"; }
        if (st==ST_RUN) { return "질주"; }
        if (st==ST_REST) { return "휴식"; }
        return "훈련 완료";
    }
    function phaseColor(st) {
        if (st==ST_PREP) { return Draw.AMBER; }
        if (st==ST_REST) { return Draw.CYAN; }
        if (st==ST_RUN && _e.usesTarget() && _e.behind) { return Draw.RED; }
        return Draw.ACCENT;
    }
    // Paired metrics leave the center for the glanceable countdown.
    function metrics(dc,leftName,leftValue,rightName,rightValue) {
        var w=dc.getWidth(); var h=dc.getHeight();
        Draw.rule(dc,h*0.60,w*0.20,w*0.80);
        dc.setColor(Draw.EDGE,Graphics.COLOR_TRANSPARENT);
        dc.drawLine(w/2,h*0.635,w/2,h*0.775);
        Draw.caption(dc,w*0.30,h*0.66,w*0.37,leftName,Draw.MUTED);
        Draw.caption(dc,w*0.70,h*0.66,w*0.37,rightName,Draw.MUTED);
        Draw.mid(dc,w*0.30,h*0.755,w*0.37,h*0.105,
            [Graphics.FONT_MEDIUM,Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],leftValue,Draw.WHITE);
        Draw.mid(dc,w*0.70,h*0.755,w*0.37,h*0.105,
            [Graphics.FONT_MEDIUM,Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],rightValue,Draw.WHITE);
    }
    function onUpdate(dc as Graphics.Dc) as Void {
        var w=dc.getWidth(); var h=dc.getHeight(); var cx=w/2;
        var st=_e.state; var color=phaseColor(st);
        var paused=_e.paused && st!=ST_DONE;
        var mainColor=paused?Draw.AMBER:color;
        var repTxt=_e.rep.toString()+"/"+_e.totalReps.toString();
        Draw.clear(dc);
        var marker=null;
        if (st==ST_RUN && _e.usesTarget() && !_e.arrived) { marker=_e.targetProgress; }
        Draw.progressRing(dc,st==ST_DONE?1.0:_e.progress,mainColor,marker);

        var title=phaseName(st);
        if (st!=ST_DONE && st!=ST_PREP) { title+="  "+repTxt; }
        var secondary="";
        if (paused) {
            secondary=title; title="일시정지";
        } else if (st==ST_DONE) {
            var avgHr=_e.avgHr();
            secondary="평균 심박 "+(avgHr>0?avgHr.toString():"--");
        } else if (st==ST_PREP) { secondary=_e.totalReps.toString()+"회 반복"; }
        else {
            var hr=_e.heartRate();
            secondary="심박 "+((hr!=null && hr>0)?hr.toString():"--");
        }
        Draw.mid(dc,cx,h*0.145,w*0.75,h*0.125,
            [Graphics.FONT_MEDIUM,Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],title,mainColor);
        Draw.caption(dc,cx,h*0.235,w*0.82,secondary,Draw.MUTED);

        var mainTxt; var unit;
        if (st==ST_DONE) {
            mainTxt=(_e.totalDist()/1000.0).format("%.2f"); unit="km · 총 거리";
        } else if (_e.remainIsDist) {
            var m=Math.ceil(_e.remain).toNumber();
            if (m>=1000) { mainTxt=(m/1000.0).format("%.2f"); unit="km"; }
            else { mainTxt=m.toString(); unit="m"; }
        } else {
            mainTxt=Fmt.time(Math.ceil(_e.remain)); unit=st==ST_PREP?"시작까지":"남은 시간";
        }
        var statusColor=Draw.MUTED;
        if (_e.usesTarget()) {
            if (_e.arrived) { unit="도착 · 대기"; statusColor=Draw.ACCENT; }
            else if (_e.targetRemain>0) {
                unit+=" · 목표 "+Fmt.time(Math.ceil(_e.targetRemain));
                statusColor=_e.behind?Draw.AMBER:Draw.ACCENT;
            } else { unit+=" · 초과 +"+Fmt.time(Math.floor(-_e.targetRemain)); statusColor=Draw.RED; }
        }
        Draw.mid(dc,cx,h*0.395,w*0.86,h*0.265,
            [Graphics.FONT_NUMBER_HOT,Graphics.FONT_NUMBER_MEDIUM,Graphics.FONT_NUMBER_MILD,Graphics.FONT_LARGE,Graphics.FONT_MEDIUM],mainTxt,Draw.WHITE);
        Draw.mid(dc,cx,h*0.55,w*0.82,h*0.11,[Graphics.FONT_TINY,Graphics.FONT_XTINY],unit,statusColor);
        if (st==ST_PREP) {
            var pos=Position.getInfo();
            var ready=pos!=null && pos.accuracy!=null && pos.accuracy>=Position.QUALITY_USABLE;
            Draw.rule(dc,h*0.60,w*0.20,w*0.80);
            Draw.mid(dc,cx,h*0.685,w*0.78,h*0.13,
                [Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],ready?"GPS 연결":"GPS 수신 중",ready?Draw.ACCENT:Draw.AMBER);
            Draw.caption(dc,cx,h*0.825,w*0.72,"BACK 길게 취소",Draw.MUTED);
        } else if (st==ST_DONE) {
            metrics(dc,"운동 시간",Fmt.time(_e.workSeconds()),"평균 /km",Fmt.pace(_e.totalAvgSpeed()));
            Draw.caption(dc,cx,h*0.86,w*0.73,"START 저장",Draw.ACCENT);
        } else {
            metrics(dc,"현재 /km",Fmt.pace(_e.speed()),"구간평균",Fmt.pace(_e.phaseAvgSpeed()));
            // On the 265S, long totals may need one fewer decimal place.
            // The result screen still keeps the full distance precision.
            var duration=Fmt.time(_e.workSeconds());
            var total=Fmt.dist(_e.totalDist().toNumber())+" "+duration;
            var ff=Graphics.FONT_XTINY;
            var sw=Draw.safeWidth(dc,cx,h*0.845,dc.getFontHeight(ff));
            if (_e.totalDist()>=1000 && dc.getTextWidthInPixels(total,ff)>sw) {
                total=(_e.totalDist()/1000.0).format("%.1f")+"km "+duration;
            }
            Draw.mid(dc,cx,h*0.845,w*0.75,h*0.10,
                [Graphics.FONT_XTINY],paused?"BACK 길게 취소":total,Draw.MUTED);
        }
    }
}
