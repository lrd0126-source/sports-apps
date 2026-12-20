import Toybox.Graphics;
import Toybox.Timer;
import Toybox.WatchUi;
import Toybox.Lang;

// AMOLED: black pixels and no periodic screen redraw while idle.
// The device firmware, not this app, controls actual display power.
module IdlePower {
    const TIMEOUT_MS = 3600000;
    var _timer = null;
    var _enabled = false;
    var _sleeping = false;

    function arm() {
        _enabled = true;
        touch();
    }

    function stop() {
        _enabled = false;
        if (_timer != null) {
            _timer.stop();
            _timer = null;
        }
    }

    function touch() {
        if (!_enabled || _sleeping) { return; }
        if (_timer == null) { _timer = new Timer.Timer(); }
        else { _timer.stop(); }
        _timer.start(new Lang.Method(IdlePower, :expire), TIMEOUT_MS, false);
    }

    function isSleeping() { return _sleeping; }

    function expire() as Void {
        if (!_enabled || _sleeping) { return; }
        _sleeping = true;
        _timer = null;
        WatchUi.pushView(new IdleBlackView(), new IdleWakeDelegate(), WatchUi.SLIDE_IMMEDIATE);
    }

    function wake() {
        if (!_sleeping) { return; }
        _sleeping = false;
        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        // The exposed view's onShow restores its normal idle policy.
        touch();
    }
}

class IdleBlackView extends WatchUi.View {
    function initialize() { View.initialize(); }
    function onUpdate(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
    }
}

// Wake on a completed key/touch event; never forward that event.
class IdleWakeDelegate extends WatchUi.InputDelegate {
    function initialize() { InputDelegate.initialize(); }
    function onKey(evt) { IdlePower.wake(); return true; }
    function onTap(evt) { IdlePower.wake(); return true; }
    function onSwipe(evt) { IdlePower.wake(); return true; }
    function onHold(evt) { return true; }
    function onRelease(evt) { IdlePower.wake(); return true; }
}

// Native Menu2 / Picker hide ordinary scroll input from applications.
// These lightweight equivalents expose every navigation event so a scroll
// also resets the timeout. Existing setting IDs, values and callbacks remain.
class IdleMenuItem {
    var _label;
    var _sub;
    var _id;
    var _toggle;
    var _enabled;

    function initialize(label, sub, id, toggle, enabled) {
        _label = label; _sub = sub; _id = id;
        _toggle = toggle; _enabled = enabled;
    }
    function getId() { return _id; }
    function setSubLabel(value) { _sub = value; }
    function getLabel() { return _label; }
    function getSubLabel() {
        if (_toggle) { return _enabled ? "켜짐" : "꺼짐"; }
        return _sub;
    }
    function isEnabled() { return _enabled; }
    function toggle() { if (_toggle) { _enabled = !_enabled; } }
}

class IdleMenu extends WatchUi.View {
    var _title;
    var _items = [];
    var _index = 0;
    var _height = 0;

    function initialize(options) {
        View.initialize();
        _title = options[:title];
    }
    function onShow() { IdlePower.arm(); }
    function addItem(item) { _items.add(item); }
    function findItemById(id) {
        for (var i = 0; i < _items.size(); i++) {
            if (_items[i].getId() == id) { return i; }
        }
        return -1;
    }
    function getItem(i) { return _items[i]; }
    function move(dir) {
        if (_items.size() == 0) { return; }
        _index = (_index + dir + _items.size()) % _items.size();
        WatchUi.requestUpdate();
    }
    function selected() {
        if (_items.size() == 0) { return null; }
        return _items[_index];
    }
    function tapIndex(y) {
        if (_height<=0 || y<_height*0.18 || y>=_height*0.83) { return false; }
        var offset=0;
        if (y<_height*0.335) { offset=-1; }
        else if (y>=_height*0.655) { offset=1; }
        var idx=_index+offset;
        if (idx<0 || idx>=_items.size()) { return false; }
        _index=idx;
        WatchUi.requestUpdate();
        return offset==0;
    }
    function onUpdate(dc as Graphics.Dc) as Void {
        var w=dc.getWidth(); var h=dc.getHeight(); var cx=w/2;
        _height=h;
        Draw.clear(dc);
        Draw.mid(dc,cx,h*0.13,w*0.70,h*0.12,[Graphics.FONT_TINY,Graphics.FONT_XTINY],_title,Draw.MUTED);
        if (_items.size()==0) { return; }
        if (_index>0) {
            Draw.mid(dc,cx,h*0.255,w*0.75,h*0.11,[Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],
                _items[_index-1].getLabel(),Draw.MUTED);
        }
        Draw.card(dc,w*0.075,h*0.335,w*0.85,h*0.315,Draw.PANEL);
        dc.setColor(Draw.ACCENT,Graphics.COLOR_BLACK);
        dc.fillRoundedRectangle(w*0.10,h*0.41,w*0.012,h*0.16,w*0.006);
        var item=_items[_index];
        var sub=item.getSubLabel();
        var hasSub=sub!=null && sub.length()>0;
        Draw.mid(dc,cx,h*(hasSub?0.435:0.49),w*0.76,h*0.14,
            [Graphics.FONT_MEDIUM,Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],item.getLabel(),Draw.WHITE);
        if (hasSub) {
            Draw.mid(dc,cx,h*0.555,w*0.76,h*0.12,
                [Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],sub,Draw.ACCENT);
        }
        if (_index+1<_items.size()) {
            Draw.mid(dc,cx,h*0.735,w*0.75,h*0.11,[Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],
                _items[_index+1].getLabel(),Draw.MUTED);
        }
        Draw.caption(dc,cx,h*0.865,w*0.60,(_index+1).toString()+"/"+_items.size().toString(),Draw.MUTED);
    }
}

class IdleMenuDelegate extends WatchUi.InputDelegate {
    var _idleMenu;
    function initialize(menu) { InputDelegate.initialize(); _idleMenu = menu; }
    function choose() {
        var item = _idleMenu.selected();
        if (item != null) {
            item.toggle();
            onItem(item);
            WatchUi.requestUpdate();
        }
    }
    function onItem(item) {}
    function back() { WatchUi.popView(WatchUi.SLIDE_RIGHT); }
    function onKeyPressed(evt) { IdlePower.touch(); return false; }
    function onKey(evt) {
        IdlePower.touch();
        var k = evt.getKey();
        if (k == WatchUi.KEY_UP) { _idleMenu.move(-1); }
        else if (k == WatchUi.KEY_DOWN) { _idleMenu.move(1); }
        else if (k == WatchUi.KEY_ENTER) { choose(); }
        else if (k == WatchUi.KEY_ESC) { back(); }
        else { return false; }
        return true;
    }
    function onTap(evt) {
        IdlePower.touch();
        if (_idleMenu.tapIndex(evt.getCoordinates()[1])) { choose(); }
        return true;
    }
    function onSwipe(evt) {
        IdlePower.touch();
        var d = evt.getDirection();
        if (d == WatchUi.SWIPE_UP) { _idleMenu.move(1); }
        else if (d == WatchUi.SWIPE_DOWN) { _idleMenu.move(-1); }
        else if (d == WatchUi.SWIPE_RIGHT) { back(); }
        return true;
    }
    function onHold(evt) { IdlePower.touch(); return true; }
    function onRelease(evt) { IdlePower.touch(); return true; }
}

class IdlePicker extends WatchUi.View {
    var _title;
    var _factory;
    var _index;
    var _height = 0;
    function initialize(title, factory, index) {
        View.initialize();
        _title = title; _factory = factory; _index = index;
    }
    function onShow() { IdlePower.arm(); }
    function move(dir) {
        _index += dir;
        if (_index < 0) { _index = 0; }
        if (_index >= _factory.getSize()) { _index = _factory.getSize()-1; }
        WatchUi.requestUpdate();
    }
    function value() { return _factory.getValue(_index); }
    function tapAction(y) {
        if (y < _height*0.36) { move(-1); return false; }
        if (y > _height*0.64) { move(1); return false; }
        return true;
    }
    function onUpdate(dc as Graphics.Dc) as Void {
        var w=dc.getWidth(); var h=dc.getHeight(); var cx=w/2;
        _height=h;
        Draw.clear(dc);
        Draw.mid(dc,cx,h*0.13,w*0.74,h*0.12,
            [Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],_title,Draw.WHITE);
        if (_index>0) {
            Draw.arrow(dc,cx,h*0.225,w*0.018,false,Draw.MUTED);
            Draw.mid(dc,cx,h*0.30,w*0.74,h*0.12,
                [Graphics.FONT_MEDIUM,Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],_factory.label(_factory.getValue(_index-1)),Draw.MUTED);
        }
        Draw.card(dc,w*0.105,h*0.375,w*0.79,h*0.25,Draw.PANEL);
        Draw.mid(dc,cx,h*0.50,w*0.74,h*0.19,
            [Graphics.FONT_LARGE,Graphics.FONT_MEDIUM,Graphics.FONT_SMALL,Graphics.FONT_TINY],_factory.label(value()),Draw.ACCENT);
        if (_index+1<_factory.getSize()) {
            Draw.mid(dc,cx,h*0.705,w*0.74,h*0.12,
                [Graphics.FONT_MEDIUM,Graphics.FONT_SMALL,Graphics.FONT_TINY,Graphics.FONT_XTINY],_factory.label(_factory.getValue(_index+1)),Draw.MUTED);
            Draw.arrow(dc,cx,h*0.79,w*0.018,true,Draw.MUTED);
        }
        Draw.caption(dc,cx,h*0.87,w*0.68,"START 확인",Draw.ACCENT);
    }
}

class IdlePickerDelegate extends WatchUi.InputDelegate {
    var _picker;
    function initialize(picker) { InputDelegate.initialize(); _picker = picker; }
    function accept() {}
    function cancel() { WatchUi.popView(WatchUi.SLIDE_RIGHT); }
    function onKeyPressed(evt) { IdlePower.touch(); return false; }
    function onKey(evt) {
        IdlePower.touch();
        var k = evt.getKey();
        if (k == WatchUi.KEY_UP) { _picker.move(-1); }
        else if (k == WatchUi.KEY_DOWN) { _picker.move(1); }
        else if (k == WatchUi.KEY_ENTER) { accept(); }
        else if (k == WatchUi.KEY_ESC) { cancel(); }
        else { return false; }
        return true;
    }
    function onTap(evt) { IdlePower.touch(); if (_picker.tapAction(evt.getCoordinates()[1])) { accept(); } return true; }
    function onSwipe(evt) {
        IdlePower.touch();
        var d = evt.getDirection();
        if (d == WatchUi.SWIPE_UP) { _picker.move(1); }
        else if (d == WatchUi.SWIPE_DOWN) { _picker.move(-1); }
        else if (d == WatchUi.SWIPE_RIGHT) { cancel(); }
        return true;
    }
    function onHold(evt) { IdlePower.touch(); return true; }
    function onRelease(evt) { IdlePower.touch(); return true; }
}
