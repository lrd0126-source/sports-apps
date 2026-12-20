"""
실제 source/*.mc 를 실행하는 가상 워치.
버튼은 실제 화면 스택 맨 위의 뷰/델리게이트로 전달된다 (메뉴, 확인창, 숫자 선택 포함).
"""
from mcrt.runtime import Device, DC, MCFatal, AppExit, Sym, ClickEvent, SwipeEvent, KeyEvent, load_program

MIN = 60_000
SEC = 1_000


class Watch:
    def __init__(self, dev=None, render=True, input_first=False, **settings):
        # input_first=True: 입력 전달 순서가 반대인 기기 흉내 (onKey/onTap 먼저 → 처리 안 되면 동작 메서드)
        self.input_first = input_first
        self.dev = dev or Device()
        for k, v in settings.items():
            self.dev.storage[k] = v
        self.render_enabled = render
        self.dc = DC()
        self.launch()

    # ---- 앱 수명주기 ----
    def launch(self):
        """앱 실행 (새 프로세스: 전역 상태 전부 새로 만듦)"""
        self.G, self.ui, _ = load_program(self.dev)
        self.app = self.G["RefApp"]()
        self.app.onStart(None)
        v, d = self.app.getInitialView()
        self.ui.stack = [(v, d)]
        if hasattr(v, "onShow"):
            v.onShow()
        self.running = True
        self.render()

    def crash(self):
        """앱이 onStop 없이 죽음 (치명적 오류, 배터리 등)"""
        self.running = False

    def stop_by_system(self):
        self.app.onStop(None)
        self.running = False

    def _exit(self):
        self.running = False
        self.app.onStop(None)

    @property
    def m(self):
        return self.G["gMatch"]

    def top(self):
        return self.ui.stack[-1]

    def top_kind(self):
        v, _ = self.top()
        return type(v).__name__

    # ---- 시간 ----
    def advance(self, ms, tick=True, render_every=SEC * 5):
        """ms 만큼 시간 진행. tick=False 면 타이머 콜백이 오지 않음(화면 꺼짐/CPU 지연)"""
        timers = [t for t in self.ui.timers if t.cb is not None]
        if not tick or not timers:
            self.dev.advance(ms)
            return
        period = min(t.period for t in timers)
        left, since_render = ms, 0
        while left > 0:
            step = min(period, left)
            self.dev.advance(step)
            left -= step
            for t in self.ui.timers:
                if t.cb is not None:
                    t.cb()
            since_render += step
            if since_render >= render_every:
                self.render()
                since_render = 0

    def render(self):
        if not self.render_enabled or not self.running:
            return
        for v, _ in reversed(self.ui.stack):
            if hasattr(v, "onUpdate"):
                v.onUpdate(self.dc)
                return

    # ---- 버튼 ----
    def press(self, key):
        """key: START UP DOWN BACK MENU"""
        if not self.running:
            raise RuntimeError("앱이 실행 중이 아님")
        try:
            self._press(key)
        except AppExit:
            self._exit()
            return
        if self.running:
            if not self.ui.stack:
                self._exit()
            else:
                self.render()

    def _press(self, key):
        v, d = self.top()
        kind = type(v).__name__
        if kind == "Menu2":
            cur = getattr(v, "_cursor", 0)
            if key == "UP":
                v._cursor = (cur - 1) % len(v.items)
            elif key == "DOWN":
                v._cursor = (cur + 1) % len(v.items)
            elif key == "START":
                self._select(v, d, v.items[cur])
            elif key == "BACK":
                ob = getattr(d, "onBack", None)
                if ob is not None:
                    ob()
                else:
                    self._pop()
            return
        if kind == "Confirmation":
            self._pop()
            d.onResponse(1 if key == "START" else 0)
            return
        # 가민 입력 전달 순서(재현): ① 동작 메서드(onSelect 등) → false 를 돌려주면 ② onKey
        handler = {"START": "onSelect", "UP": "onPreviousPage", "DOWN": "onNextPage",
                   "BACK": "onBack", "MENU": "onMenu"}[key]
        keycode = {"START": 4, "BACK": 5, "MENU": 7, "DOWN": 8, "UP": 13}[key]
        f = getattr(d, handler, None)
        onkey = getattr(d, "onKey", None)
        if self.input_first:
            r = onkey(KeyEvent(keycode)) if onkey is not None else False
            if r is not True and f is not None and self.ui.stack and self.ui.stack[-1][1] is d:
                r = f()
        else:
            r = f() if f is not None else False
            if r is not True and onkey is not None and self.ui.stack and self.ui.stack[-1][1] is d:
                r = onkey(KeyEvent(keycode))
        if key == "BACK" and r is not True and self.ui.stack and self.ui.stack[-1][1] is d:
            self._pop()

    def _pop(self):
        old = self.ui.stack.pop()
        if hasattr(old[0], "onHide"):
            old[0].onHide()
        if self.ui.stack and hasattr(self.ui.stack[-1][0], "onShow"):
            self.ui.stack[-1][0].onShow()

    def tap(self, x, y):
        """화면 터치 (좌표는 416x416 기준)"""
        try:
            v, d = self.top()
            # 가민 터치 화면: 탭은 먼저 onSelect(START 와 같은 동작)로 전달되고, false 일 때만 onTap 으로 감
            sel = getattr(d, "onSelect", None)
            f = getattr(d, "onTap", None)
            if self.input_first:
                r = f(ClickEvent(x, y)) if f is not None else False
                if r is not True and sel is not None and self.ui.stack and self.ui.stack[-1][1] is d:
                    sel()
            else:
                r = sel() if sel is not None else False
                if r is not True and f is not None and self.ui.stack and self.ui.stack[-1][1] is d:
                    f(ClickEvent(x, y))
        except AppExit:
            self._exit()
            return
        if self.running:
            self.render()

    def swipe(self, direction):
        """direction: 'UP' / 'DOWN' (손가락을 위/아래로 밂)"""
        v, d = self.top()
        # 위로 밀기 = onNextPage, 아래로 밀기 = onPreviousPage 동작이 먼저, false 면 onSwipe
        beh = getattr(d, "onNextPage" if direction == "UP" else "onPreviousPage", None)
        r = beh() if beh is not None else False
        if r is not True and self.ui.stack and self.ui.stack[-1][1] is d:
            f = getattr(d, "onSwipe", None)
            if f is not None:
                f(SwipeEvent(0 if direction == "UP" else 2))
        if self.running:
            self.render()

    def _select(self, menu, d, item):
        if type(item).__name__ == "ToggleMenuItem":
            item.enabled = not item.enabled
        d.onSelect(item)

    # ---- 편의 함수 ----
    def phone_settings(self, **props):
        """폰 Garmin Connect 앱에서 앱 설정을 바꾼 것처럼"""
        self.dev.properties.update(props)
        self.app.onSettingsChanged()
        self.render()

    def type_name(self, home, text):
        """메뉴 → 홈/원정팀 이름 → 알파벳 키보드로 입력 후 확인 (킥오프 전)"""
        self.press("UP")
        self.choose("홈팀 이름" if home else "원정팀 이름")
        assert self.top_kind() == "C_LetterPadView", self.top_kind()
        v = self.top()[0]
        keys = list(self.G["LP_KEYS"])
        while v.text:
            r = v.keyRect(keys.index("DEL"), 416, 416); self.tap(r[0], r[1])
        for ch in text:
            r = v.keyRect(keys.index(ch), 416, 416); self.tap(r[0], r[1])
        r = v.keyRect(keys.index("OK"), 416, 416); self.tap(r[0], r[1])
        self.press("BACK")          # 메뉴 닫기

    def menu_labels(self):
        v, _ = self.top()
        return [it.label for it in v.items]

    def choose(self, label):
        """맨 위 메뉴에서 label 항목으로 커서 이동 후 START"""
        v, d = self.top()
        assert type(v).__name__ == "Menu2", f"메뉴가 아님: {type(v).__name__}"
        labels = [it.label for it in v.items]
        assert label in labels, f"{label} 없음: {labels}"
        v._cursor = labels.index(label)
        self.press("START")

    def pad_key_xy(self, key):
        v, _ = self.top()
        keys = self.G["PAD_KEYS"]
        r = v.keyRect(keys.index(key), 416, 416)
        return r[0], r[1]

    def enter_number(self, n, by_touch=True):
        """숫자패드에 번호 입력 후 확인 (0 = 번호 없음)"""
        assert self.top_kind() == "C_NumPadView", self.top_kind()
        if by_touch:
            if n > 0:
                for ch in str(n):
                    self.tap(*self.pad_key_xy(int(ch)))
            self.tap(*self.pad_key_xy(-2))
        else:
            for _ in range(n):
                self.press("UP")
            self.press("START")

    def settle(self):
        self.advance(2 * SEC)

    def kickoff(self):
        self.press("START")

    def start_et(self, home=True):
        """경기 종료 화면 → 메뉴 → 연장전 시작 → 연장 선축 팀 고르기"""
        self.press("BACK"); self.choose("연장전 시작")
        self.choose(self.m.teamName(home))

    def start_half(self):
        """휴식 중이면 START 로 휴식 종료 → 킥오프 대기 화면 → START 로 다음 하프 시작"""
        if self.m.isBreak() and not self.m.breakOver:
            self.press("START"); self.settle()
        self.press("START")

    def open_event(self, kind, home, by_touch=True):
        """kind: 0 경고, 1 퇴장, 2 골 → 팀 선택까지 진행 (숫자패드 직전/기록 직후 상태)"""
        self.press("UP")
        assert self.top_kind() == "C_EventGridView", self.top_kind()
        v = self.top()[0]
        if by_touch:
            x, y, _ = v.slot(kind, 416, 416)
            self.tap(x, y)
        else:
            for _ in range(kind + 1):
                self.press("DOWN")
            self.press("START")
        assert self.top_kind() == "C_TeamPickView", self.top_kind()
        t = self.top()[0]
        if by_touch:
            x, y, _ = t.slot(0 if home else 1, 416, 416)
            self.tap(x, y)
        else:
            self.press("DOWN")
            if not home:
                self.press("DOWN")
            self.press("START")

    def goal(self, home=True, num=0):
        self.open_event(2, home)
        if self.m.askNum:
            self.enter_number(num)

    def card(self, home=True, red=False, num=0):
        self.open_event(1 if red else 0, home)
        if self.m.askNum:
            self.enter_number(num)

    def end_period(self):
        self.press("BACK")
        labels = self.menu_labels()
        label = [l for l in labels if l.endswith("종료") and "승부차기" not in l and l != "휴식 종료"][0]
        self.choose(label)
        assert self.top_kind() == "Confirmation"
        self.press("START")

    def big_vibes(self):
        return sum(1 for _, n in self.dev.vibes if n in (5, 7))
