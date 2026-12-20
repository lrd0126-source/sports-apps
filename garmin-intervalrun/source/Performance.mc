import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

// Independent, compact history of properly completed workouts.
// Never extrapolate a race from short sprints or heavily rested repetitions.
module Performance {
    const KEY="interval_perf_v1";
    const MAX=60;
    const TREND=6;

    function list() {
        var a=Application.Storage.getValue(KEY);
        return a==null?[]:a;
    }

    function profileKey(runDist,runVal,restDist,restVal,count) {
        return (runDist?"D":"T")+runVal.toString()+"/"+
            (restVal==0?"N":(restDist?"D":"T"))+restVal.toString()+"/"+count.toString();
    }

    // Floor/ceil outward to five seconds, rather than implying precision.
    function low5(sec) { return (Math.floor(sec/5.0)*5).toNumber(); }
    function high5(sec) { return (Math.ceil(sec/5.0)*5).toNumber(); }
    function predict(pace,dist,sec,elapsed,count,minD,shortConfigured) {
        var reason=null;
        var rest=elapsed-sec;
        if (rest<0) { rest=0; }
        var ratio=sec>0?rest/sec.toFloat():99;
        if (count<3) { reason="3회 이상 필요"; }
        else if (shortConfigured || minD<350) { reason="짧은 구간 제외"; }
        else if (dist<2000) { reason="질주 2km 이상"; }
        else if (ratio>1.25) { reason="휴식 비율 높음"; }
        else if (pace<150 || pace>900) { reason="페이스 범위 밖"; }
        if (reason!=null) { return {"reason"=>reason,"times"=>null}; }

        // Scenario-based heuristic, not a validated race-performance model.
        // Greater recovery burden and less total fast running widen the range.
        var recovery=ratio/(1.0+ratio);
        var coverage=dist/5000.0;
        if (coverage>1.0) { coverage=1.0; }
        var low=1.02+0.07*recovery+0.02*(1.0-coverage);
        var high=1.08+0.14*recovery+0.05*(1.0-coverage);
        return {"reason"=>null,"times"=>[
            low5(pace*5*low), high5(pace*5*high),
            low5(pace*10*low*1.05), high5(pace*10*high*1.10)
        ]};
    }

    // Return null for partial, skipped, interrupted or bad-GPS data.
    // Weight pace by total actual distance, not the arithmetic mean of paces.
    function build(rec,runDist,runVal,restDist,restVal,count) {
        var reps=rec["reps"];
        if (reps==null || reps.size()!=count || count<1) { return null; }
        var dist=0; var sec=0; var minD=10000000;
        var hrSum=0.0; var hrTime=0;
        for (var i=0;i<reps.size();i++) {
            var r=reps[i];
            if (r==null || r.size()<4) { return null; }
            var d=r[2]; var t=r[3];
            if (d==null || t==null || d<20 || t<3 || r[0]<=0) { return null; }
            if (runDist && (d<runVal*0.85 || d>runVal*1.25)) { return null; }
            if (!runDist && (t<runVal*0.80 || t>runVal*1.25)) { return null; }
            dist+=d; sec+=t;
            if (d<minD) { minD=d; }
            if (r[1]!=null && r[1]>0) { hrSum+=r[1]*t; hrTime+=t; }
        }
        if (dist<=0 || sec<=0) { return null; }
        var rawPace=sec*1000.0/dist;
        if (rawPace<80 || rawPace>1800) { return null; }
        var p=Math.floor(rawPace+0.5).toNumber();
        var pred=predict(rawPace,dist,sec,rec["sec"],count,minD,runDist && runVal<400);
        return {
            "t"=>rec["t"],"key"=>profileKey(runDist,runVal,restDist,restVal,count),
            "pace"=>p,"dist"=>dist,"sec"=>sec,
            "hr"=>hrTime>0?Math.floor(hrSum/hrTime+0.5).toNumber():0,
            "times"=>pred["times"],"reason"=>pred["reason"],
            "previous"=>null,"base"=>p,"same"=>1,"trend"=>[p],"stored"=>true
        };
    }

    function add(p) {
        if (p==null) { return null; }
        var old=list();
        var rev=[p["pace"]];
        var same=1;
        for (var i=0;i<old.size() && i<MAX-1;i++) {
            var q=old[i];
            if (q["key"].equals(p["key"])) {
                if (p["previous"]==null) { p["previous"]=q["pace"]; }
                p["base"]=q["pace"];
                same++;
                if (rev.size()<TREND) { rev.add(q["pace"]); }
            }
        }
        var trend=[];
        for (var j=rev.size()-1;j>=0;j--) { trend.add(rev[j]); }
        p["same"]=same;
        p["trend"]=trend;
        var l=[p];
        for (var k=0;k<old.size() && l.size()<MAX;k++) { l.add(old[k]); }
        try {
            Application.Storage.setValue(KEY,l);
        } catch(e) {
            // FIT and recent history can still be saved if the separate
            // compact performance store is full.
            p["stored"]=false;
        }
        return p;
    }

    function countText() {
        return list().size().toString()+"회 기록";
    }

    function openMenu() {
        var a=list();
        var m=new IdleMenu({:title=>"성장 기록"});
        if (a.size()==0) {
            m.addItem(new IdleMenuItem("기록 없음","정상 완료 후 생성",-1,false,false));
        }
        for (var i=0;i<a.size();i++) {
            var p=a[i];
            m.addItem(new IdleMenuItem(p["t"],"질주 "+Fmt.time(p["pace"])+"/km",i,false,false));
        }
        WatchUi.pushView(m,new PerformanceMenuDelegate(m,a),WatchUi.SLIDE_LEFT);
    }

    function title(dc,str) {
        Draw.mid(dc,dc.getWidth()/2,dc.getHeight()*0.135,dc.getWidth()*0.75,
            dc.getHeight()*0.12,[Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],str,Draw.WHITE);
    }
    function deltaText(delta) {
        if (delta>0) { return delta.toString()+"초 단축"; }
        if (delta<0) { return (-delta).toString()+"초 증가"; }
        return "변화 없음";
    }
    function deltaColor(delta) {
        return delta>0?Draw.ACCENT:(delta<0?Draw.AMBER:Draw.MUTED);
    }
    function growth(dc,p) {
        var w=dc.getWidth(); var h=dc.getHeight(); var cx=w/2;
        title(dc,"성장 기록");
        Draw.caption(dc,cx,h*0.235,w*0.78,p["t"],Draw.MUTED);
        Draw.mid(dc,cx,h*0.395,w*0.85,h*0.26,
            [Graphics.FONT_NUMBER_HOT,Graphics.FONT_NUMBER_MEDIUM,Graphics.FONT_NUMBER_MILD,Graphics.FONT_LARGE],Fmt.time(p["pace"]),Draw.ACCENT);
        Draw.caption(dc,cx,h*0.55,w*0.80,"질주 평균 /km",Draw.MUTED);
        Draw.rule(dc,h*0.60,w*0.18,w*0.82);
        var prev=p["previous"];
        if (prev==null) {
            Draw.caption(dc,cx,h*0.675,w*0.80,"같은 조건 첫 기록",Draw.WHITE);
            Draw.caption(dc,cx,h*0.765,w*0.77,"다음부터 비교",Draw.MUTED);
        } else {
            var delta=prev-p["pace"];
            var base=p["base"];
            var pct=(base-p["pace"])*100.0/base;
            var sign=pct>0?"+":"";
            Draw.mid(dc,cx,h*0.67,w*0.83,h*0.11,
                [Graphics.FONT_TINY,Graphics.FONT_XTINY],"직전 "+deltaText(delta),deltaColor(delta));
            Draw.caption(dc,cx,h*0.765,w*0.76,"처음 대비 "+sign+pct.format("%.1f")+"%",deltaColor(base-p["pace"]));
        }
        if (!p["stored"]) { Draw.caption(dc,cx,h*0.855,w*0.65,"저장 실패",Draw.AMBER); }
        else { Draw.caption(dc,cx,h*0.855,w*0.65,"동일 조건 "+p["same"].toString()+"회",Draw.MUTED); }
    }
    function forecast(dc,p) {
        var w=dc.getWidth(); var h=dc.getHeight(); var cx=w/2;
        title(dc,"예상 기록");
        var t=p["times"];
        if (t==null) {
            Draw.mid(dc,cx,h*0.36,w*0.80,h*0.16,
                [Graphics.FONT_MEDIUM,Graphics.FONT_SMALL,Graphics.FONT_TINY],"자료 부족",Draw.AMBER);
            Draw.caption(dc,cx,h*0.51,w*0.82,p["reason"],Draw.MUTED);
            Draw.caption(dc,cx,h*0.66,w*0.80,"성장 기록은 유지",Draw.WHITE);
            return;
        }
        Draw.caption(dc,cx,h*0.245,w*0.72,"5 km",Draw.MUTED);
        Draw.mid(dc,cx,h*0.355,w*0.86,h*0.16,
            [Graphics.FONT_LARGE,Graphics.FONT_MEDIUM,Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],
            Fmt.time(t[0])+"~"+Fmt.time(t[1]),Draw.ACCENT);
        Draw.rule(dc,h*0.45,w*0.18,w*0.82);
        Draw.caption(dc,cx,h*0.54,w*0.72,"10 km",Draw.MUTED);
        Draw.mid(dc,cx,h*0.65,w*0.86,h*0.16,
            [Graphics.FONT_LARGE,Graphics.FONT_MEDIUM,Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],
            Fmt.time(t[2])+"~"+Fmt.time(t[3]),Draw.CYAN);
        Draw.caption(dc,cx,h*0.79,w*0.72,"참고용 추정",Draw.MUTED);
    }
    function trendPage(dc,p) {
        var w=dc.getWidth(); var h=dc.getHeight(); var cx=w/2;
        title(dc,"페이스 추세");
        var a=p["trend"]; var n=a.size();
        Draw.caption(dc,cx,h*0.235,w*0.78,"같은 조건 · 최근 "+n.toString()+"회",Draw.MUTED);
        if (n<2) {
            Draw.caption(dc,cx,h*0.48,w*0.80,"비교 데이터 대기",Draw.WHITE);
            Draw.caption(dc,cx,h*0.68,w*0.80,"2회 이상 필요",Draw.MUTED);
            return;
        }
        var minP=a[0]; var maxP=a[0];
        for (var i=1;i<n;i++) {
            if (a[i]<minP) { minP=a[i]; }
            if (a[i]>maxP) { maxP=a[i]; }
        }
        Draw.rule(dc,h*0.32,w*0.23,w*0.77);
        Draw.rule(dc,h*0.62,w*0.23,w*0.77);
        var px=0.0; var py=0.0;
        for (var j=0;j<n;j++) {
            var x=w*(0.23+0.54*j/(n-1).toFloat());
            var y=h*((maxP==minP)?0.47:(0.34+0.26*(a[j]-minP)/(maxP-minP).toFloat()));
            dc.setColor(Draw.ACCENT,Graphics.COLOR_TRANSPARENT);
            if (j>0) { dc.setPenWidth(3); dc.drawLine(px,py,x,y); }
            dc.fillCircle(x,y,j==n-1?w*0.014:w*0.009);
            px=x; py=y;
        }
        dc.setPenWidth(1);
        Draw.caption(dc,cx,h*0.695,w*0.80,Fmt.time(a[0])+" → "+Fmt.time(a[n-1]),Draw.WHITE);
        Draw.caption(dc,cx,h*0.79,w*0.74,"빠를수록 위",Draw.MUTED);
    }
}

class PerformanceMenuDelegate extends IdleMenuDelegate {
    var _records;
    function initialize(menu,records) { IdleMenuDelegate.initialize(menu); _records=records; }
    function onItem(item) {
        var i=item.getId() as Number;
        if (i<0 || i>=_records.size()) { return; }
        var v=new PerformanceView(_records[i]);
        WatchUi.pushView(v,new ResultDelegate(v),WatchUi.SLIDE_LEFT);
    }
}

class PerformanceView extends WatchUi.View {
    var _p;
    var _page=0;
    function initialize(p) { View.initialize(); _p=p; }
    function onShow() { IdlePower.arm(); }
    function scroll(dir) {
        _page+=dir;
        if (_page<0) { _page=0; }
        if (_page>2) { _page=2; }
        WatchUi.requestUpdate();
    }
    function onUpdate(dc as Graphics.Dc) as Void {
        Draw.clear(dc);
        if (_page==0) { Performance.growth(dc,_p); }
        else if (_page==1) { Performance.trendPage(dc,_p); }
        else { Performance.forecast(dc,_p); }
        if (_page<2) { Draw.arrow(dc,dc.getWidth()/2,dc.getHeight()*0.925,dc.getWidth()*0.014,true,Draw.MUTED); }
    }
}
