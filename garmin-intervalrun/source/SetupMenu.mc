import Toybox.System;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

// ===== 첫 화면: 설정 메뉴 =====
class SetupMenu extends IdleMenu {

    function initialize() {
        IdleMenu.initialize({:title => "인터벌"});
        addItem(new IdleMenuItem("시작하기", "", :start, false, false));
        addItem(new IdleMenuItem("최근 기록", "최근 5회", :history, false, false));
        addItem(new IdleMenuItem("성장 기록", Performance.countText(), :performance, false, false));
        addItem(new IdleMenuItem("반복 횟수", "", :reps, false, false));
        addItem(new IdleMenuItem("질주", "", :run, false, false));
        addItem(new IdleMenuItem("질주 기준", "", :runMode, false, false));
        addItem(new IdleMenuItem("목표 페이스", "", :targetPace, false, false));
        addItem(new IdleMenuItem("불완전 휴식", "", :rest, false, false));
        addItem(new IdleMenuItem("휴식 기준", "", :restMode, false, false));
        addItem(new IdleMenuItem("준비 카운트", "", :prep, false, false));
        addItem(new IdleMenuItem("중간 알림음", "", :half, true, Settings.get("half")));
        addItem(new IdleMenuItem("진동", "", :vibe, true, Settings.get("vibe")));
        refresh();
    }

    // Start is a dedicated workout preview; DOWN opens the existing menu.
    function tapIndex(y) {
        if (_index!=0) { return IdleMenu.tapIndex(y); }
        if (_height<=0) { return false; }
        if (y>=_height*0.735 && y<_height*0.84) { return true; }
        if (y>=_height*0.84 && y<_height*0.96) {
            _index=1;
            WatchUi.requestUpdate();
        }
        return false;
    }
    function onShow() {
        IdleMenu.onShow();
        setSub(:performance, Performance.countText());
    }
    function onUpdate(dc as Graphics.Dc) as Void {
        if (_index!=0) { IdleMenu.onUpdate(dc); return; }
        var w=dc.getWidth(); var h=dc.getHeight(); var cx=w/2;
        _height=h;
        Draw.clear(dc);
        Draw.mid(dc,cx,h*0.13,w*0.70,h*0.13,
            [Graphics.FONT_MEDIUM,Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],"인터벌",Draw.WHITE);
        Draw.mid(dc,cx,h*0.29,w*0.70,h*0.225,
            [Graphics.FONT_NUMBER_HOT,Graphics.FONT_NUMBER_MEDIUM,Graphics.FONT_NUMBER_MILD,Graphics.FONT_LARGE],Settings.get("reps").toString(),Draw.ACCENT);
        Draw.caption(dc,cx,h*0.435,w*0.68,"회 반복",Draw.MUTED);
        Draw.rule(dc,h*0.48,w*0.18,w*0.82);
        Draw.caption(dc,w*0.30,h*0.535,w*0.34,"질주",Draw.MUTED);
        Draw.caption(dc,w*0.70,h*0.535,w*0.34,"휴식",Draw.MUTED);
        Draw.mid(dc,w*0.30,h*0.615,w*0.36,h*0.105,
            [Graphics.FONT_MEDIUM,Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],runText(),Draw.WHITE);
        Draw.mid(dc,w*0.70,h*0.615,w*0.36,h*0.105,
            [Graphics.FONT_MEDIUM,Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],restText(),Draw.WHITE);
        var tp=Settings.get("targetPace");
        var target=tp==0?"목표 페이스 없음":(Settings.get("runMode")==0?"목표 "+Fmt.time(tp)+"/km":"목표: 거리 질주만");
        Draw.caption(dc,cx,h*0.695,w*0.78,target,Draw.MUTED);
        Draw.card(dc,w*0.215,h*0.735,w*0.57,h*0.105,Draw.ACCENT);
        Draw.mid(dc,cx,h*0.787,w*0.52,h*0.105,[Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],
            "START 시작",Graphics.COLOR_BLACK);
        Draw.caption(dc,cx,h*0.878,w*0.62,"기록·설정",Draw.MUTED);
        Draw.arrow(dc,cx,h*0.935,w*0.014,true,Draw.MUTED);
    }

    function setSub(id, text) {
        var idx = findItemById(id);
        if (idx >= 0) {
            getItem(idx).setSubLabel(text);
        }
    }

    function runText() {
        if (Settings.get("runMode") == 0) {
            return Fmt.dist(Settings.get("runDist"));
        }
        return Fmt.time(Settings.get("runTime"));
    }

    function restText() {
        var isDist = Settings.get("restMode") == 0;
        var v = isDist ? Settings.get("restDist") : Settings.get("restTime");
        if (v == 0) {
            return "없음";
        }
        return isDist ? Fmt.dist(v) : Fmt.time(v);
    }

    function refresh() {
        var reps = Settings.get("reps").toString();
        var tp0 = Settings.get("targetPace");
        setSub(:start, reps + "x " + runText() + " / 휴식 " + restText() + ((tp0 == 0) ? "" : " @" + Fmt.time(tp0)));
        setSub(:reps, reps + "회");
        setSub(:run, runText());
        setSub(:runMode, Settings.get("runMode") == 0 ? "거리" : "시간");
        setSub(:rest, restText());
        setSub(:restMode, Settings.get("restMode") == 0 ? "거리" : "시간");
        setSub(:prep, Settings.get("prep").toString() + "초");
        var tp = Settings.get("targetPace");
        var tpTxt = "끔";
        if (tp != 0) {
            tpTxt = Fmt.time(tp) + " /km";
            if (Settings.get("runMode") == 0) {
                tpTxt += " · " + Fmt.time(Settings.get("runDist") * tp / 1000);
            } else {
                tpTxt += " (거리 질주만)";
            }
        }
        setSub(:targetPace, tpTxt);
        WatchUi.requestUpdate();
    }
}

class SetupDelegate extends IdleMenuDelegate {

    var _menu;

    function initialize(menu) {
        IdleMenuDelegate.initialize(menu);
        _menu = menu;
    }

    function back() { IdlePower.stop(); System.exit(); }

    function onItem(item) {
        var id = item.getId();

        if (id == :start) {
            var engine = new IntervalEngine();
            WatchUi.pushView(new WorkoutView(engine), new WorkoutDelegate(engine), WatchUi.SLIDE_UP);
            engine.begin();

        } else if (id == :history) {
            History.openMenu();

        } else if (id == :performance) {
            Performance.openMenu();

        } else if (id == :reps) {
            openPicker("반복 횟수", "reps", 1, 50, 1, :count);

        } else if (id == :run) {
            if (Settings.get("runMode") == 0) {
                openPicker("질주 거리", "runDist", 50, 10000, 50, :dist);
            } else {
                openPicker("질주 시간", "runTime", 5, 1200, 5, :time);
            }

        } else if (id == :rest) {
            if (Settings.get("restMode") == 0) {
                openPicker("휴식 거리", "restDist", 0, 5000, 50, :dist);
            } else {
                openPicker("휴식 시간", "restTime", 0, 1200, 5, :time);
            }

        } else if (id == :runMode) {
            Settings.set("runMode", 1 - Settings.get("runMode"));
            _menu.refresh();

        } else if (id == :restMode) {
            Settings.set("restMode", 1 - Settings.get("restMode"));
            _menu.refresh();

        } else if (id == :targetPace) {
            // 145 = 끔, 2:30 ~ 10:00 /km, 5초 단위
            openPicker("목표 페이스 /km", "targetPace", 145, 600, 5, :pace);

        } else if (id == :prep) {
            openPicker("준비 카운트", "prep", 3, 30, 1, :sec);

        } else if (id == :half) {
            Settings.set("half", item.isEnabled());

        } else if (id == :vibe) {
            Settings.set("vibe", item.isEnabled());
        }
    }

    function openPicker(title, key, min, max, step, fmt) {
        var factory = new NumberFactory(min, max, step, fmt);
        var picker = new IdlePicker(title, factory, factory.getIndex(Settings.get(key)));
        WatchUi.pushView(picker, new ValuePickerDelegate(picker, key, _menu), WatchUi.SLIDE_LEFT);
    }
}

// ===== 숫자 선택기 =====
class NumberFactory {

    var _start;
    var _stop;
    var _step;
    var _fmt;

    function initialize(start, stop, step, fmt) {
        _start = start;
        _stop = stop;
        _step = step;
        _fmt = fmt;
    }

    function getSize() {
        return (_stop - _start) / _step + 1;
    }

    function getValue(index) {
        return _start + index * _step;
    }

    function getIndex(value) {
        var i = (value - _start) / _step;
        if (i < 0) { i = 0; }
        if (i >= getSize()) { i = getSize() - 1; }
        return i;
    }

    function label(v) {
        if (_fmt == :count) { return v.toString() + "회"; }
        if (_fmt == :sec)   { return v.toString() + "초"; }
        if (_fmt == :pace)  { return (v == 145) ? "끔" : Fmt.time(v); }
        if (v == 0)         { return "없음"; }
        if (_fmt == :dist)  { return Fmt.dist(v); }
        return Fmt.time(v);
    }


}

class ValuePickerDelegate extends IdlePickerDelegate {

    var _key;
    var _menu;

    function initialize(picker, key, menu) {
        IdlePickerDelegate.initialize(picker);
        _key = key;
        _menu = menu;
    }

    function accept() {
        var v = _picker.value();
        if (_key.equals("targetPace") && v == 145) {
            v = 0;   // 끔
        }
        Settings.set(_key, v);
        _menu.refresh();
        WatchUi.popView(WatchUi.SLIDE_RIGHT);
        return true;
    }

    function cancel() {
        WatchUi.popView(WatchUi.SLIDE_RIGHT);
        return true;
    }
}
