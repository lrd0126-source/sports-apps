"""
Monkey C 실행 의미론 + Toybox API 스텁.

가민 VM 과 맞춘 핵심 규칙
- Number 는 32비트 부호 정수: + - * 결과가 넘치면 랩어라운드, 정수 나눗셈은 0 방향 버림
- 잡을 수 있는 예외(MCException)와 잡을 수 없는 치명적 오류(MCFatal)를 구분.
  가민에서 null 참조, 배열 범위 초과, 타입 불일치, 없는 심볼 호출은 try/catch 로 잡히지 않고 앱이 죽는다.
- Application.Storage 는 값을 복사해서 저장하고, 허용되지 않는 타입은 거부
- 문자열 + 무엇이든 = 문자열 연결, 숫자 + 문자열은 치명적 오류로 취급(보수적)
"""
import copy
import os

from .transpile import transpile


class MCFatal(BaseException):
    """가민에서 앱을 즉시 종료시키는 오류 (catch 불가)"""


class MCException(Exception):
    """Lang.Exception 계열 (catch 가능)"""


class AppExit(BaseException):
    """System.exit()"""


class Sym(str):
    def __repr__(self):
        return ":" + self


def i32(x):
    x &= 0xFFFFFFFF
    return x - 0x100000000 if x >= 0x80000000 else x


def _isnum(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def _num_check(op, a, b):
    if not (_isnum(a) and _isnum(b)):
        raise MCFatal(f"UnexpectedTypeException: {type(a).__name__} {op} {type(b).__name__}")


def _arith(op, a, b, f):
    _num_check(op, a, b)
    r = f(a, b)
    if isinstance(a, int) and isinstance(b, int):
        r = i32(r)
    return r


def _tostr(v):
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, float):
        return f"{v:.6f}"
    if isinstance(v, Sym):
        return "symbol"
    return str(v)


def _add(a, b):
    if isinstance(a, str) and not isinstance(a, Sym):
        return a + _tostr(b)
    return _arith("+", a, b, lambda x, y: x + y)


def _sub(a, b):
    return _arith("-", a, b, lambda x, y: x - y)


def _mul(a, b):
    return _arith("*", a, b, lambda x, y: x * y)


def _div(a, b):
    _num_check("/", a, b)
    if b == 0:
        raise MCFatal("Divide by zero")
    if isinstance(a, int) and isinstance(b, int):
        q = abs(a) // abs(b)
        return i32(q if (a >= 0) == (b >= 0) else -q)
    return a / b


def _mod(a, b):
    _num_check("%", a, b)
    if not (isinstance(a, int) and isinstance(b, int)):
        raise MCFatal("% needs Number")
    if b == 0:
        raise MCFatal("Divide by zero")
    r = abs(a) % abs(b)
    return r if a >= 0 else -r


def _bor(a, b):
    if not (isinstance(a, int) and isinstance(b, int)) or isinstance(a, bool) or isinstance(b, bool):
        raise MCFatal("| needs Number")
    return i32(a | b)


def _band(a, b):
    if not (isinstance(a, int) and isinstance(b, int)) or isinstance(a, bool) or isinstance(b, bool):
        raise MCFatal("& needs Number")
    return i32(a & b)


def _neg(a):
    if not _isnum(a):
        raise MCFatal("unary - needs number")
    return i32(-a) if isinstance(a, int) else -a


STRING_EQ_WARNINGS = []


def _eq(a, b):
    if isinstance(a, str) and isinstance(b, str) and not isinstance(a, Sym) and not isinstance(b, Sym):
        # Monkey C 에서 문자열 == 는 내용 비교가 보장되지 않음 → .equals() 를 써야 함
        STRING_EQ_WARNINGS.append((a, b))
    if isinstance(a, bool) != isinstance(b, bool):
        return False
    if isinstance(a, Sym) != isinstance(b, Sym):
        return False
    return a == b


def _ne(a, b):
    return not _eq(a, b)


def _cmp(op, a, b, f):
    _num_check(op, a, b)
    return f(a, b)


def _lt(a, b): return _cmp("<", a, b, lambda x, y: x < y)
def _gt(a, b): return _cmp(">", a, b, lambda x, y: x > y)
def _le(a, b): return _cmp("<=", a, b, lambda x, y: x <= y)
def _ge(a, b): return _cmp(">=", a, b, lambda x, y: x >= y)


def _bool(v):
    if not isinstance(v, bool):
        raise MCFatal(f"UnexpectedTypeException: boolean expected, got {v!r}")
    return v


def _cond(v):
    if v is None:
        return False
    if isinstance(v, bool):
        return v
    raise MCFatal(f"UnexpectedTypeException: condition is {type(v).__name__}")


def _dict(pairs):
    d = {}
    for k, v in pairs:
        d[k] = v
    return d


def _idx(o, k):
    if o is None:
        raise MCFatal("Null reference (index)")
    if isinstance(o, list):
        if not isinstance(k, int) or isinstance(k, bool):
            raise MCFatal("UnexpectedTypeException: array index")
        if k < 0 or k >= len(o):
            raise MCFatal(f"Array Out Of Bounds: {k} / {len(o)}")
        return o[k]
    if isinstance(o, dict):
        return o.get(k)
    raise MCFatal(f"UnexpectedTypeException: cannot index {type(o).__name__}")


def _setidx(o, k, v):
    if o is None:
        raise MCFatal("Null reference (index set)")
    if isinstance(o, list):
        if not isinstance(k, int) or k < 0 or k >= len(o):
            raise MCFatal("Array Out Of Bounds (set)")
        o[k] = v
    elif isinstance(o, dict):
        o[k] = v
    else:
        raise MCFatal("UnexpectedTypeException: cannot index-assign")


def _get(o, name):
    if o is None:
        raise MCFatal(f"Null reference: .{name}")
    try:
        return getattr(o, name)
    except AttributeError:
        raise MCFatal(f"Symbol Not Found: .{name} on {type(o).__name__}")


def _set(o, name, v):
    if o is None:
        raise MCFatal(f"Null reference: .{name} =")
    setattr(o, name, v)


def _fmt(v, f):
    try:
        return f % v
    except Exception:
        raise MCFatal(f"format error {f}")


def _call(o, name, args):
    if o is None:
        raise MCFatal(f"Null reference calling .{name}()")
    if isinstance(o, bool):
        if name == "toString": return _tostr(o)
    elif isinstance(o, int) and not isinstance(o, bool):
        if name == "toString": return str(o)
        if name == "format": return _fmt(o, args[0])
        if name in ("toNumber", "toLong"): return o
        if name == "toFloat": return float(o)
        if name == "abs": return abs(o)
    elif isinstance(o, float):
        if name == "toNumber": return i32(int(o))
        if name == "toString": return _tostr(o)
        if name == "format": return _fmt(o, args[0])
        if name == "toFloat": return o
    elif isinstance(o, str):
        if name == "equals": return isinstance(args[0], str) and o == args[0]
        if name == "toString": return str(o)
        if name == "length": return len(o)
        if name == "find":
            i = o.find(args[0]); return None if i < 0 else i
        if name == "substring":
            a, b = args[0], args[1]
            if a is None: a = 0
            if b is None: b = len(o)
            if not (0 <= a <= b <= len(o)): raise MCFatal("substring out of range")
            return o[a:b]
        if name == "toNumber":
            try:
                return i32(int(o))
            except ValueError:
                return None
    elif isinstance(o, list):
        if name == "size": return len(o)
        if name == "add":
            o.append(args[0]); return o
        if name == "addAll":
            if not isinstance(args[0], list): raise MCFatal("addAll needs array")
            o.extend(args[0]); return o
        if name == "slice":
            a, b = args[0], (args[1] if len(args) > 1 else None)
            if a is None: a = 0
            return o[a:b] if b is not None else o[a:]
        if name == "indexOf": return o.index(args[0]) if args[0] in o else -1
    elif isinstance(o, dict):
        if name == "size": return len(o)
        if name == "get": return o.get(args[0])
        if name == "hasKey": return args[0] in o
        if name == "put":
            o[args[0]] = args[1]; return None
        if name == "keys": return list(o.keys())
        if name == "remove":
            o.pop(args[0], None); return None
    else:
        m = getattr(o, name, None)
        if m is not None and callable(m):
            return m(*args)
    raise MCFatal(f"Symbol Not Found: {type(o).__name__}.{name}()")


def _callf(f, args):
    if f is None or not callable(f):
        raise MCFatal("Symbol Not Found (function)")
    return f(*args)


def _new(cls, args):
    if not isinstance(cls, type):
        raise MCFatal("new on non-class")
    return cls(*args)


def _method(selfobj, sym):
    f = getattr(selfobj, str(sym), None)
    if f is None:
        raise MCFatal(f"method(:{sym}) not found")
    return f


TYPES = {
    "Number": lambda v: isinstance(v, int) and not isinstance(v, bool),
    "Long": lambda v: False,
    "Float": lambda v: isinstance(v, float),
    "Boolean": lambda v: isinstance(v, bool),
    "String": lambda v: isinstance(v, str) and not isinstance(v, Sym),
    "Array": lambda v: isinstance(v, list),
    "Dictionary": lambda v: isinstance(v, dict),
    "Symbol": lambda v: isinstance(v, Sym),
}


def _instanceof(v, t):
    if t in TYPES:
        return TYPES[t](v)
    return type(v).__name__ in (t, "C_" + t)


def _has(o, name):
    if isinstance(o, ToyboxRoot):
        return True
    return hasattr(o, name)


# ======================= Toybox 스텁 =======================

class MCBase:
    def __init__(self, *args):
        self._init_fields()
        init = getattr(self, "initialize", None)
        if init is not None:
            init(*args)

    def _init_fields(self):
        pass


class ToyboxRoot:
    pass


class NS:
    def __init__(self, **kw):
        self.__dict__.update(kw)


class Device:
    """워치 하드웨어 대역 (밀리초 단위 벽시계 유지)"""

    def __init__(self, boot_timer=5 * 60_000, wall_ms=1_700_000_000_000):
        self.timer = i32(boot_timer)
        self.wall_ms = wall_ms
        self.storage = {}
        self.storage_limit = None      # 직렬화 크기 한도 (바이트, None = 무제한)
        self.storage_writes = 0
        self.vibes = []
        self.sessions = []
        self.hr = 120
        self.vibrate_raises = False
        self.tone_raises = False
        self.tones = []
        self.backlight_calls = []       # 화면 켜기 요청 시각
        self.backlight_raises = False   # True: AMOLED 보호로 거절 (BacklightOnTooLongException)
        self.has_backlight = True
        # 앱 설정(properties.xml 기본값). 폰 Garmin Connect 앱에서 바꾸는 값
        self.properties = {"homeName": "", "awayName": ""}

    def advance(self, ms):
        self.timer = i32(self.timer + ms)
        self.wall_ms += ms

    def reboot(self, gap_ms, new_uptime_ms=0):
        self.wall_ms += gap_ms
        self.timer = i32(new_uptime_ms)

    def wall_s(self):
        return self.wall_ms // 1000


def _storable(v, depth=0):
    if depth > 20:
        return False
    if v is None or isinstance(v, (bool, int, float)):
        return True
    if isinstance(v, Sym):
        return False
    if isinstance(v, str):
        return True
    if isinstance(v, list):
        return all(_storable(x, depth + 1) for x in v)
    if isinstance(v, dict):
        return all(_storable(k, depth + 1) and _storable(x, depth + 1) for k, x in v.items())
    return False


def _size(v):
    if v is None or isinstance(v, bool):
        return 2
    if isinstance(v, (int, float)):
        return 5
    if isinstance(v, str):
        return 3 + len(v.encode())
    if isinstance(v, list):
        return 3 + sum(_size(x) for x in v)
    if isinstance(v, dict):
        return 3 + sum(_size(k) + _size(x) for k, x in v.items())
    return 8


def build_stubs(dev, ui):
    class Storage:
        @staticmethod
        def getValue(k):
            return copy.deepcopy(dev.storage.get(k))

        @staticmethod
        def setValue(k, v):
            if not _storable(v):
                raise MCException("UnexpectedTypeException: not storable")
            if dev.storage_limit is not None and _size(v) > dev.storage_limit:
                raise MCException("StorageFullException")
            dev.storage_writes += 1
            dev.storage[k] = copy.deepcopy(v)

        @staticmethod
        def deleteValue(k):
            dev.storage.pop(k, None)

    class Properties:
        @staticmethod
        def getValue(k):
            if k not in dev.properties:
                raise MCException("InvalidKeyException")
            return copy.deepcopy(dev.properties[k])

        @staticmethod
        def setValue(k, v):
            if k not in dev.properties:
                raise MCException("InvalidKeyException")
            if not _storable(v):
                raise MCException("UnexpectedTypeException")
            dev.properties[k] = copy.deepcopy(v)

    class AppBase(MCBase):
        pass

    class Moment:
        def __init__(self, s):
            self._s = s

        def value(self):
            return self._s

    def gregorian_info(moment, fmt):
        import datetime
        if not isinstance(moment, Moment):
            raise MCFatal("Gregorian.info needs Moment")
        t = datetime.datetime.fromtimestamp(moment.value() + 9 * 3600, datetime.timezone.utc)
        return NS(year=t.year, month=t.month, day=t.day, hour=t.hour, min=t.minute, sec=t.second)

    class VibeProfile:
        def __init__(self, duty, length):
            if not (0 <= duty <= 100) or length <= 0:
                raise MCFatal("bad VibeProfile")
            self.duty, self.length = duty, length

    class Attention_:
        VibeProfile_ = VibeProfile

        def vibrate(self, profile):
            if dev.vibrate_raises:
                raise MCException("vibration unavailable")
            if not isinstance(profile, list) or len(profile) > 8:
                raise MCFatal("vibrate profile must be array of <= 8")
            dev.vibes.append((dev.timer, len(profile)))

        TONE_LOUD_BEEP = 7

        def playTone(self, tone):
            if dev.tone_raises:
                raise MCException("tone unavailable")
            if not isinstance(tone, int):
                raise MCFatal("playTone needs a Tone")
            dev.tones.append((dev.timer, tone))

    att = Attention_()
    att.VibeProfile = VibeProfile

    def backlight(on):
        if not isinstance(on, (bool, float)):
            raise MCFatal("backlight needs Boolean or Float")
        if dev.backlight_raises:
            raise MCException("BacklightOnTooLongException")
        dev.backlight_calls.append(dev.timer)
    if dev.has_backlight:
        att.backlight = backlight

    class Session:
        def __init__(self, opts):
            if opts.get(Sym("sport")) is None:
                raise MCFatal("sport missing")
            self.sport = opts.get(Sym("sport"))
            self.rec = False
            self.result = None
            self.started = 0
            dev.sessions.append(self)

        def start(self):
            self.rec = True
            self.started += 1
            return True

        def stop(self):
            self.rec = False
            return True

        def save(self):
            if self.result is not None:
                raise MCFatal("session already closed")
            self.result = "saved"
            return True

        def discard(self):
            if self.result is not None:
                raise MCFatal("session already closed")
            self.result = "discarded"
            return True

        def isRecording(self):
            return self.rec

    class Timer_:
        def __init__(self):
            self.cb = None
            self.period = None
            ui.timers.append(self)

        def start(self, cb, period, repeat):
            self.cb, self.period, self.repeat = cb, period, repeat

        def stop(self):
            self.cb = None

    class ClockTime:
        def __init__(self):
            s = (dev.wall_ms // 1000) % 86400
            self.hour, self.min, self.sec = s // 3600, (s // 60) % 60, s % 60

    class SysNS:
        @staticmethod
        def getTimer():
            return dev.timer

        @staticmethod
        def exit():
            raise AppExit()

        @staticmethod
        def getClockTime():
            return ClockTime()

        @staticmethod
        def getDeviceSettings():
            return NS(screenWidth=416, screenHeight=416, isTouchScreen=True)

    # ---- WatchUi ----
    class View(MCBase):
        pass

    class BehaviorDelegate(MCBase):
        def onBack(self):
            return False

        def onSelect(self):
            return False

        def onNextPage(self):
            return False

        def onPreviousPage(self):
            return False

        def onMenu(self):
            return False

    class Menu2InputDelegate(MCBase):
        pass

    class ConfirmationDelegate(MCBase):
        pass

    class PickerDelegate(MCBase):
        pass

    class PickerFactory(MCBase):
        pass

    class Menu2:
        def __init__(self, opts):
            self.title = opts.get(Sym("title"))
            self.items = []

        def addItem(self, it):
            self.items.append(it)

        def findItemById(self, ident):
            for i, it in enumerate(self.items):
                if it.ident == ident:
                    return i
            return -1

        def setFocus(self, i):
            if not isinstance(i, int) or not (0 <= i < len(self.items)):
                raise MCFatal("setFocus out of range")
            self._cursor = i

    class MenuItem:
        def __init__(self, label, sub, ident, opts):
            if not isinstance(label, str):
                raise MCFatal("MenuItem label must be String")
            self.label, self.sub, self.ident = label, sub, ident

        def getId(self):
            return self.ident

        def getLabel(self):
            return self.label

        def setSubLabel(self, t):
            if t is not None and not isinstance(t, str):
                raise MCFatal("setSubLabel needs String")
            self.sub = t

    class ToggleMenuItem(MenuItem):
        def __init__(self, label, sub, ident, enabled, opts):
            super().__init__(label, sub, ident, opts)
            if not isinstance(enabled, bool):
                raise MCFatal("ToggleMenuItem enabled must be Boolean")
            self.enabled = enabled

        def isEnabled(self):
            return self.enabled

    class Confirmation:
        def __init__(self, msg):
            if not isinstance(msg, str):
                raise MCFatal("Confirmation needs String")
            self.msg = msg

    class Picker:
        def __init__(self, opts):
            self.pattern = opts.get(Sym("pattern"))
            self.defaults = opts.get(Sym("defaults"))
            for f in self.pattern:
                for i in range(f.getSize()):
                    f.getDrawable(i, i == 0)

    class Text:
        def __init__(self, opts):
            t = opts.get(Sym("text"))
            if not isinstance(t, str):
                raise MCFatal("Text needs String")
            self.text = t

    def _hide(v):
        f = getattr(v, "onHide", None)
        if f is not None:
            f()

    def _show(v):
        f = getattr(v, "onShow", None)
        if f is not None:
            f()

    def pushView(v, d, t):
        if ui.stack:
            _hide(ui.stack[-1][0])
        ui.stack.append((v, d))
        _show(v)
        return True

    def popView(t):
        if not ui.stack:
            raise MCFatal("popView on empty stack")
        old = ui.stack.pop()
        _hide(old[0])
        if ui.stack:
            _show(ui.stack[-1][0])

    def switchToView(v, d, t):
        if not ui.stack:
            raise MCFatal("switchToView on empty stack")
        _hide(ui.stack[-1][0])
        ui.stack[-1] = (v, d)
        _show(v)
        return True

    def requestUpdate():
        ui.updates += 1

    def loadResource(rid):
        if not isinstance(rid, ResId):
            raise MCFatal(f"loadResource needs a resource id, got {rid!r}")
        return CustomFont(rid.name)

    WatchUi = NS(loadResource=loadResource, View=View, BehaviorDelegate=BehaviorDelegate, Menu2InputDelegate=Menu2InputDelegate,
                 ConfirmationDelegate=ConfirmationDelegate, PickerDelegate=PickerDelegate,
                 PickerFactory=PickerFactory, Menu2=Menu2, MenuItem=MenuItem, ToggleMenuItem=ToggleMenuItem,
                 Confirmation=Confirmation, Picker=Picker, Text=Text, pushView=pushView, popView=popView,
                 switchToView=switchToView, requestUpdate=requestUpdate,
                 SLIDE_UP=1, SLIDE_DOWN=2, SLIDE_LEFT=3, SLIDE_RIGHT=4, SLIDE_IMMEDIATE=0,
                 KEY_ENTER=4, KEY_ESC=5, KEY_MENU=7, KEY_DOWN=8, KEY_UP=13,
                 CONFIRM_YES=1, CONFIRM_NO=0, SWIPE_UP=0, SWIPE_RIGHT=1, SWIPE_DOWN=2, SWIPE_LEFT=3,
                 LAYOUT_HALIGN_CENTER=-1, LAYOUT_VALIGN_CENTER=-1, LAYOUT_VALIGN_BOTTOM=-2)

    Graphics = NS(**{c: v for v, c in enumerate(
        ["COLOR_BLACK", "COLOR_WHITE", "COLOR_LT_GRAY", "COLOR_DK_GRAY", "COLOR_RED", "COLOR_ORANGE",
         "COLOR_YELLOW", "COLOR_GREEN", "COLOR_BLUE", "COLOR_PURPLE", "COLOR_PINK"])},
        COLOR_TRANSPARENT=-1,
        **{f: f for f in ["FONT_XTINY", "FONT_TINY", "FONT_SMALL", "FONT_MEDIUM", "FONT_LARGE",
                          "FONT_NUMBER_MILD", "FONT_NUMBER_MEDIUM", "FONT_NUMBER_HOT", "FONT_NUMBER_THAI_HOT"]},
        TEXT_JUSTIFY_CENTER=1, TEXT_JUSTIFY_VCENTER=4, TEXT_JUSTIFY_LEFT=2, TEXT_JUSTIFY_RIGHT=0)

    G = {
        "Toybox": ToyboxRoot(),
        "System": SysNS,
        "Time": NS(now=lambda: Moment(dev.wall_s()), Moment=Moment, FORMAT_SHORT=0, FORMAT_MEDIUM=1),
        "Gregorian": NS(info=gregorian_info),
        "Application": NS(Storage=Storage, Properties=Properties, AppBase=AppBase),
        "Attention": att,
        "Sensor": NS(setEnabledSensors=lambda s: s, SENSOR_HEARTRATE=1),
        "Position": NS(enableLocationEvents=lambda t, cb: None, LOCATION_CONTINUOUS=1, LOCATION_DISABLE=0),
        "ActivityRecording": NS(createSession=lambda o: Session(o)),
        "Activity": NS(SPORT_SOCCER=7, SPORT_RUNNING=1, SUB_SPORT_GENERIC=0,
                       getActivityInfo=lambda: NS(currentHeartRate=dev.hr)),
        "Timer": NS(Timer=Timer_),
        "Math": NS(sin=lambda a: float(__import__("math").sin(a)), cos=lambda a: float(__import__("math").cos(a)),
                   atan2=lambda y, x: float(__import__("math").atan2(y, x)),
                   sqrt=lambda v: float(__import__("math").sqrt(v)), PI=__import__("math").pi),
        "WatchUi": WatchUi,
        "Graphics": Graphics,
        "Rez": NS(Fonts=NS(**{n: ResId(n) for n in _font_ids()})),
    }
    bases = {
        "Application.AppBase": AppBase, "WatchUi.View": View, "WatchUi.BehaviorDelegate": BehaviorDelegate,
        "WatchUi.Menu2InputDelegate": Menu2InputDelegate, "WatchUi.ConfirmationDelegate": ConfirmationDelegate,
        "WatchUi.PickerDelegate": PickerDelegate, "WatchUi.PickerFactory": PickerFactory,
    }
    return G, bases


class ResId:
    def __init__(self, name):
        self.name = name


def _font_ids():
    import re
    ids = None
    for dev in ["fr265", "fr265s"]:
        x = open(os.path.join(RES_ROOT, f"resources-{dev}", "fonts", "fonts.xml")).read()
        got = re.findall(r'<font id="(\w+)"', x)
        if ids is not None and set(ids) != set(got):
            raise MCFatal("기기별 글꼴 id 가 다름")
        ids = got
    return ids


class KeyEvent:
    def __init__(self, k):
        self._k = k

    def getKey(self):
        return self._k

    def getType(self):
        return 0


class SwipeEvent:
    def __init__(self, d):
        self._d = d

    def getDirection(self):
        return self._d


class ClickEvent:
    def __init__(self, x, y):
        self._c = [x, y]

    def getCoordinates(self):
        return list(self._c)

    def getType(self):
        return 0


class UI:
    def __init__(self):
        self.stack = []
        self.timers = []
        self.updates = 0


NUMBER_FONT_CHARS = set("0123456789:")
RES_ROOT = os.path.join(os.path.dirname(__file__), "..", "..")


class CustomFont:
    """WatchUi.loadResource(Rez.Fonts.X) 결과. 크기는 기기 폭에 맞는 resources-<기기>/fonts/*.fnt 에서 읽음"""
    def __init__(self, name):
        self.name = name

    def __repr__(self):
        return f"CustomFont({self.name})"

    def metrics(self, w):
        dev = {416: "fr265", 360: "fr265s"}.get(w)
        if dev is None:
            raise MCFatal(f"no custom font for {w}px screen")
        path = os.path.join(RES_ROOT, f"resources-{dev}", "fonts", self.name.lower() + ".fnt")
        lh, adv = 0, {}
        for line in open(path):
            kv = dict(x.split("=", 1) for x in line.split()[1:] if "=" in x)
            if line.startswith("common"):
                lh = int(kv["lineHeight"])
            elif line.startswith("char "):
                adv[chr(int(kv["id"]))] = kv
        return lh, adv


class DC:
    """화면 대역: 그리기 호출을 검사하고 기록"""

    def __init__(self, w=416, h=416):
        self.w, self.h = w, h
        self.texts = []
        self.boxes = []
        self.drawn_x = []
        self.circles = []
        self.drawn = []
        self.pos = {}
        self.violations = []
        self.ops = []

    # 글꼴 높이(추정치, 실제 기기와 다를 수 있음): 크기 순서만 맞으면 됨
    # 실제 Forerunner 265(416px)에서 '화면 점검'으로 잰 값 (2026-11-28, 한국어 설정)
    #   XT 34 / T 43 / S 50 / M 58 / L 67 / 숫자 83 114 128 156
    #   '가나다라마' 폭 = 135 175 195 230 270 → 한글 1자 ≈ 0.80 x 높이
    #   'START' 폭    =  88 113 128 149 174 → 영문 1자 ≈ 0.52 x 높이
    FONT_H = {"FONT_XTINY": 34, "FONT_TINY": 43, "FONT_SMALL": 50, "FONT_MEDIUM": 58, "FONT_LARGE": 67,
              "FONT_NUMBER_MILD": 83, "FONT_NUMBER_MEDIUM": 114, "FONT_NUMBER_HOT": 128, "FONT_NUMBER_THAI_HOT": 156}

    def getWidth(self): return self.w
    def getHeight(self): return self.h

    def getFontHeight(self, f):
        if isinstance(f, CustomFont):
            return f.metrics(self.w)[0]
        if f not in self.FONT_H:
            raise MCFatal(f"unknown font {f}")
        # 265S(360px) 는 아직 실측 없음 → 화면 크기 비율로 추정
        return self.FONT_H[f] if self.w == 416 else int(self.FONT_H[f] * self.w / 416)

    def getTextWidthInPixels(self, text, f):
        if not isinstance(text, str):
            raise MCFatal("getTextWidthInPixels needs String")
        return self._w(text, f)

    def _w(self, text, f):
        if isinstance(f, CustomFont):
            adv = f.metrics(self.w)[1]
            if not set(text) <= set(adv):
                raise MCFatal(f"{f} has no glyph for {text!r}")
            return sum(int(adv[c]["xadvance"]) for c in text)
        # 실제 기기 측정 비율: 한글 0.80, 영문·숫자 0.53 (조금 넉넉히), 공백 0.3
        h = self.getFontHeight(f)
        return int(sum(h * (0.80 if "\uac00" <= ch <= "\ud7a3" else (0.3 if ch == " " else 0.53)) for ch in text) + 0.999)

    def setColor(self, fg, bg):
        if not isinstance(fg, int) or not isinstance(bg, int):
            raise MCFatal("setColor needs Number")
        self.fg = fg

    def setPenWidth(self, w): self.pen = w
    def clear(self):
        self.boxes = []
        self.drawn_x = []
        self.circles = []
        self.texts = []
        self.drawn = []
        self.pos = {}
        self.ops = []

    def _xy(self, *vals):
        for v in vals:
            if not _isnum(v):
                raise MCFatal(f"draw coordinate is {v!r}")

    def drawText(self, x, y, font, text, just):
        self._xy(x, y)
        if not isinstance(text, str):
            raise MCFatal(f"drawText text is {type(text).__name__}")
        if str(font).startswith("FONT_NUMBER") and not set(text) <= NUMBER_FONT_CHARS:
            self.violations.append((font, text))
        self.texts.append(text)
        self.drawn.append((text, font, getattr(self, "fg", None), y))
        self.ops.append(("text", x, y, font, text, just, getattr(self, "fg", None)))
        # 글자가 차지하는 가로 범위 (정렬 기준에 따라)
        wpx = self._w(text, font) if (str(font) in self.FONT_H or isinstance(font, CustomFont)) else 0
        if just & 2:           # LEFT
            x0, x1 = x, x + wpx
        elif just & 1:         # CENTER
            x0, x1 = x - wpx / 2, x + wpx / 2
        else:                  # RIGHT
            x0, x1 = x - wpx, x
        self.boxes.append((text, x0, x1, y))
        self.pos[text] = (x, just)
        self.drawn_x.append((text, x))

    def fillCircle(self, x, y, r):
        self._xy(x, y, r)
        self.circles.append((x, y, r, getattr(self, "fg", None)))
        self.ops.append(("fc", x, y, r, getattr(self, "fg", None)))
    def fillRoundedRectangle(self, x, y, w, h, r):
        self._xy(x, y, w, h, r); self.ops.append(("fr", x, y, w, h, getattr(self, "fg", None)))

    def fillPolygon(self, pts):
        if not isinstance(pts, list) or len(pts) < 3 or len(pts) > 64:
            raise MCFatal("fillPolygon needs 3..64 points")
        for p in pts:
            if not isinstance(p, list) or len(p) != 2:
                raise MCFatal("fillPolygon point must be [x, y]")
            self._xy(*p)
        self.polys = getattr(self, "polys", 0) + 1
        self.ops.append(("poly", [tuple(p) for p in pts], getattr(self, "fg", None)))
    def drawCircle(self, x, y, r):
        self._xy(x, y, r); self.ops.append(("dc", x, y, r, getattr(self, "fg", None), getattr(self, "pen", 1)))
    def fillRectangle(self, x, y, w, h):
        self._xy(x, y, w, h); self.ops.append(("fr", x, y, w, h, getattr(self, "fg", None)))
    def drawLine(self, a, b, c, d):
        self._xy(a, b, c, d); self.ops.append(("ln", a, b, c, d, getattr(self, "fg", None), getattr(self, "pen", 1)))


def load_program(dev, src_dir=None):
    """source/*.mc 를 트랜스파일해서 실행 환경(G)을 돌려준다"""
    src_dir = src_dir or os.environ.get("RW_SRC") or os.path.join(os.path.dirname(__file__), "..", "..", "source")
    files = [(f, open(os.path.join(src_dir, f), encoding="utf-8").read())
             for f in sorted(os.listdir(src_dir)) if f.endswith(".mc")]
    py = transpile(files)
    ui = UI()
    G, bases = build_stubs(dev, ui)

    def _base(name):
        if name is None:
            return MCBase
        if name not in bases:
            raise MCFatal(f"unknown base class {name}")
        return bases[name]

    env = {"G": G, "_base": _base, "Sym": Sym, "MCException": MCException}
    for n in ["_add", "_sub", "_mul", "_div", "_mod", "_bor", "_band", "_neg", "_eq", "_ne", "_lt", "_gt",
              "_le", "_ge", "_bool", "_cond", "_dict", "_idx", "_setidx", "_get", "_set", "_call", "_callf",
              "_new", "_method", "_instanceof", "_has"]:
        env[n] = globals()[n]
    exec(compile(py, "<monkeyc>", "exec"), env)
    return G, ui, py
