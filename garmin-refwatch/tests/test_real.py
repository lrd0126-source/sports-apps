"""
실제 source/*.mc 를 실행하는 테스트 (python3 -m pytest tests -q)
버튼 입력은 실제 화면 스택(메인 → 메뉴 → 확인창/숫자 선택)을 거친다.
MCFatal = 가민에서 앱이 즉시 죽는 오류. 어떤 테스트에서도 나오면 안 됨.
"""
import os
import random
import pytest
from mcrt.runtime import Device, MCFatal, i32, STRING_EQ_WARNINGS
from watch import Watch, MIN, SEC

PH_PRE, PH_H1, PH_HT, PH_H2, PH_FT, PH_ET1, PH_ETB, PH_ET2, PH_PSO = range(9)


def W(dev=None, **kw):
    """기존 테스트는 45분 하프·15분 휴식 기준으로 작성됨 → 명시적으로 지정 (기본값 25/10 은 별도 테스트)"""
    base = {"halfLen": 45, "breakLen": 15, "settingsVer": 3}
    base.update(kw)
    return Watch(dev=dev, **base)


def clock(w):
    m = w.m
    return w.G["fmtMs"](m.periodOffsetMs() + m.periodElapsed())


def mid_match():
    w = W()
    w.kickoff(); w.settle()
    w.advance(10 * MIN)
    w.goal(True, 10)
    w.card(False, False, 4)
    w.press("START")                     # 지연 시작
    w.advance(30 * SEC)
    return w


# =============== 기본 흐름 (이전 테스트를 실제 코드로 재실행) ===============

def test_full_match_flow():
    w = W()
    w.kickoff()
    assert w.m.phase == PH_H1 and w.dev.sessions[0].isRecording()
    w.advance(45 * MIN)
    assert clock(w) == "45:00"
    w.end_period()
    assert w.m.phase == PH_HT
    w.advance(15 * MIN); w.press("START")
    assert w.m.phase == PH_H2
    w.advance(45 * MIN)
    assert clock(w) == "90:00"
    w.end_period()
    assert w.m.phase == PH_FT
    w.settle(); w.press("START"); w.press("START")      # 저장 확인 → 예
    assert w.running and w.dev.sessions[0].result == "saved"
    assert w.m.phase == PH_PRE and w.top_kind() == "C_RefView"       # 앱은 그대로, 새 경기 준비 화면
    assert "match" not in w.dev.storage


def test_event_minutes_kickoff_and_second_half():
    w = W(dev=Device(boot_timer=37 * MIN))
    w.kickoff()
    assert w.m.events[0]["m"] == "1'"
    w.advance(45 * MIN); w.end_period(); w.advance(15 * MIN); w.start_half()
    assert w.m.events[-1]["m"] == "46'"


def test_minute_labels_and_long_clock():
    w = W(halfLen=60, etLen=30)
    w.kickoff()
    w.advance(60 * MIN + 1 * SEC)
    assert w.m.minuteLabel() == "60+1'"
    w.end_period(); w.advance(5 * MIN); w.start_half()
    w.advance(60 * MIN); w.end_period()
    w.start_et()
    w.advance(30 * MIN); w.end_period(); w.settle(); w.start_half()
    w.advance(30 * MIN)
    assert clock(w) == "180:00"
    assert not w.dc.violations


def test_regulation_alert_once():
    w = W()
    w.kickoff()
    n0 = w.big_vibes()
    w.advance(45 * MIN - SEC)
    assert w.big_vibes() == n0
    w.advance(SEC)
    assert w.big_vibes() == n0 + 1
    w.advance(10 * MIN)
    assert w.big_vibes() == n0 + 1


def test_missed_ticks_do_not_affect_clock_and_alert_comes_late():
    w = W()
    w.kickoff()
    w.advance(50 * MIN, tick=False)          # 타이머 콜백 0회
    assert w.m.periodElapsed() == 50 * MIN
    n0 = w.big_vibes()
    w.advance(500)
    assert w.big_vibes() == n0 + 1


def test_wall_clock_change_during_match():
    w = W()
    w.kickoff()
    w.advance(20 * MIN)
    w.dev.wall_ms -= 3600 * SEC
    w.advance(5 * MIN)
    assert w.m.periodElapsed() == 25 * MIN


def test_timer_wraparound_mid_match():
    w = W(dev=Device(boot_timer=2**31 - 10 * MIN))
    w.kickoff(); w.settle()
    w.advance(45 * MIN)
    assert w.m.periodElapsed() == 45 * MIN + 2 * SEC
    w.press("START"); w.advance(30 * SEC); w.press("START")
    assert w.m.stoppageMs() == 30 * SEC


def test_stoppage_and_added_time_alert():
    w = W(halfLen=20)
    w.kickoff(); w.settle()
    w.press("START"); w.advance(90 * SEC); w.press("START")
    n0 = w.big_vibes()
    w.advance(20 * MIN - 92 * SEC)
    assert w.big_vibes() == n0 + 1          # 정규시간
    w.advance(90 * SEC)
    assert w.big_vibes() == n0 + 2          # 추가시간 끝


def test_double_start_after_kickoff_and_second_half():
    w = W()
    w.kickoff(); w.advance(200); w.press("START")
    assert not w.m.isStopped()
    w.settle(); w.advance(45 * MIN); w.end_period(); w.advance(5 * MIN)
    w.press("START"); w.advance(300); w.press("START")             # 휴식 종료 + 손가락 중복
    assert w.m.phase == PH_HT and w.m.breakOver                     # 대기 화면에서 멈춤 (바로 시작 안 함)
    w.settle(); w.press("START"); w.advance(300); w.press("START")  # 후반 시작 + 중복
    assert w.m.phase == PH_H2 and not w.m.isStopped()


def test_second_yellow_red_no_duplicate_and_undo():
    w = W()
    w.kickoff(); w.settle()
    w.card(True, False, 7); w.card(True, False, 7); w.card(True, False, 7)
    assert w.m.countKind("HY") == 3 and w.m.countKind("HR") == 1
    w.press("BACK"); w.choose("마지막 기록 취소"); w.press("START")
    w.press("BACK"); w.choose("마지막 기록 취소"); w.press("START")
    assert w.m.countKind("HY") == 1 and w.m.countKind("HR") == 0


def test_penalty_shootout_through_ui():
    w = W()
    w.kickoff(); w.settle(); w.advance(45 * MIN); w.end_period(); w.advance(5 * MIN)
    w.start_half(); w.advance(45 * MIN); w.end_period()
    w.press("BACK"); w.choose("승부차기"); w.choose("원정 먼저")
    w.press("UP"); w.press("DOWN"); w.press("UP")
    assert (w.m.psoH, w.m.psoA) == ([False], [True, True])
    w.press("BACK"); w.choose("마지막 킥 취소")
    assert (w.m.psoH, w.m.psoA) == ([False], [True])
    w.press("BACK"); w.choose("승부차기 종료"); w.press("START")
    assert w.m.psoDone and w.m.phase == PH_FT
    assert "승부차기" not in w.menu_labels() if (w.press("BACK") or True) else True


def test_settings_menu_and_persistence():
    w = W()
    w.press("UP"); w.choose("하프 시간"); w.choose("30분")
    w.choose("홈 유니폼"); w.choose("검정")
    w.choose("선수 번호 입력")
    w.press("BACK"); w.press("BACK")       # 메뉴 닫고 앱 종료
    assert not w.running
    w.launch()
    assert (w.m.halfLenMin, w.m.homeColor, w.m.askNum) == (30, 0x000000, False)


def test_corrupt_settings():
    w = W(homeColor=99, awayColor=-3, halfLen=0, etLen="15", askNum=5)
    assert w.m.homeColor == 0xFF0000 and w.m.awayColor == 0x0055FF
    assert w.m.halfLenMin == 25 and w.m.etLenMin == 10 and w.m.askNum is True


# =============== 복원 ===============

def test_restore_after_crash_same_boot():
    w = mid_match()
    w.crash()
    w.advance(2 * MIN)
    w.launch()
    m = w.m
    assert m.phase == PH_H1 and m.home == 1 and m.restored
    assert m.periodElapsed() == 2 * SEC + 10 * MIN + 30 * SEC + 2 * MIN
    assert m.isStopped() and m.stoppageMs() == 2 * MIN + 30 * SEC
    assert w.dev.sessions[-1].isRecording()


def test_restore_after_reboot():
    w = mid_match()
    w.crash()
    w.dev.reboot(gap_ms=90 * SEC, new_uptime_ms=40 * SEC)
    w.launch()
    exp = 2 * SEC + 10 * MIN + 30 * SEC + 90 * SEC
    assert abs(w.m.periodElapsed() - exp) <= SEC


def test_stale_and_finished_matches_not_restored():
    w = mid_match(); w.crash(); w.dev.reboot(gap_ms=6 * 60 * MIN, new_uptime_ms=MIN); w.launch()
    assert w.m.phase == PH_PRE
    for choice in ("저장 후 새 경기", "경기 삭제"):
        w = mid_match()
        w.press("START")                                  # 지연 끝
        w.end_period(); w.advance(MIN); w.start_half(); w.advance(MIN); w.end_period()
        w.press("BACK"); w.choose(choice); w.press("START")
        assert w.running and w.m.phase == PH_PRE and w.m.home == 0 and w.m.events == []
        w.crash(); w.launch()
        w.launch()
        assert w.m.phase == PH_PRE


def test_system_stop_saves_session_and_restores():
    w = mid_match()
    w.stop_by_system()
    assert w.dev.sessions[0].result == "saved"
    w.launch()
    assert w.m.phase == PH_H1 and len(w.dev.sessions) == 2


# =============== [신규] 비정상 상황 ===============

@pytest.mark.parametrize("corrupt", [
    {"v": 1},                                                    # 키 누락
    {"v": 1, "ph": 1, "ps": None, "sa": 0, "sr": False, "ss": 0, "h": 0, "a": 0, "ev": [],
     "ar": False, "aa": False, "ab": False, "et": False, "pH": [], "pA": [], "pf": True, "pd": False,
     "t": 0, "w": 1},                                            # null 숫자
    {"v": 1, "ph": 99, "ps": 0, "sa": 0, "sr": False, "ss": 0, "h": 0, "a": 0, "ev": [],
     "ar": False, "aa": False, "ab": False, "et": False, "pH": [], "pA": [], "pf": True, "pd": False,
     "t": 0, "w": 1},                                            # 없는 단계
    {"v": 1, "ph": 1, "ps": 0, "sa": 0, "sr": False, "ss": 0, "h": 0, "a": 0, "ev": "x",
     "ar": False, "aa": False, "ab": False, "et": False, "pH": [], "pA": [], "pf": True, "pd": False,
     "t": 0, "w": 1},                                            # 기록이 배열 아님
    {"v": 1, "ph": 1, "ps": 0, "sa": 0, "sr": False, "ss": 0, "h": 0, "a": 0, "ev": [{"k": None}],
     "ar": False, "aa": False, "ab": False, "et": False, "pH": [], "pA": [], "pf": True, "pd": False,
     "t": 0, "w": 1},                                            # 기록 항목 손상
    {"v": 1, "ph": 8, "ps": 0, "sa": 0, "sr": False, "ss": 0, "h": 0, "a": 0, "ev": [],
     "ar": False, "aa": False, "ab": False, "et": False, "pH": [1, "a"], "pA": None, "pf": 3, "pd": False,
     "t": 0, "w": 1},                                            # 승부차기 손상
    "garbage",
])
def test_corrupt_saved_match_never_crashes_app(corrupt):
    dev = Device()
    dev.storage["match"] = corrupt
    w = W(dev=dev)                     # 실행 + 렌더링
    for k in ["START", "UP", "BACK", "BACK", "DOWN", "BACK", "MENU", "BACK"]:
        if not w.running:
            break
        w.press(k); w.advance(2 * SEC)
    # 앱이 죽지 않고, 손상된 값으로 복원하지 않아야 함
    if w.running:
        assert w.m.phase in range(9)
        assert w.m.home == w.m.countKind("HG") and w.m.away == w.m.countKind("AG")


def test_restore_inconsistent_score_is_recomputed():
    w = mid_match()
    w.crash()
    w.dev.storage["match"]["h"] = 7          # 기록에는 홈 골 1개
    w.launch()
    assert w.m.home == w.m.countKind("HG") == 1


def test_wall_clock_far_future_no_overflow():
    w = mid_match()
    w.crash()
    w.dev.reboot(gap_ms=30 * 365 * 24 * 3600 * SEC, new_uptime_ms=MIN)   # 시계가 30년 뒤로 튐
    w.launch()
    assert w.m.phase == PH_PRE


def test_restore_reboot_with_coincident_uptime():
    # 재부팅 후 우연히 업타임이 저장 시점보다 조금 큰 경우 → 같은 부팅으로 오판하면 시간이 틀어짐
    w = mid_match()
    saved_t = w.dev.storage["match"]["t"]
    w.crash()
    # 저장 후 30초 뒤 죽고, 재부팅까지 100초 → 실제 경과 130초인데 새 업타임 차이는 60초
    w.dev.reboot(gap_ms=100 * SEC, new_uptime_ms=i32(saved_t + 60 * SEC))
    w.launch()
    exp = 2 * SEC + 10 * MIN + 30 * SEC + 100 * SEC
    assert abs(w.m.periodElapsed() - exp) <= 3 * SEC, (w.m.periodElapsed() - exp)


def test_restore_when_wall_clock_jumped_back_while_dead():
    w = mid_match()
    w.crash()
    w.advance(5 * MIN, tick=False)
    w.dev.wall_ms -= 3600 * SEC              # 앱이 죽어 있는 동안 시계가 1시간 뒤로
    w.launch()
    exp = 2 * SEC + 10 * MIN + 30 * SEC + 5 * MIN
    assert abs(w.m.periodElapsed() - exp) <= SEC, (w.m.periodElapsed() - exp)


def test_restore_twice_and_crash_during_restored_match():
    w = mid_match()
    for _ in range(3):
        w.crash(); w.advance(30 * SEC); w.launch()
    assert w.m.home == 1 and w.m.countKind("AY") == 1
    assert sum(1 for s in w.dev.sessions if s.isRecording()) == 4   # 죽은 세션 3개 + 현재


def test_storage_full_does_not_stop_match():
    w = W()
    w.dev.storage_limit = 50
    w.kickoff(); w.settle()
    for _ in range(5):
        w.goal(True, 9)
    assert w.m.home == 5 and w.running


def test_vibration_exception_ignored():
    w = W()
    w.dev.vibrate_raises = True
    w.kickoff(); w.settle(); w.advance(46 * MIN)
    assert w.running


def test_no_second_alert_when_delay_after_added_time_end():
    w = W(halfLen=10)
    w.kickoff(); w.settle()
    w.press("START"); w.advance(60 * SEC); w.press("START")        # 추가 1분
    w.advance(10 * MIN - 62 * SEC + 60 * SEC)                       # 추가시간 끝 알림
    n0 = w.big_vibes()
    assert n0 >= 2
    w.press("START"); w.advance(30 * SEC); w.press("START")         # 추가시간 끝난 뒤 지연 30초
    w.advance(31 * SEC)
    assert w.big_vibes() == n0                                      # 재개해도 다시 안 울림


def test_accidental_up_then_start_does_not_record_goal():
    w = W()
    w.kickoff(); w.settle()
    w.press("UP")                       # 뛰다가 UP 이 눌림 → 골 메뉴
    w.press("START"); w.press("START"); w.press("START")   # 지연 측정하려고 START 연타
    assert w.m.home == 0 and w.m.away == 0


def test_accidental_down_then_start_does_not_record_card():
    w = W()
    w.kickoff(); w.settle()
    w.press("DOWN")
    w.press("START"); w.press("START"); w.press("START")
    assert w.m.countKind("HY") + w.m.countKind("HR") + w.m.countKind("AY") + w.m.countKind("AR") == 0


def test_accidental_back_then_double_start_does_not_end_half():
    w = W()
    w.kickoff(); w.settle(); w.advance(20 * MIN)
    w.press("BACK")
    w.press("START"); w.press("START")
    assert w.m.phase == PH_H1


def test_every_menu_item_in_every_phase_is_safe():
    """모든 단계에서 메뉴의 모든 항목을 열었다가 취소/뒤로 → 앱이 죽지 않아야 함"""
    def reach(phase_steps):
        w = W()
        for s in phase_steps:
            s(w)
        return w

    steps = {
        "PRE": [],
        "H1": [lambda w: w.kickoff(), lambda w: w.settle()],
        "HT": [lambda w: w.kickoff(), lambda w: w.settle(), lambda w: w.end_period()],
        "HT_READY": [lambda w: w.kickoff(), lambda w: w.settle(), lambda w: w.end_period(), lambda w: w.settle(),
                     lambda w: w.press("START"), lambda w: w.settle()],
        "FT": [lambda w: w.kickoff(), lambda w: w.settle(), lambda w: w.end_period(), lambda w: w.settle(),
               lambda w: w.start_half(), lambda w: w.settle(), lambda w: w.end_period()],
    }
    for name, st in steps.items():
        w = reach(st)
        w.press("BACK" if name != "PRE" else "UP")
        labels = w.menu_labels()
        for lab in labels:
            w2 = reach(st)
            w2.press("BACK" if name != "PRE" else "UP")
            w2.choose(lab)
            for _ in range(3):
                if w2.running and len(w2.ui.stack) > 1:
                    w2.press("BACK")
            assert w2.running or lab in ("앱 종료",), (name, lab)


def test_render_all_phases_hr_and_no_number_font_violations():
    for hr in (None, 0, 230):
        w = W()
        w.dev.hr = hr
        w.render()
        w.kickoff(); w.settle(); w.render()
        w.advance(46 * MIN); w.render()                        # 정규시간 초과 표시
        w.press("START"); w.advance(5 * SEC); w.render()       # 지연 표시
        w.end_period(); w.render()
        w.advance(20 * MIN); w.render()                        # 휴식 초과
        w.press("START"); w.advance(45 * MIN); w.end_period(); w.render()
        w.press("BACK"); w.choose("경기 기록"); w.render(); w.press("UP"); w.press("DOWN"); w.press("BACK")
        w.press("BACK"); w.choose("승부차기"); w.choose("홈 먼저")
        for i in range(20):
            w.press("UP" if i % 3 else "DOWN")
        w.render()
        assert not w.dc.violations, w.dc.violations
    assert not STRING_EQ_WARNINGS


def test_log_view_with_many_events():
    w = W()
    w.kickoff(); w.settle()
    w.m.askNum = False
    for i in range(60):
        w.goal(i % 2 == 0)
    w.press("BACK"); w.choose("경기 기록")
    for _ in range(100):
        w.press("UP")
    w.render()
    for _ in range(100):
        w.press("DOWN")
    w.render()
    assert w.top_kind() == "C_TimelineView"


def test_rapid_1000_start_presses_during_play():
    w = W()
    w.kickoff(); w.settle()
    rng = random.Random(3)
    expected, stopped = 0, False
    for _ in range(1000):
        w.press("START")
        stopped = not stopped
        dt = rng.randint(10, 700)
        if stopped:
            expected += dt
        w.advance(dt)
    assert w.m.stoppageMs() == expected


@pytest.mark.parametrize("seed", range(4 if os.environ.get("FAST") else 25))
def test_ui_fuzz_random_buttons_crashes_and_time(seed):
    """실제 화면 스택으로 무작위 버튼 1,000회 + 무작위 시간/화면꺼짐/앱 강제종료/재부팅"""
    rng = random.Random(seed)
    w = W()
    for step in range(1000):
        r = rng.random()
        if not w.running:
            w.launch()
            continue
        if r < 0.80:
            w.press(rng.choice(["START", "START", "UP", "DOWN", "BACK", "MENU"]))
        elif r < 0.97:
            w.advance(rng.choice([100, 900, 5 * SEC, 70 * SEC, 12 * MIN]), tick=rng.random() < 0.8)
        elif r < 0.985:
            w.crash(); w.advance(rng.randint(0, 3 * MIN), tick=False)
        elif r < 0.993:
            w.stop_by_system()
        else:
            w.crash(); w.dev.reboot(rng.randint(0, 5 * MIN), rng.randint(0, 3 * MIN))
        if w.running:
            m = w.m
            assert m.home == m.countKind("HG") and m.away == m.countKind("AG")
            assert 0 <= m.phase <= 8
            assert m.stoppageMs() >= 0
            assert abs(len(m.psoH) - len(m.psoA)) <= 1
            assert len(w.ui.stack) >= 1
            assert not w.dc.violations
    closed = [s for s in w.dev.sessions if s.result is not None]
    assert all(s.result in ("saved", "discarded") for s in closed)


def test_storage_write_count_and_size_typical_match():
    w = W()
    w.kickoff(); w.settle()
    for i in range(10):
        w.goal(i % 2 == 0, i + 1); w.card(i % 2 == 1, False, i + 20)
        w.press("START"); w.advance(30 * SEC); w.press("START")
    from mcrt.runtime import _size
    size = _size(w.dev.storage["match"])
    print(f"\n[측정] 이벤트 {len(w.m.events)}개 저장 크기 약 {size}바이트, 저장 횟수 {w.dev.storage_writes}")
    assert size < 8000


# =============== 뮤테이션 테스트로 찾은 테스트 빈틈 보강 ===============

def test_minute_label_exact_boundaries():
    w = W()
    w.kickoff()
    w.advance(44 * MIN + 59 * SEC)
    assert w.m.minuteLabel() == "45'"
    w.advance(SEC)
    assert w.m.minuteLabel() == "45+1'"
    w.end_period(); w.advance(MIN); w.start_half()
    assert w.m.minuteLabel() == "46'"
    w.advance(44 * MIN + 59 * SEC)
    assert w.m.minuteLabel() == "90'"


def test_wall_clock_gap_that_overflows_to_tiny_value_is_not_restored():
    # (4,294,968초 × 1000) 는 32비트에서 704ms 로 넘쳐버림 → 50일 전 경기를 방금 경기로 오인하면 안 됨
    w = mid_match()
    w.crash()
    w.dev.reboot(gap_ms=4_294_968 * SEC, new_uptime_ms=MIN)
    w.launch()
    assert w.m.phase == PH_PRE


def test_end_period_outside_play_is_noop():
    for setup in ("PRE", "HT", "FT"):
        w = W()
        if setup != "PRE":
            w.kickoff(); w.settle(); w.end_period()
        if setup == "FT":
            w.settle(); w.start_half(); w.settle(); w.end_period()
        before = (w.m.phase, len(w.m.events), len(w.dev.vibes))
        w.m.endPeriod()
        assert (w.m.phase, len(w.m.events), len(w.dev.vibes)) == before


# =============== 유니폼 색 직접 고르기 / 큰 시계 ===============

def test_old_color_index_setting_is_migrated():
    w = W(homeColor=5, awayColor=4)             # 예전 버전: 노랑, 검정 번호
    assert w.m.homeColor == 0xFFFF00 and w.m.awayColor == 0x000000


def test_badge_text_contrast_any_color():
    for col, expect_black in [(0xFFFF00, True), (0xFFFFFF, True), (0x000080, False), (0x000000, False), (0xFF0000, False)]:
        w = W(homeRgb=col)
        w.render()
        drawn = [d for d in w.dc.drawn if d[0] == "0"]
        assert drawn, "점수 숫자를 그리지 않음"
        fg = drawn[0][2]
        black = w.G["Graphics"].COLOR_BLACK
        assert (fg == black) == expect_black, (hex(col), fg)


def _clock_draws(w):
    CF = w.dc.ops and __import__("mcrt.runtime", fromlist=["CustomFont"]).CustomFont
    return [op for op in w.dc.ops if op[0] == "text" and isinstance(op[3], CF)]


def _fits_circle(w, op):
    _, x, y, font, text, just, _ = op
    dc = w.dc
    fh, tw = dc.getFontHeight(font), dc.getTextWidthInPixels(text, font)
    r = dc.w / 2
    dy = abs(y - r) + fh / 2
    return tw / 2 <= (r * r - dy * dy) ** 0.5, (text, tw, fh, y)


def test_clock_uses_big_custom_font_and_fits_round_screen():
    for size in (416, 360):
        w = W(halfLen=25)
        w.dc.w = w.dc.h = size
        w.kickoff(); w.settle(); w.advance(12 * MIN - w.m.periodElapsed())
        w.render()
        ops = _clock_draws(w)
        assert len(ops) == 1 and ops[0][4] == "12:00"
        assert ops[0][3].name == "ClockXL", (size, ops[0][3])          # 가장 큰 글꼴
        assert w.dc.getFontHeight(ops[0][3]) >= size * 0.25            # 가민 스톱워치 숫자보다 크게
        ok, info = _fits_circle(w, ops[0]); assert ok, info
        # 추가시간: 두 줄 모두 원 안에
        w.advance(14 * MIN); w.render()                                 # 정규 25분 지나도
        ops = _clock_draws(w)
        assert [o[4] for o in ops] == ["26:00"] and ops[0][3].name == "ClockXL"   # 한 줄로 계속 흐름
        ok, info = _fits_circle(w, ops[0]); assert ok, info
    # 120분대처럼 긴 시간은 한 단계 작은 글꼴로, 그래도 원 안에
    w2 = W(halfLen=60, etLen=30)
    w2.kickoff(); w2.settle(); w2.advance(60 * MIN); w2.end_period(); w2.advance(MIN); w2.start_half()
    w2.advance(60 * MIN); w2.end_period(); w2.start_et(); w2.advance(29 * MIN - w2.m.periodElapsed())
    w2.render()
    ops = _clock_draws(w2)
    assert ops[0][4] == "149:00" and ops[0][3].name == "ClockL"
    ok, info = _fits_circle(w2, ops[0]); assert ok, info


def test_main_screen_rows_do_not_overlap():
    """점수 원·카드·시계·안내/지연·하단 줄이 위아래로 겹치지 않음"""
    for size in (416, 360):
        w = W()
        w.dc.w = w.dc.h = size
        w.kickoff(); w.settle(); w.card(True, False, 4); w.card(True, True, 5)
        w.press("START"); w.advance(30 * SEC)          # 지연 중
        w.render()
        dc = w.dc
        clock = _clock_draws(w)[0]
        ch = dc.getFontHeight(clock[3])
        c_top, c_bot = clock[2] - ch / 2, clock[2] + ch / 2
        badge = [o for o in dc.ops if o[0] == "fc" and o[3] > 20][0]
        assert badge[2] + badge[3] <= c_top, "점수 원이 시계와 겹침"
        cards = [o for o in dc.ops if o[0] == "fr"]
        assert cards and all(o[2] + o[4] <= c_top + 4 for o in cards), "카드가 시계와 겹침"
        info = [o for o in dc.ops if o[0] == "text" and o[4].startswith("지연")][0]
        i_top = info[2] - dc.getFontHeight(info[3]) / 2
        assert c_bot <= i_top + 4, ("시계와 지연 글자가 겹침", c_bot, i_top)


# =============== 기본 경기 시간 25/25/10 ===============

def test_fresh_install_defaults_25_25_10():
    w = Watch()                                      # 저장된 설정 없음
    assert (w.m.halfLenMin, w.m.breakMin) == (25, 10)
    assert "2x25" in w.m.phaseLabel()
    w.kickoff()
    n0 = w.big_vibes()
    w.advance(25 * MIN - SEC); assert w.big_vibes() == n0
    w.advance(SEC); assert w.big_vibes() == n0 + 1  # 25분 정규시간 알림
    w.end_period(); w.render()
    assert "10:00" in w.dc.texts                    # 하프타임 10분 카운트다운
    w.advance(10 * MIN)
    assert w.big_vibes() == n0 + 1                  # 정규 끝만 (전반 종료·휴식 끝은 조용)
    w.press("START"); w.advance(25 * MIN)
    assert w.G["fmtMs"](w.m.periodOffsetMs() + w.m.periodElapsed()) == "50:00"
    assert w.m.minuteLabel() == "50+1'"                # 후반 정규 끝 = 50분


def test_old_45_15_settings_migrated_once_then_user_choice_kept():
    w = Watch(halfLen=45, breakLen=15)               # 이전 버전 사용자 (settingsVer 없음)
    assert (w.m.halfLenMin, w.m.breakMin) == (25, 10)
    w.press("UP"); w.choose("하프 시간"); w.choose("30분")
    w.press("BACK"); w.press("BACK")
    w.launch()
    assert w.m.halfLenMin == 30                     # 사용자가 바꾼 값은 유지




# =============== 터치 숫자패드 ===============

def test_numpad_touch_entry_two_digits():
    w = W()
    w.kickoff(); w.settle()
    w.open_event(2, True)
    assert w.top_kind() == "C_NumPadView"
    w.render()
    w.tap(*w.pad_key_xy(1)); w.tap(*w.pad_key_xy(0)); w.tap(*w.pad_key_xy(7))   # 세 번째 자리는 무시
    assert w.top()[0].digits == "10"
    w.tap(*w.pad_key_xy(-2))
    assert w.m.home == 1 and w.m.events[-1]["n"] == 10 and w.top_kind() == "C_RefView"


def test_numpad_delete_leading_zero_and_no_number():
    w = W()
    w.kickoff(); w.settle()
    w.open_event(0, False)
    v = w.top()[0]
    w.tap(*w.pad_key_xy(0)); w.tap(*w.pad_key_xy(7))
    assert v.digits == "7"                           # 앞자리 0 은 버림
    w.tap(*w.pad_key_xy(-1))
    assert v.digits == ""
    w.tap(*w.pad_key_xy(-1))                         # 빈 상태에서 지움 → 안전
    w.tap(*w.pad_key_xy(-2))                         # 번호 없이 확인
    assert w.m.events[-1]["t"] == "경고 원정" and w.m.events[-1]["n"] == 0


def test_numpad_buttons_only_and_back_behaviour():
    w = W()
    w.kickoff(); w.settle()
    w.open_event(2, False)
    v = w.top()[0]
    w.press("DOWN")                                  # 0 → 99 로 순환
    assert v.digits == "99"
    w.press("UP")                                    # 99 → 0(없음)
    assert v.digits == ""
    for _ in range(23): w.press("UP")
    w.press("BACK")                                  # 한 자리 지움 → "2"
    assert v.digits == "2"
    w.press("BACK"); w.press("BACK")                 # 비면 취소
    assert w.m.away == 0 and w.top_kind() == "C_RefView"
    w.open_event(2, False); w.enter_number(11, by_touch=False)
    assert w.m.away == 1 and w.m.events[-1]["n"] == 11


def test_numpad_taps_outside_keys_and_swipes_ignored():
    w = W()
    w.kickoff(); w.settle()
    w.open_event(2, True)
    for x, y in [(0, 0), (208, 40), (415, 415), (208, 208 + 8), (5, 300), (-10, 999)]:
        w.tap(x, y)
    assert w.top_kind() == "C_NumPadView" and w.m.home == 0


def test_numpad_keys_inside_round_screen_and_not_overlapping():
    w = W()
    w.kickoff(); w.settle()
    w.open_event(2, True)
    v = w.top()[0]
    rects = [v.keyRect(i, 416, 416) for i in range(12)]
    for x, y, hw, hh in rects:
        for cx, cy in [(x - hw, y - hh), (x + hw, y - hh), (x - hw, y + hh), (x + hw, y + hh)]:
            assert (cx - 208) ** 2 + (cy - 208) ** 2 <= 206 ** 2      # 모서리가 원 안
    for i in range(12):
        for j in range(i + 1, 12):
            a, b = rects[i], rects[j]
            assert abs(a[0] - b[0]) >= a[2] + b[2] or abs(a[1] - b[1]) >= a[3] + b[3]
    assert min(r[2] for r in rects) * 2 >= 416 * 0.18                 # 손가락 크기(약 7mm 이상)


def test_numpad_every_key_reachable_by_tap():
    w = W()
    w.kickoff(); w.settle()
    w.open_event(2, True)
    v = w.top()[0]
    for k in [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]:
        x, y = w.pad_key_xy(k)
        assert v.keyAt(x, y, 416, 416) == k


# =============== 터치 색상환 ===============

def open_wheel(w, home=True):
    w.press("UP"); w.choose("홈 유니폼" if home else "원정 유니폼"); w.choose("직접 고르기")
    assert w.top_kind() == "C_ColorWheelView"
    return w.top()[0]


def test_hsv_conversion_primaries():
    f = W().G["hsvToRgb"]
    assert f(0, 100, 100) == 0xFF0000 and f(120, 100, 100) == 0x00FF00 and f(240, 100, 100) == 0x0000FF
    assert f(60, 100, 100) == 0xFFFF00 and f(0, 0, 100) == 0xFFFFFF and f(0, 100, 0) == 0
    assert f(360, 100, 100) == 0xFF0000 and f(-120, 100, 100) == 0x0000FF
    for hue in range(0, 360, 7):
        for sat in (0, 25, 50, 100):
            for val in (35, 65, 100):
                c = f(hue, sat, val)
                assert 0 <= c <= 0xFFFFFF


def test_color_wheel_touch_select_and_save():
    w = W()
    v = open_wheel(w, home=False)
    w.render()
    assert w.dc.polys >= 24 * 4
    import math
    g = v.geom(416, 416)
    # 바깥 고리, 120~135도 방향(초록) 터치
    a = math.radians(127)
    w.tap(g[0] + g[2] * 0.9 * math.cos(a), g[1] + g[2] * 0.9 * math.sin(a))
    assert (v.hueIdx, v.ringIdx) == (8, 3)
    expect = v.color()
    assert expect == w.G["hsvToRgb"](120, 100, 100)
    w.press("START")
    assert w.m.awayColor == expect and w.top_kind() == "Menu2"
    w.press("BACK"); w.press("BACK")
    w.launch()
    assert w.m.awayColor == expect


def test_color_wheel_brightness_buttons_and_inner_ring():
    w = W()
    v = open_wheel(w)
    b = v.valButton(2, 416, 416)
    w.tap(b[0], b[1])
    assert v.valIdx == 2
    g = v.geom(416, 416)
    w.tap(g[0] + 3, g[1] + 2)                        # 정중앙 = 가장 연한 고리
    assert v.ringIdx == 0
    c = v.color()
    w.press("START")
    assert w.m.homeColor == c


def test_color_wheel_buttons_only_and_cancel():
    w = W()
    v = open_wheel(w)
    start = (v.hueIdx, v.ringIdx, v.valIdx)
    assert w.m.homeColor == 0xFF0000 and start == (0, 3, 0)     # 지금 색(빨강) 칸에서 시작
    for _ in range(30): w.press("DOWN")              # 색상 회전(순환)
    w.press("MENU")                                  # 진하기 변경
    assert v.hueIdx == (0 - 30) % 24 and v.ringIdx == 0
    w.press("BACK")                                  # 취소
    assert w.m.homeColor == 0xFF0000 and w.top_kind() == "Menu2"


def test_color_wheel_random_taps_never_crash():
    import random
    rng = random.Random(5)
    w = W()
    v = open_wheel(w)
    for _ in range(500):
        w.tap(rng.uniform(-20, 440), rng.uniform(-20, 440))
        assert 0 <= v.hueIdx < 24 and 0 <= v.ringIdx < 4 and 0 <= v.valIdx < 3
    w.press("START")
    assert 0 <= w.m.homeColor <= 0xFFFFFF


def test_color_name_for_custom_color():
    w = W()
    v = open_wheel(w)
    w.press("UP"); w.press("MENU")                   # 연한 주황빛 → 기본색 아님
    w.press("START")
    assert w.m.colorName(True) == "직접 고른 색"


# =============== 연장전 기본 10분 ===============

def test_extra_time_default_10_and_migration_from_v2():
    w = Watch()
    assert w.m.etLenMin == 10
    w2 = Watch(halfLen=30, breakLen=5, etLen=15, settingsVer=2)   # v2 사용자: 하프/휴식은 유지, 연장만 10분
    assert (w2.m.halfLenMin, w2.m.breakMin, w2.m.etLenMin) == (30, 5, 10)
    w2.press("UP"); w2.choose("연장 시간"); w2.choose("15분"); w2.press("BACK"); w2.press("BACK")
    w2.launch()
    assert w2.m.etLenMin == 15


# =============== 아이콘 입력 화면 (경고 / 퇴장 / 골) ===============

def test_icon_grid_touch_each_kind_records_correctly():
    w = W()
    w.kickoff(); w.settle()
    w.card(True, False, 7)            # 홈 경고 #7 (터치)
    w.card(False, True, 4)            # 원정 퇴장 #4
    w.goal(False, 9)                  # 원정 골 #9
    ks = [(e["k"], e["n"]) for e in w.m.events if e["k"] != "P"]
    assert ks == [("HY", 7), ("AR", 4), ("AG", 9)]
    assert w.m.away == 1 and w.top_kind() == "C_RefView"


def test_icon_grid_buttons_only_flow():
    w = W()
    w.kickoff(); w.settle()
    w.open_event(2, True, by_touch=False)        # DOWN x3 → 골, START, DOWN → 홈, START
    w.enter_number(10, by_touch=False)
    assert w.m.home == 1 and w.m.events[-1]["n"] == 10
    w.open_event(0, False, by_touch=False)
    w.enter_number(0, by_touch=False)
    assert w.m.events[-1]["k"] == "AY"


def test_icon_grid_no_selection_start_closes_and_back_closes():
    w = W()
    w.kickoff(); w.settle()
    w.press("UP"); w.press("START")
    assert w.top_kind() == "C_RefView"
    w.press("DOWN"); w.press("BACK")
    assert w.top_kind() == "C_RefView"
    w.press("UP"); w.tap(*w.top()[0].slot(2, 416, 416)[:2])   # 골 → 팀 선택
    w.press("START")                                           # 팀 미선택 START → 닫기
    w.press("UP"); w.tap(*w.top()[0].slot(0, 416, 416)[:2]); w.press("BACK")
    assert w.top_kind() == "C_RefView" and w.m.home == 0 and len([e for e in w.m.events if e["k"] != "P"]) == 0


def test_icon_grid_without_number_entry():
    w = W(askNum=False)
    w.kickoff(); w.settle()
    w.open_event(2, False)
    assert w.m.away == 1 and w.top_kind() == "C_RefView"


def test_icon_and_team_targets_inside_screen_and_big_enough():
    w = W()
    w.kickoff(); w.settle()
    w.press("UP")
    g = w.top()[0]
    for i in range(4):
        x, y, r = g.slot(i, 416, 416)
        assert (x - 208) ** 2 + (y - 208) ** 2 <= (208 - r) ** 2      # 원이 화면 안
        assert r * 2 >= 416 * 0.22
        assert g.hit(x, y, 416, 416) == i
    w.tap(*g.slot(1, 416, 416)[:2])
    t = w.top()[0]
    for i in range(2):
        x, y, r = t.slot(i, 416, 416)
        assert (x - 208) ** 2 + (y - 208) ** 2 <= (208 - r) ** 2
        assert t.hit(x, y, 416, 416) == i


def test_icon_screens_random_taps_and_swipes_never_crash():
    import random
    rng = random.Random(11)
    w = W()
    w.kickoff(); w.settle()
    for _ in range(300):
        if w.top_kind() == "C_RefView":
            w.press("UP")
        k = w.top_kind()
        r = rng.random()
        if r < 0.7:
            w.tap(rng.uniform(-10, 430), rng.uniform(-10, 430))
        elif r < 0.85:
            w.swipe(rng.choice(["UP", "DOWN"]))
        else:
            w.press(rng.choice(["UP", "DOWN", "BACK", "START"]))
        assert w.running
        assert w.m.home == w.m.countKind("HG") and w.m.away == w.m.countKind("AG")
    assert not w.dc.violations


# =============== 경기 기록 타임라인 / 지난 경기 ===============

def play_short_match(w, goals=((True, 9),), cards=((False, False, 4),)):
    w.kickoff(); w.settle()
    for h, n in goals:
        w.goal(h, n)
    for h, red, n in cards:
        w.card(h, red, n)
    w.advance(45 * MIN); w.end_period(); w.advance(MIN); w.start_half()
    w.advance(45 * MIN); w.end_period()


def test_period_end_events_carry_score():
    w = W()
    play_short_match(w, goals=((True, 9), (True, 11)))
    ends = [e for e in w.m.events if e["k"] == "P" and "종료" in e["t"]]
    assert [e["s"] for e in ends] == ["2-0", "2-0"]


def test_timeline_current_match_layout_and_scroll():
    w = W()
    play_short_match(w, goals=((True, 9), (False, 3), (True, 0)), cards=((False, False, 4), (True, True, 8)))
    w.press("BACK"); w.choose("경기 기록")
    assert w.top_kind() == "C_TimelineView"
    v = w.top()[0]
    w.render()
    texts = w.dc.texts
    assert "킥오프 (홈)" in texts and "후반 종료 (2-1)" not in texts   # 처음엔 맨 위 = 킥오프
    n = len(v.rec["ev"])
    for _ in range(50): w.press("DOWN")
    assert v.offset == n - 4
    w.render()
    assert "후반 종료 (2-1)" in w.dc.texts            # 끝까지 내리면 마지막 기록
    w.swipe("DOWN"); assert v.offset == n - 5
    for _ in range(50): w.swipe("DOWN")
    assert v.offset == 0
    w.press("START"); w.tap(100, 100)                 # 아무 일 없음
    w.press("BACK")
    assert w.top_kind() == "C_RefView"


def test_timeline_rows_in_chronological_order_top_to_bottom():
    w = W()
    w.kickoff(); w.settle()
    w.goal(True, 10); w.advance(MIN); w.card(False, False, 4); w.advance(MIN); w.goal(False, 7)
    w.press("BACK"); w.choose("경기 기록"); w.render()
    ys = {t: y for t, f, c, y in w.dc.drawn}
    assert ys["킥오프 (홈)"] < ys["#10"] < ys["#4"] < ys["#7"]


def test_timeline_sides_home_left_away_right():
    w = W()
    w.kickoff(); w.settle()
    w.goal(True, 10); w.goal(False, 20)
    w.press("BACK"); w.choose("경기 기록")
    w.render()
    G = w.G["Graphics"]
    hx, hj = w.dc.pos["#10"]
    ax, aj = w.dc.pos["#20"]
    assert hx < 208 and hj & G.TEXT_JUSTIFY_RIGHT == G.TEXT_JUSTIFY_RIGHT     # 홈 = 왼쪽, 오른쪽 정렬
    assert ax > 208 and aj & G.TEXT_JUSTIFY_LEFT == G.TEXT_JUSTIFY_LEFT       # 원정 = 오른쪽, 왼쪽 정렬


def test_history_saved_after_save_and_viewable_later():
    w = W()
    play_short_match(w)
    w.settle(); w.press("START"); w.press("START")    # 저장 후 새 경기
    assert w.running and w.m.phase == PH_PRE
    w.press("BACK")                                   # 앱 끄고
    w.dev.advance(3 * 3600 * SEC)
    w.launch()
    w.press("UP"); w.choose("지난 경기 기록")
    labels = w.menu_labels()
    assert labels[0] == "홈 1 : 0 원정" and labels[-1] == "기록 모두 삭제"
    assert w.top()[0].items[0].sub.count("/") == 1   # 날짜 표시
    w.choose("홈 1 : 0 원정")
    assert w.top_kind() == "C_TimelineView"
    w.render()
    assert "#9" in w.dc.texts and "#4" in w.dc.texts
    w.press("BACK")
    assert w.top_kind() == "Menu2"                    # 목록으로 돌아감


def test_discarded_match_not_in_history():
    w = W()
    play_short_match(w)
    w.press("BACK"); w.choose("경기 삭제"); w.press("START")
    w.launch()
    assert w.m.loadHistory() == []
    w.press("UP"); w.choose("지난 경기 기록")
    assert w.menu_labels() == ["저장된 경기 없음"]
    w.press("START")
    assert w.top_kind() == "C_RefView"


def test_history_keeps_latest_10_and_deletes_old_keys():
    w = W(askNum=False)
    for i in range(13):
        w.kickoff(); w.settle()
        for _ in range(i % 4):
            w.goal(True)
        w.advance(45 * MIN); w.end_period(); w.advance(MIN); w.start_half(); w.advance(45 * MIN); w.end_period()
        w.settle(); w.press("START"); w.press("START")
        w.launch()
    hist = w.m.loadHistory()
    assert len(hist) == 10
    assert [h["h"] for h in hist][:4] == [12 % 4, 11 % 4, 10 % 4, 9 % 4]   # 최신이 먼저
    keys = [k for k in w.dev.storage if k.startswith("hist") and k not in ("histIdx", "histNext")]
    assert len(keys) == 10


def test_corrupt_history_entry_skipped_and_clear_all():
    w = W()
    play_short_match(w)
    w.settle(); w.press("START"); w.press("START")
    w.launch()
    slot = w.dev.storage["histIdx"][0]
    w.dev.storage["histIdx"] = [slot, 77, "x"]
    w.dev.storage["hist77"] = {"v": 1, "h": None}
    w.launch()
    assert len(w.m.loadHistory()) == 1
    w.press("UP"); w.choose("지난 경기 기록"); w.choose("기록 모두 삭제"); w.press("START")
    assert w.m.loadHistory() == [] and "hist" + str(slot) not in w.dev.storage


def test_history_storage_full_does_not_block_save():
    w = W()
    play_short_match(w)
    w.dev.storage_limit = 100
    w.settle(); w.press("START"); w.press("START")
    assert w.running and w.dev.sessions[0].result == "saved"
    assert w.m.phase == PH_PRE and w.top_kind() == "C_RefView"       # 앱은 그대로, 새 경기 준비 화면
    assert "match" not in w.dev.storage


def test_history_garbage_index_never_crashes():
    for bad in ["x", {"a": 1}, [None, -1, 3.5], 5]:
        w = W()
        w.dev.storage["histIdx"] = bad
        w.launch()
        assert w.m.loadHistory() == []
        w.press("UP"); w.choose("지난 경기 기록"); w.press("BACK")



# =============== [회귀] 실기기 터치 버그 (2026-11-18 신고) ===============
# 원인: 가민은 탭을 onSelect(START 와 같은 동작)로 먼저 보냄 → 화면이 닫히거나 바로 확인됨
#   - 아이콘 터치 → 아무것도 선택 안 된 START 로 처리돼 화면이 닫힘
#   - 숫자패드에서 첫 숫자 터치 → 확인으로 처리돼 한 자리만 입력됨
#   - 색상환 터치 → 저장으로 처리돼 지금 색 그대로 닫힘
# 두 가지 입력 전달 순서 모두에서 검증

ORDERS = [False, True]


@pytest.mark.parametrize("input_first", ORDERS)
def test_reg_numpad_stays_open_for_two_digits(input_first):
    w = W(input_first=input_first)
    w.kickoff(); w.settle()
    w.open_event(2, True)
    w.tap(*w.pad_key_xy(1))
    assert w.top_kind() == "C_NumPadView"            # 첫 숫자 터치 후에도 열려 있어야 함
    w.tap(*w.pad_key_xy(2))
    assert w.top()[0].digits == "12"
    w.press("START")                                 # 실제 START 버튼 = 확인
    assert w.m.events[-1]["n"] == 12 and w.top_kind() == "C_RefView"


@pytest.mark.parametrize("input_first", ORDERS)
def test_reg_icon_touch_selects(input_first):
    w = W(input_first=input_first)
    w.kickoff(); w.settle()
    w.press("UP")
    w.tap(*w.top()[0].slot(0, 416, 416)[:2])         # 경고 아이콘 터치
    assert w.top_kind() == "C_TeamPickView" and w.top()[0].kind == 0
    w.tap(*w.top()[0].slot(1, 416, 416)[:2])         # 원정 터치
    assert w.top_kind() == "C_NumPadView"
    w.tap(*w.pad_key_xy(2)); w.tap(*w.pad_key_xy(3)); w.tap(*w.pad_key_xy(-2))
    assert (w.m.events[-1]["k"], w.m.events[-1]["n"]) == ("AY", 23)


@pytest.mark.parametrize("input_first", ORDERS)
def test_reg_color_wheel_touch_changes_color_not_closes(input_first):
    import math
    w = W(input_first=input_first)
    w.press("UP"); w.choose("홈 유니폼"); w.choose("직접 고르기")
    v = w.top()[0]
    g = v.geom(416, 416)
    a = math.radians(247)                            # 파랑 쪽
    w.tap(g[0] + g[2] * 0.9 * math.cos(a), g[1] + g[2] * 0.9 * math.sin(a))
    assert w.top_kind() == "C_ColorWheelView"        # 터치로 닫히지 않음
    assert v.hueIdx == 16
    b = v.valButton(1, 416, 416); w.tap(b[0], b[1])
    assert v.valIdx == 1 and w.top_kind() == "C_ColorWheelView"
    picked = v.color()
    w.press("START")                                 # START 버튼으로 저장
    assert w.m.homeColor == picked and picked != 0xFF0000


@pytest.mark.parametrize("input_first", ORDERS)
def test_reg_main_screen_tap_does_not_toggle_stoppage(input_first):
    w = W(input_first=input_first)
    w.kickoff(); w.settle()
    for x, y in [(208, 208), (100, 300), (300, 100)]:
        w.tap(x, y)
    w.swipe("UP"); w.swipe("DOWN")
    assert not w.m.isStopped() and w.top_kind() == "C_RefView"
    w.press("START")                                 # 실제 버튼은 동작
    assert w.m.isStopped()


@pytest.mark.parametrize("input_first", ORDERS)
def test_reg_all_buttons_still_work(input_first):
    w = W(input_first=input_first)
    w.kickoff()
    assert w.m.phase == PH_H1
    w.settle()
    w.open_event(1, True, by_touch=False)
    w.enter_number(5, by_touch=False)
    assert w.m.events[-1]["k"] == "HR"
    w.press("BACK"); w.choose("경기 기록")
    w.press("DOWN"); w.press("UP"); w.press("BACK")
    assert w.top_kind() == "C_RefView"



# =============== 팀 이름 (워치 알파벳 키보드 / 폰 설정) ===============

@pytest.mark.parametrize("input_first", ORDERS)
def test_team_name_typed_on_watch_used_everywhere(input_first):
    w = W(input_first=input_first)
    w.type_name(True, "BRA")
    w.type_name(False, "PLY")
    assert (w.m.teamName(True), w.m.teamName(False)) == ("BRA", "PLY")
    assert w.dev.properties["homeName"] == "BRA"          # 폰 설정과 같은 값
    w.render()
    assert "BRA" in w.dc.texts and "PLY" in w.dc.texts      # 메인 화면
    w.kickoff(); w.settle()
    w.press("UP"); w.tap(*w.top()[0].slot(2, 416, 416)[:2])
    w.render()
    assert "BRA" in w.dc.texts                              # 팀 선택 원
    w.tap(*w.top()[0].slot(0, 416, 416)[:2]); w.enter_number(9)
    assert w.m.events[-1]["t"] == "골 BRA #9"
    w.advance(25 * MIN); w.end_period(); w.advance(MIN); w.start_half(); w.advance(25 * MIN); w.end_period()
    w.settle(); w.press("START"); w.press("START")
    w.launch()
    assert w.m.teamName(True) == "BRA"                      # 다시 켜도 유지
    w.press("UP"); w.choose("지난 경기 기록")
    assert w.menu_labels()[0] == "BRA 1 : 0 PLY"
    w.press("START"); w.render()
    assert "BRA" in w.dc.texts and "PLY" in w.dc.texts      # 타임라인 머리글


def test_letter_pad_limits_delete_back_and_default():
    w = W()
    w.press("UP"); w.choose("홈팀 이름")
    v = w.top()[0]
    keys = list(w.G["LP_KEYS"])
    tap = lambda k: w.tap(*v.keyRect(keys.index(k), 416, 416)[:2])
    for ch in "ABCD":
        tap(ch)
    assert v.text == "ABC"                                   # 4번째 글자 무시
    tap("DEL"); assert v.text == "AB"
    w.press("BACK"); assert v.text == "A"                    # BACK = 한 글자 지움
    w.press("START")                                         # START 버튼 = 확인
    assert w.m.teamName(True) == "A" and w.top_kind() == "Menu2"
    w.choose("홈팀 이름")
    assert w.top()[0].text == "A"                            # 지금 이름이 채워져 있음
    tap("DEL"); tap("OK")                                    # 비우고 확인 → 기본값
    assert w.m.teamName(True) == "홈" and not w.m.hasNames()
    w.choose("원정팀 이름"); w.press("BACK")                 # 빈 상태 BACK = 취소
    assert w.top_kind() == "Menu2" and w.m.teamName(False) == "원정"


def test_letter_pad_keys_inside_round_screen_no_overlap_reachable():
    w = W()
    w.press("UP"); w.choose("홈팀 이름")
    v = w.top()[0]
    rects = [v.keyRect(i, 416, 416) for i in range(28)]
    for x, y, hw, hh in rects:
        for cx, cy in [(x - hw, y - hh), (x + hw, y - hh), (x - hw, y + hh), (x + hw, y + hh)]:
            assert (cx - 208) ** 2 + (cy - 208) ** 2 <= 206 ** 2
    for i in range(28):
        for j in range(i + 1, 28):
            a, b = rects[i], rects[j]
            assert abs(a[0] - b[0]) >= a[2] + b[2] or abs(a[1] - b[1]) >= a[3] + b[3]
        assert v.keyAt(rects[i][0], rects[i][1], 416, 416) == i
    assert min(r[2] for r in rects) * 2 >= 416 * 0.12
    w.render()
    assert not w.dc.violations


def test_phone_settings_long_korean_names():
    w = W()
    w.phone_settings(homeName="부산아이파크 FC 유스팀이름", awayName="서울")
    assert w.m.teamName(True) == "부산아이파크 FC 유스"       # 12자 제한
    assert w.m.shortName(True, 5) == "부산아이파"
    assert "부산아이파" in w.dc.texts and "서울" in w.dc.texts
    w.kickoff(); w.settle(); w.goal(False, 0)
    assert w.m.events[-1]["t"] == "골 서울"
    w.phone_settings(homeName="", awayName="")                # 지우면 기본값
    assert (w.m.teamName(True), w.m.teamName(False)) == ("홈", "원정")


def test_phone_settings_bad_values_never_crash():
    for props in [{"homeName": 123}, {"homeName": None}, {}]:
        dev = Device()
        dev.properties = dict(props)
        w = W(dev=dev)
        assert w.m.teamName(True) == "홈"
        w.render()
        w.press("UP"); w.choose("홈팀 이름"); w.press("START")   # 설정 키가 없어도 저장 시도에서 안 죽음


def test_old_history_without_names_shows_defaults():
    w = W()
    w.dev.storage["histIdx"] = [5]
    w.dev.storage["hist5"] = {"v": 1, "d": 1700000000, "h": 2, "a": 1, "hc": 0xFF0000, "ac": 0x0055FF,
                              "ev": [{"k": "HG", "m": "3'", "t": "골 홈", "n": 7}]}
    w.launch()
    w.press("UP"); w.choose("지난 경기 기록")
    assert w.menu_labels()[0] == "홈 2 : 1 원정"
    w.press("START"); w.render()
    assert "#7" in w.dc.texts



# =============== 활동 종류 ===============

def test_activity_recorded_as_running():
    w = W()
    w.kickoff()
    sess = w.dev.sessions[0]
    assert sess.sport == w.G["Activity"].SPORT_RUNNING
    w.settle(); w.advance(25 * MIN); w.end_period(); w.advance(MIN); w.start_half()
    w.advance(25 * MIN); w.end_period(); w.settle(); w.press("START"); w.press("START")
    assert sess.result == "saved"


# =============== 선축 팀 ===============

def bold_side(w):
    """점수 숫자가 두 번(1픽셀 옆) 그려진 쪽 = 굵게 표시된 팀. 'H', 'A', '' (없음) 또는 'HA'"""
    out = ""
    for k, cx in (("H", 208 - 416 * 0.175), ("A", 208 + 416 * 0.175)):
        xs = [x for t, x in w.dc.drawn_x if abs(x - cx) <= 3 and t.isdigit()]
        if len(xs) >= 2:
            assert len(xs) == 4 and max(xs) - min(xs) == 3, xs      # 3픽셀 두껍게 (원래 + 3번 겹침)
            out += k
    return out


@pytest.mark.parametrize("input_first", ORDERS)
def test_kickoff_team_by_touch_and_sides_switch(input_first):
    w = W(input_first=input_first)
    assert w.m.kickoffHome is True
    w.render()
    assert bold_side(w) == "H"                                 # 기본: 홈이 굵게
    b = w.G["badgeSlot"](1, 416, 416)
    w.tap(b[0], b[1])                                          # 원정 원 터치
    assert w.m.kickoffHome is False
    assert bold_side(w) == "A"
    w.kickoff()
    assert w.m.events[0]["t"] == "킥오프 (원정)"
    w.render(); assert bold_side(w) == "A"                     # 전반: 원정
    w.tap(*w.G["badgeSlot"](0, 416, 416)[:2])                  # 경기 중 터치는 무시
    assert w.m.kickoffHome is False and not w.m.isStopped()
    w.settle(); w.advance(25 * MIN); w.end_period()
    w.render(); assert bold_side(w) == "H"                     # 하프타임: 후반 킥오프 팀(홈)
    w.advance(MIN); w.press("START"); w.settle()               # 휴식 종료 → 킥오프 대기
    w.render(); assert bold_side(w) == "H"                     # 대기 화면에도 후반 킥오프 팀
    w.press("START")
    assert w.m.events[-1]["t"] == "후반 시작 (홈)"
    w.render(); assert bold_side(w) == "H"
    w.advance(25 * MIN); w.end_period(); w.render()
    assert bold_side(w) == ""                                  # 경기 종료: 연장 선축은 아직 안 정함
    w.start_et(home=False)                                     # 연장 동전 던지기 → 원정
    assert w.m.events[-1]["t"] == "연장 전반 시작 (원정)"
    w.advance(10 * MIN); w.end_period(); w.settle(); w.start_half()
    assert w.m.events[-1]["t"] == "연장 후반 시작 (홈)"
    w.advance(10 * MIN); w.end_period(); w.press("BACK"); w.choose("승부차기"); w.choose("홈 먼저")
    w.render(); assert bold_side(w) == ""                      # 승부차기엔 선축 표시 없음


def test_kickoff_team_by_menu_and_names():
    w = W()
    w.type_name(False, "PLY")
    w.press("UP"); w.choose("선축 팀")
    assert w.m.kickoffHome is False and w.menu_labels()[w.menu_labels().index("선축 팀")] == "선축 팀"
    assert [it.sub for it in w.top()[0].items if it.label == "선축 팀"] == ["PLY"]
    w.choose("선축 팀")
    assert w.m.kickoffHome is True
    w.press("BACK")
    w.press("START")
    assert w.m.events[0]["t"] == "킥오프 (홈)"


def test_kickoff_team_restored_after_crash_and_old_state_compat():
    w = W()
    w.tap(*w.G["badgeSlot"](1, 416, 416)[:2])
    w.kickoff(); w.settle(); w.advance(MIN)
    w.crash(); w.launch()
    assert w.m.kickoffHome is False
    w.dev.storage["match"].pop("kh")                          # 예전 버전이 저장한 경기
    w.crash(); w.launch()
    assert w.m.phase == PH_H1 and w.m.kickoffHome is True


def test_kickoff_team_badge_touch_area_and_far_taps():
    w = W()
    for x, y in [(208, 60), (208, 300), (30, 208), (400, 400), (208, 208)]:
        w.tap(x, y)
    assert w.m.kickoffHome is True                            # 원 밖 터치는 무시
    for i in range(2):
        x, y, r = w.G["badgeSlot"](i, 416, 416)
        assert (x - 208) ** 2 + (y - 208) ** 2 <= (208 - r) ** 2


def test_set_kickoff_ignored_after_kickoff():
    w = W()
    w.kickoff()
    w.m.setKickoff(False)
    assert w.m.kickoffHome is True



def test_kickoff_bold_names_and_no_ball_icon():
    w = W()
    w.type_name(True, "BRA"); w.type_name(False, "PLY")
    w.tap(*w.G["badgeSlot"](1, 416, 416)[:2]); w.render()
    names = [t for t, x in w.dc.drawn_x if t in ("BRA", "PLY")]
    assert names.count("PLY") == 4 and names.count("BRA") == 1   # 선축(원정) 이름도 3픽셀 굵게
    white = w.G["Graphics"].COLOR_WHITE
    assert [c for c in w.dc.circles if c[3] == white and c[2] <= 416 * 0.035] == []   # 축구공 아이콘 없음



# =============== [회귀] 버튼 씹힘: 불필요한 화면 다시 그리기 ===============
# 예전 코드는 0.5초마다 무조건 화면을 다시 그렸음(메뉴·숫자패드가 떠 있어도).
# 워치는 그리는 동안 버튼을 놓칠 수 있으므로, 경기 화면이 보일 때만, 표시가 바뀌는 1초에 한 번만 그린다.

def timer_updates(w, ms):
    w.ui.updates = 0
    w.advance(ms, render_every=10 ** 9)
    return w.ui.updates


def test_no_redraw_while_menu_or_pad_open():
    w = W()
    w.kickoff(); w.settle()
    w.press("BACK")                                   # 경기 중 메뉴: 시간 표시만 1초에 한 번
    assert 9 <= timer_updates(w, 10 * SEC) <= 11
    w.choose("경기 기록"); w.press("BACK")             # 다른 화면으로 가면 메뉴 갱신 멈춤
    w.press("BACK"); w.press("BACK")
    assert w.top_kind() == "C_RefView"
    w.end_period(); w.press("BACK")                   # 하프타임 메뉴: 시간 항목 없음 → 다시 그리지 않음
    assert timer_updates(w, 10 * SEC) == 0
    w.press("BACK"); w.start_half(); w.settle()       # 메뉴 닫고 후반 시작
    w.press("UP")                                     # 아이콘 화면
    assert timer_updates(w, 10 * SEC) == 0
    w.tap(*w.top()[0].slot(2, 416, 416)[:2]); w.tap(*w.top()[0].slot(0, 416, 416)[:2])
    assert w.top_kind() == "C_NumPadView"
    assert timer_updates(w, 10 * SEC) == 0            # 숫자패드
    w.press("BACK")
    assert w.top_kind() == "C_RefView"
    assert 9 <= timer_updates(w, 10 * SEC) <= 11      # 경기 화면: 1초에 한 번


def test_main_screen_redraws_once_per_second_and_alerts_still_fire_in_menu():
    w = W(halfLen=10)
    w.kickoff(); w.settle()
    assert 9 <= timer_updates(w, 10 * SEC) <= 11
    w.press("BACK")                                   # 메뉴를 연 채로 정규시간 도달
    n0 = w.big_vibes()
    w.advance(10 * MIN)
    assert w.big_vibes() == n0 + 1                     # 알림은 그대로 울림
    w.press("BACK")
    w.render()
    assert "+" not in "".join(w.dc.texts) and w.dc.ops    # 돌아오면 시계가 계속 흐르는 한 줄 (25:xx)



# =============== 경기 시간 ±1분 보정 ===============

def clock_txt(w):
    return w.G["fmtMs"](w.m.periodOffsetMs() + w.m.periodElapsed())


def test_adjust_time_plus_minus_repeatedly_from_menu():
    w = W()
    w.kickoff(); w.settle(); w.advance(28 * SEC)           # 킥오프를 늦게 눌러 실제보다 30초 늦음
    assert clock_txt(w) == "00:30"
    w.press("BACK"); w.choose("경기 시간 +1분")
    assert w.top_kind() == "Menu2" and w.menu_labels()[w.top()[0]._cursor] == "경기 시간 +1분"   # 메뉴 그대로, 커서 유지
    w.press("START"); w.press("START")                       # 두 번 더
    assert clock_txt(w) == "03:30"
    sub = [it.sub for it in w.top()[0].items if it.label == "경기 시간 +1분"][0]
    assert sub == "지금 03:30"
    w.advance(5 * SEC, render_every=10 ** 9)                  # 메뉴를 연 채로 5초
    sub = [it.sub for it in w.top()[0].items if it.label == "경기 시간 +1분"][0]
    assert sub == "지금 03:35"                                # 메뉴 안에서도 시간이 흐름
    w.choose("경기 시간 -1분")
    assert clock_txt(w) == "02:35"
    assert [e for e in w.m.events if e["t"].startswith("시간")] == []        # 시간 보정은 기록에 안 남김
    w.press("BACK"); w.goal(True, 9)
    assert w.m.events[-1]["m"] == "3'"                       # 이후 기록은 보정된 시간 기준


def test_adjust_time_never_below_zero():
    w = W()
    w.kickoff(); w.settle()
    w.press("BACK"); w.choose("경기 시간 -1분")
    assert clock_txt(w) == "00:00" and w.m.periodElapsed() >= 0
    w.press("START")                                          # 이미 0 → 그대로
    assert clock_txt(w) == "00:00"


def test_adjust_time_alerts_and_second_half_offset():
    w = W(halfLen=10)
    w.kickoff(); w.settle(); w.advance(8 * MIN)
    n0 = w.big_vibes()
    w.press("BACK"); w.choose("경기 시간 +1분"); w.press("START"); w.press("BACK")   # 10:02 → 정규시간 지남
    w.advance(SEC)
    assert w.big_vibes() == n0 + 1 and w.m.alertReg
    w.press("BACK"); w.choose("경기 시간 -1분"); w.press("BACK")                      # 다시 정규시간 전
    assert not w.m.alertReg
    w.advance(61 * SEC)
    assert w.big_vibes() == n0 + 2                            # 다시 알림
    w.end_period(); w.advance(MIN); w.start_half()
    w.press("BACK"); w.choose("경기 시간 +1분"); w.press("BACK")
    assert clock_txt(w) == "11:00"                            # 후반은 10:00 부터, +1분


def test_adjust_time_survives_crash_and_only_in_play():
    w = W()
    w.kickoff(); w.settle()
    w.press("BACK"); w.choose("경기 시간 +1분"); w.press("BACK")
    w.crash(); w.launch()
    assert w.m.periodElapsed() >= 60 * SEC
    w.end_period()
    w.press("BACK")
    assert "경기 시간 +1분" not in w.menu_labels()          # 하프타임엔 없음
    w.m.adjustTime(60000)                                    # 직접 불러도 무시
    assert w.m.phase == PH_HT



# =============== 기록 지우기 확인 ===============

def test_undo_asks_confirmation_with_record_text():
    w = W()
    w.kickoff(); w.settle(); w.advance(2 * MIN)
    w.goal(True, 9)
    w.press("BACK"); w.choose("마지막 기록 취소")
    assert w.top_kind() == "Confirmation"
    msg = w.top()[0].msg
    assert "골 홈 #9" in msg and "지울까요" in msg and "3'" in msg, msg
    w.press("BACK")                                   # 아니요
    assert w.m.home == 1 and w.top_kind() == "C_RefView"
    w.press("BACK"); w.choose("마지막 기록 취소"); w.press("START")   # 예
    assert w.m.home == 0


def test_undo_confirmation_for_second_yellow_mentions_both():
    w = W()
    w.kickoff(); w.settle()
    w.card(False, False, 4); w.card(False, False, 4)
    w.press("BACK"); w.choose("마지막 기록 취소")
    assert "경고+경고누적 퇴장" in w.top()[0].msg
    w.press("START")
    assert w.m.countKind("AY") == 1 and w.m.countKind("AR") == 0


def test_undo_with_nothing_to_undo_just_closes():
    w = W()
    w.kickoff(); w.settle()
    w.press("BACK"); w.choose("마지막 기록 취소")
    assert w.top_kind() == "C_RefView"



# =============== [회귀] 타임라인 글자 잘림 ===============

def clipped_texts(dc, margin=4):
    """둥근 화면(반지름 208) 밖으로 나가는 글자 목록"""
    out = []
    for t, x0, x1, y in dc.boxes:
        dy = abs(y - 208) + 17          # 글자 높이(실측 XTINY 34)의 절반까지 (위·아래 모서리)
        half = (208 ** 2 - dy ** 2) ** 0.5 if abs(dy) < 208 else 0
        if x0 < 208 - half + margin or x1 > 208 + half - margin:
            out.append((t, round(x0), round(x1), round(y)))
    return out


def test_timeline_second_yellow_text_not_clipped_any_row():
    w = W(halfLen=45)
    w.type_name(True, "BRA"); w.type_name(False, "PLY")
    w.kickoff(); w.settle()
    for i in range(4):
        w.card(False, False, 14); w.card(False, False, 14) if i == 0 else w.card(True, False, 10 + i)
        w.card(True, False, 88); w.card(True, False, 88)
        w.advance(5 * MIN)
    w.advance(45 * MIN); w.end_period(); w.advance(MIN); w.start_half(); w.advance(46 * MIN); w.end_period()
    w.start_et(); w.advance(10 * MIN); w.end_period(); w.settle(); w.start_half()
    w.advance(11 * MIN); w.end_period()
    w.press("BACK"); w.choose("경기 기록")
    v = w.top()[0]
    n = len(v.rec["ev"])
    bad = []
    for off in range(0, max(1, n - 4)):
        v.offset = off
        w.render()
        bad += clipped_texts(w.dc)
    assert not bad, bad[:6]
    texts = set()
    for off in range(0, max(1, n - 4)):
        v.offset = off; w.render(); texts |= set(w.dc.texts)
    assert any("누적" in t for t in texts)              # 경고누적 표시는 남아 있음



def test_live_menu_clock_stops_after_menu_closed():
    w = W()
    w.kickoff(); w.settle()
    w.press("BACK")
    assert w.G["gLiveItems"] is not None
    w.press("BACK")                                    # 메뉴 닫기
    assert w.G["gLiveItems"] is None
    w.press("BACK"); w.choose("경기 시간 +1분")         # 다시 열린 메뉴도 갱신
    items = w.G["gLiveItems"]
    assert items is not None and items[0].sub.startswith("지금 01:")
    w.choose("경기 기록")
    assert w.G["gLiveItems"] is None
    w.press("BACK")
    w.press("BACK"); w.choose("전반 종료"); w.press("START")   # 하프 종료 후
    assert w.G["gLiveItems"] is None



def test_in_play_menu_order_log_above_end():
    w = W()
    w.kickoff(); w.settle()
    w.press("BACK")
    labels = w.menu_labels()
    assert labels[:3] == ["닫기", "경기 기록", "전반 종료"], labels
    w.press("START"); assert w.top_kind() == "C_RefView"          # 첫 항목은 여전히 닫기 (실수 방지)
    w.press("BACK"); w.press("DOWN"); w.press("START")             # 한 칸 내려서 바로 경기 기록
    assert w.top_kind() == "C_TimelineView"



# =============== 자책골 (OG) ===============

@pytest.mark.parametrize("input_first", ORDERS)
def test_own_goal_by_touch(input_first):
    w = W(input_first=input_first)
    w.type_name(True, "BRA"); w.type_name(False, "PLY")
    w.kickoff(); w.settle()
    w.press("UP")
    w.render()
    assert "자책골" in w.dc.texts and "골" in w.dc.texts      # 아랫줄 글자는 그대로
    assert "경고" not in w.dc.texts and "퇴장" not in w.dc.texts  # 윗줄 글자는 없음
    w.tap(*w.top()[0].slot(3, 416, 416)[:2])                 # 자책골
    assert w.top_kind() == "C_TeamPickView" and w.top()[0].kind == 3
    w.render(); assert "자책골 - 자책한 팀" in w.dc.texts
    w.tap(*w.top()[0].slot(1, 416, 416)[:2])                 # 자책한 팀 = 원정(PLY)
    assert w.top()[0].title == "PLY 자책 선수 번호"            # 고른 팀(PLY) 선수 번호
    w.tap(*w.pad_key_xy(4)); w.tap(*w.pad_key_xy(-2))
    assert (w.m.home, w.m.away) == (1, 0)
    e = w.m.events[-1]
    assert e["k"] == "HG" and e["og"] is True and e["n"] == 4 and e["t"] == "자책골 BRA #4"
    w.press("BACK"); w.choose("경기 기록"); w.render()
    assert "#4 OG" in w.dc.texts and "#4 자책골" not in w.dc.texts


def test_own_goal_buttons_timeline_undo_and_restore():
    w = W()
    w.kickoff(); w.settle()
    w.open_event(3, True, by_touch=False)                    # 자책골, 홈 선수가 자책 → 원정 점수
    w.enter_number(0, by_touch=False)
    assert (w.m.home, w.m.away) == (0, 1) and w.m.events[-1]["og"] is True and w.m.events[-1]["k"] == "AG"
    w.press("BACK"); w.choose("경기 기록"); w.render()
    assert "OG" in w.dc.texts and "자책골" not in w.dc.texts      # 번호 없을 때 'OG'
    w.press("BACK")
    w.crash(); w.launch()
    assert w.m.away == 1 and w.m.events[-1]["og"] is True    # 강제 종료 후에도 유지
    w.press("BACK"); w.choose("경기 기록"); w.render()
    assert "OG" in w.dc.texts
    assert not clipped_texts(w.dc)
    w.press("BACK")
    w.press("BACK"); w.choose("마지막 기록 취소")
    assert "자책골" in w.top()[0].msg
    w.press("START")
    assert w.m.away == 0


def test_icon_grid_four_items_cycle_with_buttons():
    w = W()
    w.kickoff(); w.settle()
    w.press("UP")
    v = w.top()[0]
    for expect in [0, 1, 2, 3, 0]:
        w.press("DOWN"); assert v.sel == expect
    for expect in [3, 2]:
        w.press("UP"); assert v.sel == expect
    w.press("BACK")
    w.press("UP"); w.press("UP"); assert w.top()[0].sel == 3  # 처음 UP 은 마지막(자책골)



def test_timeline_header_names_not_clipped():
    for hn, an in [("", ""), ("BRA", "PLY"), ("부산아이파크", "서울이랜드FC")]:
        w = W()
        w.phone_settings(homeName=hn, awayName=an)
        w.kickoff(); w.settle(); w.goal(True, 9)
        w.press("BACK"); w.choose("경기 기록"); w.render()
        assert not clipped_texts(w.dc), (hn, an, clipped_texts(w.dc))


# =============== 시간 종료 알림음 ===============

def test_tone_on_every_period_end_including_extra_time():
    w = W(halfLen=10, breakLen=2, etLen=5)
    tones = lambda: len(w.dev.tones)
    alerts = lambda: sum(1 for _, n in w.dev.vibes if n == 7)
    w.kickoff(); w.settle()
    w.goal(True, 9); w.card(False, True, 4)
    assert tones() == 0 and alerts() == 0                    # 골·퇴장 입력엔 소리 없음
    w.goal(False, 7)
    for label, length in [("전반", 10), ("후반", 10), ("연장 전반", 5), ("연장 후반", 5)]:
        tp = tones()
        w.advance(length * MIN - w.m.periodElapsed() - 2 * SEC)
        assert tones() == tp + 2, label                                    # 3분 전 삐 2번
        t0, a0 = tones(), alerts()
        w.advance(3 * SEC)
        assert alerts() == a0 + 1 and tones() >= t0 + 1, label             # 정규 시간 끝
        w.advance(5 * SEC); assert tones() == t0 + 4, label                # 삐 4번
        gaps = [b[0] - a[0] for a, b in zip(w.dev.tones[t0:], w.dev.tones[t0 + 1:])]
        assert all(800 <= g <= 1600 for g in gaps), gaps                   # 약 1초 간격
        w.end_period(); w.advance(5 * SEC)
        assert tones() == t0 + 4 and alerts() == a0 + 1, label             # 직접 누른 종료는 조용
        if label == "전반":
            w.advance(2 * MIN); assert tones() == t0 + 4                   # 휴식 끝은 조용
            w.press("START")
        elif label == "후반":
            w.start_et()
        elif label == "연장 전반":
            w.settle(); w.press("START")
    assert all(t == w.dev.tones[0][1] for _, t in w.dev.tones)
    w2 = W(); w2.kickoff(); w2.settle(); w2.card(True, True, 5)
    assert len(w2.dev.tones) == 0                            # 퇴장은 진동만


def test_alert_vibration_is_max_strength_and_long():
    w = W(halfLen=10)
    w.kickoff(); w.settle(); w.advance(10 * MIN)
    assert [n for _, n in w.dev.vibes][-1] == 7              # 7구간(최대 세기 800ms x3 + 1200ms)


def test_tone_exception_ignored():
    w = W(halfLen=10)
    w.dev.tone_raises = True
    w.kickoff(); w.settle(); w.advance(11 * MIN)
    assert w.running and w.m.alertReg and w.big_vibes() >= 1  # 소리 실패해도 진동은 울림
    assert w.m.beepsLeft == 0


def test_no_alert_when_delay_ends_after_added_time_already_passed():
    """정규 시간 끝난 뒤 추가시간 없이 뛰다가 지연 → 재개할 때 띠띠띠 울리면 안 됨"""
    w = W(halfLen=10)
    w.kickoff(); w.settle()
    w.advance(10 * MIN - w.m.periodElapsed() + 30 * SEC)     # 정규 시간 끝 + 30초 (알림 1번)
    t0, a0 = len(w.dev.tones), w.big_vibes()
    w.press("START"); w.advance(20 * SEC); w.press("START")  # 지연 20초 → 재개
    w.advance(5 * SEC)
    assert len(w.dev.tones) == t0 and w.big_vibes() == a0
    # 그 뒤로도 계속 조용 (이미 추가시간 끝을 지났음)
    w.advance(2 * MIN)
    assert len(w.dev.tones) == t0 and w.big_vibes() == a0


def test_alert_still_when_added_time_runs_out_after_resume():
    """추가시간이 남은 상태에서 재개하면, 추가시간 끝에서는 그대로 알림"""
    w = W(halfLen=10)
    w.kickoff(); w.settle()
    w.press("START"); w.advance(60 * SEC); w.press("START")  # 정규 시간 중 지연 1분
    w.advance(10 * MIN - w.m.periodElapsed() + 10 * SEC)     # 정규 끝 + 10초
    a0 = w.big_vibes()
    w.press("START"); w.advance(15 * SEC); w.press("START")  # 추가시간 중 지연 15초 (끝은 아직)
    assert w.big_vibes() == a0                               # 재개 순간엔 조용
    w.advance(10 * MIN + 75 * SEC - w.m.periodElapsed() + 2 * SEC)
    assert w.big_vibes() == a0 + 1                           # 늘어난 추가시간 끝에서 알림


def test_clock_keeps_running_past_regulation_without_layout_change():
    w = W(halfLen=10)
    w.kickoff(); w.settle()
    w.advance(10 * MIN - w.m.periodElapsed() - SEC); w.render()
    before = [(o[0], o[3].name if hasattr(o[3], "name") else o[3]) for o in w.dc.ops if o[0] == "text"]
    seen = []
    for _ in range(4):
        w.advance(SEC); w.render(); seen.append(clock(w))
    assert seen == ["10:00", "10:01", "10:02", "10:03"]
    after = [(o[0], o[3].name if hasattr(o[3], "name") else o[3]) for o in w.dc.ops if o[0] == "text"]
    assert before == after                                  # 같은 화면 구성 (글꼴·줄 수 그대로)
    assert not any(t.startswith("+") for t in w.dc.texts)


def test_manual_end_period_is_silent():
    w = W(halfLen=10)
    w.kickoff(); w.settle(); w.advance(3 * MIN)
    v0, t0 = len(w.dev.vibes), len(w.dev.tones)
    w.end_period()
    vib_after = [n for _, n in w.dev.vibes[v0:]]
    assert len(w.dev.tones) == t0 and 7 not in vib_after and 5 not in vib_after



# =============== 휴식 종료 → 킥오프 대기 → START 로 후반 ===============

def test_break_countdown_stops_at_zero_then_waits_for_start():
    w = W(halfLen=10, breakLen=5)
    w.kickoff(); w.settle(); w.advance(10 * MIN - w.m.periodElapsed()); w.end_period()
    w.advance(2 * MIN); w.render()
    assert "03:00" in w.dc.texts and "하프타임" in w.dc.texts            # 남은 휴식
    a0, t0 = w.big_vibes(), len(w.dev.tones)
    w.advance(3 * MIN + SEC); w.render()
    assert w.big_vibes() == a0 and len(w.dev.tones) == t0               # 휴식 끝은 알림 없음
    assert w.m.phase == PH_HT and w.m.breakOver                          # 자동으로 시작하지 않음
    assert "10:00" in w.dc.texts and "START 후반 시작" in w.dc.texts      # 후반 시작 시각을 보여주고 대기
    assert not any(t.startswith("+") for t in w.dc.texts)                # 초과 시간이 흐르지 않음
    w.advance(5 * MIN); w.render()
    assert "10:00" in w.dc.texts                                         # 기다려도 그대로
    w.press("START")
    assert w.m.phase == PH_H2 and w.m.events[-1]["t"].startswith("후반 시작")
    w.advance(30 * SEC); w.render(); assert clock(w) == "10:30"


def test_start_during_break_ends_break_without_kickoff():
    w = W(halfLen=10, breakLen=5)
    w.kickoff(); w.settle(); w.end_period(); w.advance(MIN)
    w.press("START"); w.render()
    assert w.m.phase == PH_HT and w.m.breakOver
    assert "10:00" in w.dc.texts and "후반 대기" in w.dc.texts
    assert len(w.dev.tones) == 0                                         # 직접 누른 휴식 종료는 조용
    w.settle(); w.press("START")
    assert w.m.phase == PH_H2


def test_break_menu_has_rest_end_then_second_half_start():
    w = W(halfLen=10, breakLen=5)
    w.kickoff(); w.settle(); w.end_period(); w.settle()
    w.press("BACK")
    labels = w.menu_labels()
    assert "휴식 종료" in labels and "후반 시작" not in labels
    w.choose("휴식 종료")
    assert w.m.phase == PH_HT and w.m.breakOver and w.top_kind() == "C_RefView"
    w.press("BACK")
    labels = w.menu_labels()
    assert "후반 시작" in labels and "휴식 종료" not in labels
    w.choose("후반 시작")
    assert w.m.phase == PH_H2


def test_extra_time_break_waits_for_start_and_shows_next_clock():
    w = W(halfLen=10, etLen=5)
    w.kickoff(); w.settle(); w.end_period(); w.settle(); w.start_half(); w.settle(); w.end_period()
    w.start_et(); w.settle(); w.end_period(); w.settle()
    w.render()
    assert w.m.breakOver and "25:00" in w.dc.texts and "START 연장 후반 시작" in w.dc.texts
    w.advance(2 * MIN); w.render(); assert "25:00" in w.dc.texts
    w.press("START"); assert w.m.phase == w.G["PH_ET2"]


def test_break_state_survives_restart():
    w = W(halfLen=10, breakLen=5)
    w.kickoff(); w.settle(); w.end_period(); w.settle(); w.press("START"); w.settle()
    w.crash(); w.launch()
    assert w.m.phase == PH_HT and w.m.breakOver
    w.press("START"); assert w.m.phase == PH_H2



def test_clock_turns_orange_after_regulation():
    w = W(halfLen=10)
    G = w.G["Graphics"]
    w.kickoff(); w.settle()
    color = lambda: [o[6] for o in w.dc.ops if o[0] == "text" and o[4] == clock(w)][0]
    w.advance(10 * MIN - w.m.periodElapsed() - SEC); w.render()
    assert color() == G.COLOR_WHITE                                  # 09:59 흰색
    w.advance(SEC); w.render(); assert color() == G.COLOR_ORANGE     # 10:00 부터 주황
    w.press("START"); w.advance(5 * SEC); w.render()
    assert color() == G.COLOR_ORANGE                                 # 지연 중에도 주황
    w.press("START"); w.end_period(); w.settle(); w.start_half(); w.settle(); w.render()
    assert color() == G.COLOR_WHITE                                  # 후반 시작하면 다시 흰색


def test_main_screen_texts_fit_round_screen_every_state():
    """메인 화면의 모든 글자가 원형 화면 안에 (실제 기기에서 '남은 휴식 START 휴식 종료' 가 잘렸던 문제)"""
    def bad_texts(w):
        w.render(); dc = w.dc; bad = []
        for o in dc.ops:
            if o[0] != "text":
                continue
            _, x, y, f, t, just, c = o
            fh, tw = dc.getFontHeight(f), dc.getTextWidthInPixels(t, f)
            r = dc.w / 2
            dy = abs(y - r) + fh / 2          # 글자 줄의 위/아래 끝까지 (맨 위 글자가 잘리던 문제)
            half = max(0, r * r - dy * dy) ** 0.5
            if tw / 2 > half - 4:
                bad.append((t, round(tw), round(2 * half)))
        return bad
    w = W(halfLen=25, breakLen=10); w.dev.hr = 168
    assert not bad_texts(w)                                            # 경기 전 (2x25분)
    w.type_name(True, "MS"); w.type_name(False, "CW")
    assert not bad_texts(w)                                            # 팀 이름 있을 때
    w.render()
    # 상태 글자는 팀 이름 줄 가운데: 가로로 겹치지 않음, 점수 원과도 안 겹침
    ops = {o[4]: o for o in w.dc.ops if o[0] == "text"}
    labt = "2x25분" if "2x25분" in ops else "25분"                  # 자리가 모자라면 짧게
    lab, ms, cw = ops[labt], ops["MS"], ops["CW"]
    lw = w.dc.getTextWidthInPixels(labt, lab[3])
    assert ms[1] + w.dc.getTextWidthInPixels("MS", ms[3]) / 2 < lab[1] - lw / 2, "상태 글자와 홈 이름이 겹침"
    assert lab[1] + lw / 2 < cw[1] - w.dc.getTextWidthInPixels("CW", cw[3]) / 2, "상태 글자와 원정 이름이 겹침"
    nh = w.dc.getFontHeight(ms[3])
    badge = [o for o in w.dc.ops if o[0] == "fc" and o[3] > 20][0]
    assert ms[2] + nh / 2 <= badge[2] - badge[3] + 4, "팀 이름과 점수 원이 겹침"
    w.kickoff(); w.settle(); assert not bad_texts(w)
    w.press("START"); w.advance(5 * SEC); assert not bad_texts(w)     # 지연
    w.press("START"); assert not bad_texts(w)                          # 추가
    w.advance(25 * MIN); assert not bad_texts(w)                       # 주황 시계
    w.end_period(); assert not bad_texts(w)                            # 휴식
    w.settle(); w.press("START"); w.settle(); assert w.m.breakOver and not bad_texts(w)   # 킥오프 대기



def test_pre_kickoff_screen_shows_current_time_and_updates():
    w = W()
    w.render()
    t1 = w.G["System"].getClockTime()
    now1 = "%02d:%02d" % (t1.hour, t1.min)
    assert any(now1 in t for t in w.dc.texts), w.dc.texts            # 경기 전 화면에 현재 시각
    assert w.m.phase == w.G["PH_PRE"]


def test_timeline_start_rows_have_no_minute():
    w = W(halfLen=25)
    w.kickoff(); w.settle(); w.advance(25 * MIN); w.end_period(); w.settle(); w.start_half(); w.settle()
    w.press("BACK"); w.choose("경기 기록"); w.render()
    texts = w.dc.texts
    assert "0'" not in texts and "26'" not in texts                  # 킥오프·후반 시작 줄엔 시간 없음
    assert any(t.startswith("25") and "'" in t for t in texts)       # 전반 종료 줄엔 시간 있음
    assert any(t.startswith("킥오프") for t in texts) and any(t.startswith("후반 시작") for t in texts)



def test_after_save_next_match_ready_with_same_settings():
    w = W(halfLen=25)
    w.type_name(True, "YS")
    assert w.top_kind() == "C_RefView"
    w.kickoff(); w.settle(); w.goal(True, 9); w.advance(25 * MIN); w.end_period(); w.settle()
    w.start_half(); w.settle(); w.advance(25 * MIN); w.end_period(); w.settle()
    w.press("START"); w.press("START")                           # 저장 확인
    assert w.running and w.top_kind() == "C_RefView"
    m = w.m
    assert m.phase == PH_PRE and (m.home, m.away) == (0, 0) and m.events == []
    assert m.teamName(True) == "YS" and m.halfLenMin == 25        # 설정·팀 이름은 그대로
    w.render(); assert "00:00" in w.dc.texts
    # 바로 다음 경기 진행 → 활동 기록도 새로 시작
    w.kickoff(); w.settle()
    assert m is not w.m or w.m.phase == w.G["PH_H1"]
    assert w.m.phase == w.G["PH_H1"] and len(w.dev.sessions) == 2 and w.dev.sessions[0].result == "saved"
    w.press("UP"); w.press("BACK")
    w.press("BACK"); w.choose("경기 삭제"); w.press("START")
    assert w.m.phase == PH_PRE and w.dev.sessions[1].result == "discarded"
    w.press("UP"); w.choose("지난 경기 기록")
    assert w.menu_labels()[0].startswith("YS 1 : 0")             # 첫 경기는 기록에 남음


# =============== 연장전 사용 여부 / 종료 3분 전 알림 / 경기 중 지난 경기 ===============

def _play_to_ft(w):
    w.kickoff(); w.settle(); w.end_period(); w.settle(); w.start_half(); w.settle(); w.end_period()


def test_draw_mode_direct_penalties_skips_extra_time():
    w = W(halfLen=10)
    w.press("UP"); w.choose("무승부 시"); w.choose("바로 승부차기")
    assert w.m.drawMode == 1 and w.dev.storage["drawMode"] == 1
    w.press("BACK")
    _play_to_ft(w)
    w.render(); assert any(t.startswith("START 저장") and ("승부차기" in t or "PK" in t) for t in w.dc.texts), w.dc.texts
    w.press("BACK")
    labels = w.menu_labels()
    assert "연장전 시작" not in labels and "승부차기" in labels
    w.choose("승부차기"); w.choose("홈 먼저")
    assert w.m.phase == w.G["PH_PSO"] and not w.m.etPlayed       # 연장 없이 바로 승부차기
    w.crash(); w.launch(); assert w.m.drawMode == 1               # 설정 유지


def test_draw_mode_end_only_has_no_et_or_pso():
    w = W(halfLen=10)
    w.press("UP"); w.choose("무승부 시"); w.choose("종료"); w.press("BACK")
    _play_to_ft(w)
    w.render(); assert "START 저장" in w.dc.texts
    w.press("BACK")
    labels = w.menu_labels()
    assert "연장전 시작" not in labels and "승부차기" not in labels
    w.press("BACK")
    w.m.startPso(True); w.m.kickOff()
    assert w.m.phase == w.G["PH_FT"]                               # 코드로 불러도 안 됨


def test_old_extra_time_off_setting_migrates_to_direct_penalties():
    w = W()
    w.dev.storage["etOn"] = False
    w.crash(); w.launch()
    assert w.m.drawMode == 1 and not w.m.etOn and w.m.psoOn


def test_draw_mode_default_extra_time_then_penalties():
    w = W(halfLen=10)
    assert w.m.drawMode == 0
    _play_to_ft(w)
    w.press("BACK"); labels = w.menu_labels()
    assert "연장전 시작" in labels and "승부차기" in labels


def test_extra_time_kickoff_team_chosen_again():
    for home in (True, False):
        w = W(halfLen=10, etLen=5)
        w.press("UP"); w.choose("선축 팀"); w.press("BACK") if w.top_kind() == "Menu2" else None
        _play_to_ft(w)
        w.press("BACK"); w.choose("연장전 시작")
        assert w.top()[0].title == "연장 선축 팀" and w.menu_labels() == ["홈", "원정"]
        w.choose("홈" if home else "원정")
        assert w.m.phase == w.G["PH_ET1"] and w.m.periodKickoffHome() == home
        assert w.m.events[-1]["t"] == "연장 전반 시작 (" + ("홈" if home else "원정") + ")"
        w.crash(); w.launch(); assert w.m.periodKickoffHome() == home      # 재시작해도 유지
        w.settle(); w.end_period(); w.settle()
        assert w.m.periodKickoffHome() == (not home)                       # 연장 후반은 반대 팀
        w.start_half(); assert w.m.events[-1]["t"] == "연장 후반 시작 (" + ("원정" if home else "홈") + ")"


def test_extra_time_team_menu_back_does_nothing():
    w = W(halfLen=10)
    _play_to_ft(w)
    w.press("BACK"); w.choose("연장전 시작"); w.press("BACK")
    assert w.m.phase == w.G["PH_FT"] and not w.m.etPlayed


# ---- 승부차기 승부 결정 ----

def _pso(w, first_home, kicks):
    """kicks: 순서대로 성공(1)/실패(0)"""
    _play_to_ft(w)
    w.press("BACK"); w.choose("승부차기"); w.choose("홈 먼저" if first_home else "원정 먼저")
    for k in kicks:
        w.press("UP" if k else "DOWN")


def test_pso_winner_decided_early_in_first_five():
    w = W(halfLen=10)
    t0 = 0
    _pso(w, True, [1, 0, 1, 0, 1])            # 홈 3, 원정 0, 원정 남은 2번 → 아직
    assert w.m.psoWinner() == 0
    t0 = len(w.dev.tones)
    w.press("DOWN")                           # 원정 실패: 홈 3, 원정 0, 원정 남은 2번 → 홈 승
    assert w.m.psoWinner() == 1 and len(w.dev.tones) > t0     # 강한 알림
    w.render(); assert "홈 승리" in w.dc.texts and "BACK: 승부차기 종료" in w.dc.texts
    w.advance(5 * SEC); n = len(w.dev.tones)
    w.press("UP"); w.advance(5 * SEC)
    assert len(w.dev.tones) == n                                  # 한 번만 알림


def test_pso_winner_needs_all_five_when_close():
    w = W(halfLen=10)
    _pso(w, True, [1, 1, 1, 1, 1, 1, 1, 1, 1])                  # 홈 5, 원정 4 (원정 한 번 남음)
    assert w.m.psoWinner() == 0
    w.press("DOWN"); assert w.m.psoWinner() == 1                 # 원정 5번째 실패 → 홈 승
    w2 = W(halfLen=10)
    _pso(w2, True, [1, 1] * 5)                                   # 5:5 → 서든데스
    assert w2.m.psoWinner() == 0
    w2.press("DOWN"); assert w2.m.psoWinner() == 0               # 홈 실패 (원정 아직)
    w2.press("UP"); assert w2.m.psoWinner() == 2                 # 원정 성공 → 원정 승
    w3 = W(halfLen=10)
    _pso(w3, False, [1, 1] * 5 + [1])                            # 서든데스 원정 먼저 성공 → 홈 아직
    assert w3.m.psoWinner() == 0
    w3.press("UP"); assert w3.m.psoWinner() == 0                 # 6:6
    w3.press("UP"); w3.press("DOWN"); assert w3.m.psoWinner() == 2


def test_pso_undo_after_decision_rearms_alert():
    w = W(halfLen=10)
    _pso(w, True, [1, 0, 1, 0, 1, 0])
    assert w.m.psoWinner() == 1
    w.press("BACK"); w.choose("마지막 킥 취소")
    assert w.m.psoWinner() == 0 and w.m.psoAlerted is False
    t0 = len(w.dev.tones)
    w.press("DOWN"); assert w.m.psoWinner() == 1 and len(w.dev.tones) > t0
    w.crash(); w.launch(); assert w.m.psoAlerted is True
    w.press("BACK"); w.choose("승부차기 종료"); w.press("START")
    assert w.m.psoDone and w.m.phase == w.G["PH_FT"]


def test_font_check_menu_removed():
    w = W()
    w.press("UP")
    assert all("화면 점검" not in label for label in w.menu_labels())
    assert "앱 종료" in w.menu_labels()
    w.press("BACK")
    assert w.top_kind() == "C_RefView"


def test_texts_fit_even_if_real_fonts_are_bigger():
    """실제 시계 글꼴이 예상보다 30% 커도 글자가 원 밖으로 안 나감 (실제 크기로 재서 짧은 문구를 고르므로)"""
    w = W(halfLen=25); w.dev.hr = 168
    w.dc.FONT_H = {k: int(v * 1.3) for k, v in w.dc.FONT_H.items()}
    def bad(w):
        w.render(); dc = w.dc; out = []
        for o in dc.ops:
            if o[0] != "text" or abs(o[1] - dc.w / 2) > 1:
                continue
            fh, tw = dc.getFontHeight(o[3]), dc.getTextWidthInPixels(o[4], o[3])
            r = dc.w / 2; dy = abs(o[2] - r) + fh / 2
            half = max(0, r * r - dy * dy) ** 0.5
            if tw / 2 > half:
                out.append((o[4], round(tw), round(2 * half)))
        return out
    assert not bad(w)
    w.type_name(True, "MSFC"); w.type_name(False, "CWFC"); assert not bad(w)
    w.kickoff(); w.settle(); assert not bad(w)
    w.press("START"); w.advance(5 * SEC); assert not bad(w)
    w.press("START"); w.end_period(); assert not bad(w)
    w.settle(); w.press("START"); w.settle(); assert not bad(w)


def test_short_vibration_three_minutes_before_end_each_period():
    w = W(halfLen=10, etLen=5)
    pre = lambda: sum(1 for _, n in w.dev.vibes if n == 6)
    w.kickoff(); w.settle()
    w.advance(7 * MIN - w.m.periodElapsed() - 2 * SEC); assert pre() == 0 and len(w.dev.tones) == 0
    w.advance(3 * SEC); assert pre() == 1                          # 07:00 → 강하게 3번
    w.advance(3 * SEC); assert len(w.dev.tones) == 2               # 삐 2번 (종료 때 4번과 구분)
    w.advance(2 * MIN); assert pre() == 1                          # 한 번만
    w.press("START"); w.advance(30 * SEC); w.press("START")        # 지연이 있어도 다시 안 울림
    w.advance(2 * MIN); assert pre() == 1
    w.end_period(); w.settle(); w.start_half(); w.settle()
    w.advance(7 * MIN - w.m.periodElapsed() + SEC); assert pre() == 2   # 후반 17:00 쯤
    w.advance(3 * MIN); w.end_period()
    w.start_et(); w.settle()
    w.advance(2 * MIN - w.m.periodElapsed() + SEC); assert pre() == 3   # 연장 5분 → 2분에
    w.crash(); w.launch(); w.advance(5 * SEC); assert pre() == 3     # 재시작해도 다시 안 울림


def test_pre_alert_skipped_for_short_half_and_rearmed_by_time_adjust():
    w = W(halfLen=3)
    pre = lambda: sum(1 for _, n in w.dev.vibes if n == 6)
    w.kickoff(); w.settle(); w.advance(3 * MIN - 2 * SEC); assert pre() == 0    # 3분 하프엔 없음
    w2 = W(halfLen=10)
    pre2 = lambda: sum(1 for _, n in w2.dev.vibes if n == 6)
    w2.kickoff(); w2.settle(); w2.advance(7 * MIN + SEC); assert pre2() == 1
    w2.press("BACK"); w2.choose("경기 시간 -1분"); w2.choose("경기 시간 -1분"); w2.press("BACK"); w2.press("BACK")
    w2.advance(2 * MIN); assert pre2() == 2                          # 시간을 되돌리면 다시 알림


def test_history_viewable_during_match():
    w = W(halfLen=10)
    w.kickoff(); w.settle(); w.goal(True, 9); w.advance(10 * MIN); w.end_period(); w.settle()
    w.start_half(); w.settle(); w.end_period(); w.settle()
    w.press("START"); w.press("START")                             # 저장 → 새 경기
    w.kickoff(); w.settle(); w.goal(False, 7)
    for phase_step in ("play", "break", "ft"):
        w.press("BACK"); w.choose("지난 경기 기록")
        labels = w.menu_labels()
        assert labels[0].startswith("홈 1 : 0"), labels
        w.choose(labels[0]); assert w.top_kind() == "C_TimelineView"
        w.press("BACK"); w.press("BACK")
        assert w.top_kind() == "C_RefView" and w.m.away == 1        # 경기는 그대로
        if phase_step == "play":
            w.end_period(); w.settle()
        elif phase_step == "break":
            w.start_half(); w.settle(); w.end_period(); w.settle()


def test_every_screen_text_inside_round_screen_with_real_fonts():
    """실측 글꼴(FR265)로 모든 화면의 글자가 둥근 화면 안에 들어감"""
    def bad(w):
        w.render(); dc = w.dc; out = []
        for o in dc.ops:
            if o[0] != "text":
                continue
            _, x, y, f, t, just, c = o
            fh, tw = dc.getFontHeight(f), dc.getTextWidthInPixels(t, f)
            x0 = x - tw / 2 if just & 1 else (x if just & 2 else x - tw)
            r = dc.w / 2; dy = abs(y - r) + fh / 2 * 0.85
            half = max(0, r * r - dy * dy) ** 0.5
            if x0 < r - half - 1 or x0 + tw > r + half + 1:
                out.append((w.top_kind(), t, round(x0), round(x0 + tw), round(y)))
        return out
    probs = []
    w = W(halfLen=25); w.type_name(True, "BRAZ"); w.type_name(False, "PLY")
    probs += bad(w)
    w.kickoff(); w.settle()
    for kind in range(4):
        w.press("UP"); probs += bad(w)                                             # 아이콘 화면
        w.tap(*w.top()[0].slot(kind, 416, 416)[:2]); probs += bad(w)               # 팀 고르기
        w.tap(*w.top()[0].slot(0, 416, 416)[:2]); probs += bad(w)                  # 번호 입력
        for _ in range(4):
            if w.top_kind() == "C_RefView":
                break
            w.press("BACK")
        assert w.top_kind() == "C_RefView", w.top_kind()
    w2 = W(halfLen=10); _play_to_ft(w2); probs += bad(w2)
    w2.press("BACK"); w2.choose("승부차기"); w2.choose("홈 먼저"); probs += bad(w2)
    for k in [1, 0, 1, 0, 1, 0]:
        w2.press("UP" if k else "DOWN")
    probs += bad(w2)
    for home in (True, False):
        w3 = W(); w3.press("UP"); w3.choose("홈팀 이름" if home else "원정팀 이름"); probs += bad(w3)
    w4 = W(); w4.press("UP"); w4.choose("홈 유니폼"); w4.choose(w4.menu_labels()[-1]); probs += bad(w4)
    assert not probs, probs


# =============== 기록 수정 (번호·팀·종류·삭제) ===============

def _edit(w, label_prefix):
    """메뉴 → 기록 수정 → label_prefix 로 시작하는 기록 고르기"""
    w.press("BACK"); w.choose("기록 수정")
    lab = [l for l in w.menu_labels() if l.startswith(label_prefix)]
    assert lab, w.menu_labels()
    w.choose(lab[0])


def _close_all(w):
    for _ in range(5):
        if w.top_kind() == "C_RefView":
            return
        w.press("BACK")


def test_edit_list_newest_first_and_excludes_auto_red():
    w = W(halfLen=25)
    w.kickoff(); w.settle()
    w.goal(True, 9); w.advance(MIN); w.card(False, False, 4); w.advance(MIN); w.card(False, False, 4)
    w.press("BACK"); w.choose("기록 수정")
    labels = w.menu_labels()
    assert labels == ["3' 경고 원정 #4", "2' 경고 원정 #4", "1' 골 홈 #9"], labels   # 경고누적 퇴장은 목록에 없음
    _close_all(w)


def test_edit_goal_number_team_and_delete():
    w = W(halfLen=25)
    w.kickoff(); w.settle(); w.goal(True, 9); w.advance(MIN); w.goal(False, 7)
    _edit(w, "1' 골 홈 #9")
    assert w.menu_labels() == ["번호 바꾸기", "팀 바꾸기", "자책골(으)로 바꾸기", "삭제"]
    w.choose("번호 바꾸기"); w.enter_number(11)
    assert [e["t"] for e in w.m.events if e["k"] == "HG"] == ["골 홈 #11"]
    _close_all(w)
    _edit(w, "1' 골 홈 #11"); w.choose("팀 바꾸기")
    assert (w.m.home, w.m.away) == (0, 2) and w.m.events[1]["t"] == "골 원정 #11"
    assert w.top_kind() == "Menu2"                                  # 고친 뒤 목록으로 돌아옴
    _close_all(w)
    _edit(w, "2' 골 원정 #7"); w.choose("삭제"); w.press("START")
    assert (w.m.home, w.m.away) == (0, 1) and len(w.m.events) == 2
    w.crash(); w.launch(); assert (w.m.home, w.m.away) == (0, 1)


def test_edit_goal_to_own_goal_and_back():
    w = W(halfLen=25)
    w.kickoff(); w.settle(); w.goal(True, 9)
    _edit(w, "1' 골 홈 #9"); w.choose("자책골(으)로 바꾸기")
    e = w.m.events[-1]
    assert e["og"] is True and e["t"] == "자책골 홈 #9" and w.m.home == 1   # 점수 얻는 팀은 그대로
    _close_all(w)
    _edit(w, "1' 자책골"); w.choose("골(으)로 바꾸기")
    assert "og" not in w.m.events[-1] and w.m.events[-1]["t"] == "골 홈 #9"


def test_edit_cards_recomputes_second_yellow_red():
    w = W(halfLen=25)
    w.kickoff(); w.settle()
    w.card(True, False, 4); w.advance(MIN); w.card(True, False, 5)
    assert w.m.countKind("HR") == 0
    _edit(w, "2' 경고 홈 #5"); w.choose("번호 바꾸기")
    w.press("DOWN") if False else None
    w.enter_number(4)                                                 # 같은 선수 경고 2장 → 자동 퇴장
    assert w.m.countKind("HR") == 1 and w.m.events[-1]["auto"] is True
    assert w.m.events[-1]["m"] == "2'"
    _close_all(w)
    _edit(w, "1' 경고 홈 #4"); w.choose("삭제"); w.press("START")    # 경고 하나 지우면 자동 퇴장도 사라짐
    assert w.m.countKind("HR") == 0 and w.m.countKind("HY") == 1
    _edit(w, "2' 경고 홈 #4"); w.choose("퇴장(으)로 바꾸기")
    assert w.m.countKind("HR") == 1 and w.m.countKind("HY") == 0 and w.m.events[-1].get("auto") is None
    _close_all(w)
    w.render(); assert any(b for b in w.dc.ops if b[0] == "fr")       # 카드 표시 갱신


def test_edit_updates_period_end_scores():
    w = W(halfLen=10)
    w.kickoff(); w.settle(); w.goal(True, 9); w.end_period(); w.settle()
    assert [e.get("s") for e in w.m.events if e["k"] == "P"][-1] == "1-0"
    _edit(w, "1' 골 홈 #9"); w.choose("팀 바꾸기")
    assert [e.get("s") for e in w.m.events if e["k"] == "P"][-1] == "0-1"
    _close_all(w)


def test_edit_number_cancel_and_back_keep_record():
    w = W(halfLen=25)
    w.kickoff(); w.settle(); w.goal(True, 9)
    _edit(w, "1' 골 홈 #9"); w.press("BACK")                          # 동작 메뉴에서 BACK → 목록
    assert w.top_kind() == "Menu2" and w.menu_labels() == ["1' 골 홈 #9"]
    w.choose("1' 골 홈 #9"); w.choose("삭제"); w.press("BACK")        # 삭제 확인에서 아니오
    assert len(w.m.events) == 2
    _close_all(w)
    w.press("BACK"); w.choose("기록 수정")
    assert w.menu_labels() == ["1' 골 홈 #9"]
    _close_all(w)
    w2 = W(); w2.kickoff(); w2.settle(); w2.press("BACK"); w2.choose("기록 수정")
    assert w2.menu_labels() == ["기록 없음"]; w2.choose("기록 없음")
    _close_all(w2)


def test_edit_available_in_break_and_after_match():
    w = W(halfLen=10)
    w.kickoff(); w.settle(); w.goal(True, 9); w.end_period(); w.settle()
    w.press("BACK"); assert "기록 수정" in w.menu_labels(); w.press("BACK")
    w.start_half(); w.settle(); w.end_period()
    w.press("BACK"); assert "기록 수정" in w.menu_labels(); w.choose("기록 수정")
    w.choose("1' 골 홈 #9"); w.choose("삭제"); w.press("START")
    assert w.m.home == 0


def test_second_yellow_shows_red_banner_with_beeps_for_three_seconds():
    w = W(halfLen=25)
    w.type_name(False, "PLY")
    w.kickoff(); w.settle()
    w.card(False, False, 4); w.advance(MIN)
    w.render(); assert "경고누적 퇴장" not in "".join(w.dc.texts)
    t0 = len(w.dev.tones)
    w.card(False, False, 4)                                            # 같은 선수 두 번째 경고
    assert w.top_kind() == "C_RefView"
    w.render()
    assert "#4" in w.dc.texts and "PLY 경고누적 퇴장" in w.dc.texts      # 화면 가운데 크게
    assert any(o[0] == "fr" and o[3] == 416 for o in w.dc.ops)          # 빨간 띠
    w.advance(2 * SEC); assert len(w.dev.tones) == t0 + 2               # 삐 2번
    w.render(); assert "PLY 경고누적 퇴장" in w.dc.texts                  # 2초 뒤에도 보임
    w.advance(2 * SEC); w.render()
    assert "PLY 경고누적 퇴장" not in w.dc.texts                          # 3초 지나면 사라짐
    assert not any(o[0] == "fr" and o[3] == 416 for o in w.dc.ops)


def test_no_banner_for_first_yellow_red_or_no_number():
    w = W(halfLen=25)
    w.kickoff(); w.settle()
    w.card(True, False, 4); w.render(); assert not w.m.bannerOn()
    w.card(True, True, 8); w.render(); assert not w.m.bannerOn()           # 바로 퇴장은 띠 없음
    w.card(True, False, 0); w.card(True, False, 0); assert not w.m.bannerOn()   # 번호 없으면 누적 판단 못 함
    assert len(w.dev.tones) == 0


# =============== 경기 중 유니폼 색 바꾸기 ===============

def test_swap_uniform_colors_during_match():
    w = W(halfLen=25)
    h0, a0 = w.m.homeColor, w.m.awayColor
    w.kickoff(); w.settle(); w.goal(True, 9)
    w.press("BACK"); w.choose("유니폼 색")
    assert w.menu_labels() == ["홈·원정 서로 바꾸기", "홈 유니폼", "원정 유니폼"]
    w.choose("홈·원정 서로 바꾸기")
    assert w.top_kind() == "C_RefView"
    assert (w.m.homeColor, w.m.awayColor) == (a0, h0)
    assert w.m.home == 1 and w.m.phase == w.G["PH_H1"]               # 점수·경기는 그대로
    w.render()
    badges = [o for o in w.dc.ops if o[0] == "fc" and o[3] > 20]
    assert badges[0][4] == a0 and badges[1][4] == h0                  # 화면 점수 원 색도 바뀜
    w.crash(); w.launch(); assert (w.m.homeColor, w.m.awayColor) == (a0, h0)


def test_pick_one_team_color_during_match_and_break():
    w = W(halfLen=10)
    w.kickoff(); w.settle()
    w.press("BACK"); w.choose("유니폼 색"); w.choose("원정 유니폼"); w.choose("노랑")
    assert w.m.colorName(False) == "노랑" and w.menu_labels()[0] == "닫기"   # 경기 메뉴로 돌아옴
    w.press("BACK"); assert w.top_kind() == "C_RefView"
    w.end_period(); w.settle()
    w.press("BACK"); w.choose("유니폼 색"); w.choose("홈 유니폼"); w.choose("검정")
    assert w.m.colorName(True) == "검정" and w.m.phase == w.G["PH_HT"]
    w.press("BACK")
    w.start_half(); w.settle(); w.end_period()
    w.press("BACK"); assert "유니폼 색" in w.menu_labels(); w.press("BACK")
    w.settle(); w.press("START"); w.press("START")                    # 저장
    assert w.m.phase == PH_PRE
    rec = w.dev.storage["hist" + str(w.dev.storage["histIdx"][-1])]
    assert rec["ac"] == w.G["TEAM_COLORS"][w.G["TEAM_COLOR_NAMES"].index("노랑")]   # 기록에도 바뀐 색


def test_swap_home_away_before_kickoff():
    w = W(halfLen=25)
    w.type_name(True, "MS"); w.type_name(False, "CW")
    h0, a0 = w.m.homeColor, w.m.awayColor
    w.render(); w.tap(*w.G["badgeSlot"](1, 416, 416)[:2])          # 원정(CW) 선축
    assert w.m.kickoffHome is False
    w.press("UP"); w.choose("홈·원정 서로 바꾸기")
    assert w.top_kind() == "C_RefView"
    m = w.m
    assert (m.teamName(True), m.teamName(False)) == ("CW", "MS")
    assert (m.homeColor, m.awayColor) == (a0, h0)
    assert m.kickoffHome is True                                     # 선축은 그대로 CW (이제 홈)
    w.crash(); w.launch()
    assert (w.m.teamName(True), w.m.homeColor) == ("CW", a0)
    w.kickoff(); assert w.m.events[0]["t"] == "킥오프 (CW)"
    w.settle(); w.press("UP"); w.press("BACK")
    w.press("BACK"); assert "홈·원정 서로 바꾸기" not in w.menu_labels()   # 경기 중엔 없음 (색만 바꾸기는 '유니폼 색')
