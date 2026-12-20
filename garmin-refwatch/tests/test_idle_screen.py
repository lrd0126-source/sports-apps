"""Idle-screen tests against the actual Monkey C source via existing mcrt."""
import unittest
from watch import Watch, MIN
from mcrt.runtime import Device, Sym
PH_PRE, PH_H1, PH_HT, PH_H2, PH_FT, PH_ET1, PH_ETB, PH_ET2, PH_PSO = range(9)

class IdleScreenTests(unittest.TestCase):
    def new_watch(self, **kw):
        return Watch(halfLen=45, breakLen=15, settingsVer=3, **kw)

    def jump(self, w, elapsed):
        w.advance(elapsed-500, tick=False)
        w.advance(500)
        w.render()

    def test_boundary_and_resume(self):
        w = self.new_watch()
        self.jump(w, 60*MIN-500)
        self.assertFalse(w.G["gScreenSleeping"])
        w.advance(500)
        w.render()
        self.assertTrue(w.G["gScreenSleeping"])
        self.assertFalse(w.dc.drawn)
        self.assertFalse(w.dc.texts)
        self.assertIsNone(w.ui.timers[0].cb)
        updates = w.ui.updates
        w.advance(10*MIN)
        self.assertEqual(w.ui.updates, updates)
        w.press("START")
        self.assertFalse(w.G["gScreenSleeping"])
        self.assertEqual(w.m.phase, PH_PRE)
        self.assertIsNotNone(w.ui.timers[0].cb)
        self.assertTrue(w.dc.texts)
        w.press("START")
        self.assertEqual(w.m.phase, PH_H1)

    def test_wake_inputs_are_consumed(self):
        for input_first in (True, False):
            for key in ("START", "UP", "DOWN", "BACK", "MENU", "TAP", "SWIPE"):
                with self.subTest(input_first=input_first, key=key):
                    w = self.new_watch(input_first=input_first)
                    self.jump(w, 60*MIN)
                    if key == "TAP":
                        w.tap(130, 98)
                    elif key == "SWIPE":
                        w.swipe("UP")
                    else:
                        w.press(key)
                    self.assertTrue(w.running)
                    self.assertEqual(w.top_kind(), "C_RefView")
                    self.assertEqual(w.m.phase, PH_PRE)
                    self.assertFalse(w.G["gScreenSleeping"])
                    self.assertIsNotNone(w.ui.timers[0].cb)

    def test_activity_resets_countdown(self):
        w = self.new_watch()
        self.jump(w, 59*MIN)
        w.tap(200, 350)
        self.jump(w, 59*MIN)
        self.assertFalse(w.G["gScreenSleeping"])
        self.jump(w, MIN)
        self.assertTrue(w.G["gScreenSleeping"])

    def test_active_match_and_break_never_sleep(self):
        w = self.new_watch()
        w.kickoff()
        self.jump(w, 65*MIN)
        self.assertFalse(w.G["gScreenSleeping"])
        self.assertEqual(w.m.phase, PH_H1)
        self.assertIsNotNone(w.ui.timers[0].cb)
        w.end_period()
        self.jump(w, 65*MIN)
        self.assertFalse(w.G["gScreenSleeping"])
        self.assertEqual(w.m.phase, PH_HT)

    def test_menus_do_not_blank(self):
        w = self.new_watch()
        w.press("UP")
        self.jump(w, 61*MIN)
        self.assertFalse(w.G["gScreenSleeping"])
        w.press("BACK")
        self.jump(w, 59*MIN)
        self.assertFalse(w.G["gScreenSleeping"])
        self.jump(w, MIN)
        self.assertTrue(w.G["gScreenSleeping"])

    def test_full_time_records_preserved(self):
        w = self.new_watch()
        w.kickoff()
        self.jump(w, 45*MIN)
        w.end_period()
        self.jump(w, 15*MIN)
        w.start_half()
        self.jump(w, 45*MIN)
        w.end_period()
        self.assertEqual(w.m.phase, PH_FT)
        events = list(w.m.events)
        storage = dict(w.dev.storage)
        self.jump(w, 61*MIN)
        self.assertTrue(w.G["gScreenSleeping"])
        w.press("START")
        self.assertFalse(w.G["gScreenSleeping"])
        self.assertEqual(w.m.phase, PH_FT)
        self.assertEqual(w.m.events, events)
        self.assertEqual(w.dev.storage, storage)
        self.assertEqual(w.top_kind(), "C_RefView")

    def test_font_check_menu_removed(self):
        w = self.new_watch()
        w.press("UP")
        self.assertFalse(any("화면 점검" in x for x in w.menu_labels()))
        self.assertIn("앱 종료", w.menu_labels())
        w.press("BACK")
        self.assertEqual(w.top_kind(), "C_RefView")

    def test_pre_match_swap_only_colors(self):
        w = self.new_watch()
        w.m.setTeamName(True, "HOME")
        w.m.setTeamName(False, "AWAY")
        w.m.setKickoff(False)
        w.m.setSetting(Sym("hcol"), 0x123456)
        w.m.setSetting(Sym("acol"), 0xABCDEF)
        h, a = w.m.homeColor, w.m.awayColor
        names = (w.m.homeName, w.m.awayName)
        kickoff = w.m.kickoffHome
        score = (w.m.home, w.m.away)
        w.press("UP")
        menu = w.menu_labels()
        self.assertIn("홈·원정 서로 바꾸기", menu)
        self.assertEqual(menu[menu.index("연장 시간")+1:menu.index("연장 시간")+3], ["홈·원정 서로 바꾸기", "홈·원정 색만 바꾸기"])
        self.assertEqual(menu[menu.index("홈·원정 서로 바꾸기")+1], "홈·원정 색만 바꾸기")
        w.choose("홈·원정 색만 바꾸기")
        self.assertEqual(w.top_kind(), "C_RefView")
        self.assertEqual((w.m.homeColor, w.m.awayColor), (a, h))
        self.assertEqual((w.m.homeName, w.m.awayName), names)
        self.assertEqual(w.m.kickoffHome, kickoff)
        self.assertEqual((w.m.home, w.m.away), score)
        self.assertEqual((w.dev.storage["homeRgb"], w.dev.storage["awayRgb"]), (a, h))
        w.press("UP")
        w.choose("홈·원정 색만 바꾸기")
        self.assertEqual((w.m.homeColor, w.m.awayColor), (h, a))
        w.press("UP")
        w.choose("홈·원정 색만 바꾸기")
        w.stop_by_system()
        w.launch()
        self.assertEqual((w.m.homeColor, w.m.awayColor), (a, h))

    def test_signed_timer_wrap(self):
        w = self.new_watch(dev=Device(boot_timer=2**31-30*MIN))
        self.jump(w, 60*MIN)
        self.assertTrue(w.G["gScreenSleeping"])

if __name__ == "__main__":
    unittest.main(verbosity=2)