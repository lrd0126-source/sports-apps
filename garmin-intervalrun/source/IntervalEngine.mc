import Toybox.Activity;
import Toybox.ActivityRecording;
import Toybox.Lang;
import Toybox.Position;
import Toybox.System;
import Toybox.Time;
import Toybox.Time.Gregorian;
import Toybox.Timer;
import Toybox.WatchUi;

enum {
    ST_PREP = 0,   // 시작 전 준비 카운트
    ST_RUN  = 1,   // 질주
    ST_REST = 2,   // 불완전 휴식
    ST_DONE = 3    // 완료
}

// 인터벌 진행/알림 로직
// 모든 구간 전환마다: 2초 전 삑, 1초 전 삑, 전환 시 긴 소리
// 거리 구간은 현재 속도로 남은 시간을 예측해서 2초/1초 전 알림을 냄
class IntervalEngine {

    var state = ST_PREP;
    var rep = 1;
    var totalReps = 1;
    var paused = false;

    // 화면 표시용
    var remain = 0.0;          // 남은 거리(m) 또는 남은 시간(초)
    var remainIsDist = false;
    var progress = 0.0;        // 0.0 ~ 1.0

    var _runIsDist;
    var _runVal;
    var _restIsDist;
    var _restVal;
    var _prepSec;
    var _halfOn;

    var _session = null;
    var _sessionStarted = false;
    var _timer = null;
    var _tickCount = 0;

    var _activeMs = 0;         // 일시정지 제외한 경과시간
    var _lastTick = 0;
    var _phaseStartMs = 0;
    var _phaseStartDist = 0.0;
    var _workStartMs = 0;
    var _segStartDist = 0.0;   // 평균페이스용 (실제 구간 시작 지점)
    var _segStartMs = 0;

    // 심박
    var _hr = null;
    var _hrSum = 0;
    var _hrCnt = 0;
    var _segHrSum = 0;
    var _segHrCnt = 0;

    // 회차별 기록 [페이스(초/km), 평균심박, 거리m, 시간초]
    var _reps = [];
    var _irregular = false; // skips or extra pauses after preparation

    var _rawDist = 0.0;
    var _rawDistTime = 0;
    var _estDist = 0.0;        // GPS 갱신 사이를 속도로 보간한 거리
    var _speed = 0.0;

    // 목표 페이스 → 목표 시간 (거리 질주에서만)
    var _targetPace = 0;       // 초/km (0 = 끔)
    var targetRemain = 0.0;    // 목표 남은 시간(초), 음수 = 초과
    var _arrivePending = false; // 목표시간에 끝났는데 아직 거리 도착 전 → 도착하면 도착음
    var _runFinishDist = 0.0;   // 그 회차 결승선 (누적거리)
    var _arriveMs = 0;          // 도착 시점 (회차 기록용: 대기 시간은 페이스에서 제외)
    var _arriveDist = 0.0;
    var _lastEndBeep = false;   // 마지막 회차: 목표시간 종료음 냈는지 (기록은 도착까지 계속)
    var arrived = false;       // 이번 회차 거리 도착했는지
    var behind = false;        // 목표 페이스보다 뒤처짐 (2초 이상 유지돼야 바뀜 → 링 색·알람 기준)
    var _flipSinceMs = -1;     // 뒤처짐/회복 상태가 바뀌기 시작한 시점
    var targetProgress = 0.0;  // 목표 페이스대로라면 지금 와 있어야 할 위치 (0~1)

    var _beep2 = false;
    var _beep1 = false;
    var _half = false;

    function initialize() {
        totalReps   = Settings.get("reps");
        _runIsDist  = Settings.get("runMode") == 0;
        _runVal     = _runIsDist ? Settings.get("runDist") : Settings.get("runTime");
        _restIsDist = Settings.get("restMode") == 0;
        _restVal    = _restIsDist ? Settings.get("restDist") : Settings.get("restTime");
        _prepSec    = Settings.get("prep");
        _halfOn     = Settings.get("half");
        _targetPace = Settings.get("targetPace");
    }

    function begin() {
        IdlePower.stop();
        Position.enableLocationEvents(Position.LOCATION_CONTINUOUS, method(:onPosition));
        if (Toybox has :ActivityRecording) {
            _session = ActivityRecording.createSession({
                :name => "Interval",
                :sport => Activity.SPORT_RUNNING
            });
        }
        _lastTick = System.getTimer();
        _timer = new Timer.Timer();
        _timer.start(method(:tick), 100, true);
    }

    function onPosition(info as Position.Info) as Void {
    }

    // ---------- 매 100ms ----------
    function tick() as Void {
        var now = System.getTimer();
        if (IdlePower.isSleeping()) {
            // Only possible when paused/done. Keep clock baseline current
            // without refreshing sensors or the covered workout screen.
            _lastTick = now;
            return;
        }
        if (!paused && state != ST_DONE) {
            _activeMs += now - _lastTick;
        }
        _lastTick = now;

        readHeartRate();
        if (!paused && state != ST_DONE) {
            updateDistance(now);
            if (_sessionStarted && _hr != null && _hr > 0) {
                _hrSum += _hr;
                _hrCnt++;
                _segHrSum += _hr;
                _segHrCnt++;
            }
            evaluate();
        }

        _tickCount++;
        if (_tickCount % 2 == 0 && !IdlePower.isSleeping()) {
            WatchUi.requestUpdate();
        }
    }

    function readHeartRate() {
        var info = Activity.getActivityInfo();
        _hr = (info != null) ? info.currentHeartRate : null;
    }

    function updateDistance(now) {
        var info = Activity.getActivityInfo();
        if (info != null) {
            var d = info.elapsedDistance;
            if (d != null && d.toFloat() != _rawDist) {
                _rawDist = d.toFloat();
                _rawDistTime = now;
            }
            var s = info.currentSpeed;
            _speed = (s != null) ? s.toFloat() : 0.0;
        }
        var est = _rawDist;
        if (_sessionStarted && _speed > 0.5 && _rawDistTime > 0) {
            var dt = (now - _rawDistTime) / 1000.0;
            if (dt > 2.0) { dt = 2.0; }
            est += _speed * dt;
        }
        if (est > _estDist) {
            _estDist = est;
        }
    }

    function phaseIsDist() {
        if (state == ST_RUN)  { return _runIsDist; }
        if (state == ST_REST) { return _restIsDist; }
        return false;
    }

    function phaseTarget() {
        if (state == ST_RUN)  { return _runVal; }
        if (state == ST_REST) { return _restVal; }
        return _prepSec;
    }

    function evaluate() {
        var isDist = phaseIsDist();
        var target = phaseTarget();
        var remainSec;
        var r;

        if (isDist) {
            var done = _estDist - _phaseStartDist;
            r = target - done;
            progress = done / target;
            remainSec = (_speed > 0.5) ? r / _speed : 999.0;
        } else {
            var el = (_activeMs - _phaseStartMs) / 1000.0;
            r = target - el;
            progress = el / target;
            remainSec = r;
        }
        remainIsDist = isDist;
        remain = (r < 0) ? 0.0 : r;
        if (progress < 0) { progress = 0.0; }
        if (progress > 1) { progress = 1.0; }

        // 지난 회차를 목표시간에 끝냈는데 아직 거리 도착 전이었으면, 도착하는 순간 도착음
        if (_arrivePending && _estDist >= _runFinishDist) {
            _arrivePending = false;
            Beeper.arrive();
        }

        // 목표 페이스가 켜진 거리 질주 → 구간 자체가 "목표 시간" 기준
        //   (거리 × 목표페이스) 시간이 지나야 종료. 거리 도착은 별도 도착음.
        var useTarget = usesTarget();
        var halfReached = progress >= 0.5;
        var phaseOver = r <= 0;
        if (useTarget) {
            var tTotal = targetTime();
            var tEl = (_activeMs - _phaseStartMs) / 1000.0;
            targetRemain = tTotal - tEl;
            halfReached = tEl >= tTotal / 2.0;
            remainSec = targetRemain;

            // 목표 거리 도착 (종료 직전 0.3초 이내 도착은 종료음과 겹쳐서 생략)
            if (r <= 0 && !arrived) {
                arrived = true;
                _arriveMs = _activeMs;
                _arriveDist = _estDist;
                if (targetRemain > 0.3) {
                    Beeper.arrive();
                }
            }
            // 도착 후엔 큰 숫자를 남은 목표시간으로
            if (arrived) {
                remainIsDist = false;
                remain = (targetRemain > 0) ? targetRemain : 0.0;
            }
            // 진행 링 = 실제 달린 거리, 목표 위치는 별도 점으로 표시
            targetProgress = tEl / tTotal;
            if (targetProgress < 0) { targetProgress = 0.0; }
            if (targetProgress > 1) { targetProgress = 1.0; }
            if (arrived) {
                progress = 1.0;
                behind = false;
                _flipSinceMs = -1;
            } else {
                // 목표 페이스 기준 2초 이상 뒤처지면 '뒤처짐' (출발 가속 손실 감안)
                var targetSpeed = 1000.0 / _targetPace;
                var shouldBe = tEl * targetSpeed;
                var doneDist = _estDist - _phaseStartDist;
                var nowBehind = doneDist < shouldBe - targetSpeed * 2.0;

                // GPS 흔들림으로 빨강/초록이 깜빡이지 않게: 바뀐 상태가 2초 유지돼야 확정
                if (nowBehind != behind) {
                    if (_flipSinceMs < 0) {
                        _flipSinceMs = _activeMs;
                    } else if (_activeMs - _flipSinceMs >= 2000) {
                        behind = nowBehind;
                        _flipSinceMs = -1;
                        // 끝나기 4초 이내엔 카운트다운 소리와 겹치지 않게 알람 생략
                        if (targetRemain > 4.0) {
                            if (behind) {
                                Beeper.warn();      // 빨강 진입: 경고
                            } else {
                                Beeper.safe();      // 초록 복귀: 안전
                            }
                        }
                    }
                } else {
                    _flipSinceMs = -1;
                }
            }

            if (rep >= totalReps) {
                // 마지막 회차: 목표시간에 종료음은 울리되, 기록은 거리 도착할 때까지 계속
                if (targetRemain <= 0 && !arrived && !_lastEndBeep) {
                    _lastEndBeep = true;
                    Beeper.restStart();
                }
                phaseOver = targetRemain <= 0 && arrived;
            } else {
                phaseOver = targetRemain <= 0;
            }
        }

        if (phaseOver) {
            advance(false, false);
            return;
        }

        // 중간 알림 (끝 알림과 겹치지 않게 3초 이상 남았을 때만)
        if (_halfOn && state != ST_PREP && !_half && halfReached) {
            _half = true;
            if (remainSec > 3.0) {
                Beeper.half();
            }
        }

        // 2초 전 / 1초 전
        if (remainSec > 0) {
            if (!_beep2 && remainSec <= 2.0 && remainSec > 1.0) {
                _beep2 = true;
                Beeper.count();
            } else if (!_beep1 && remainSec <= 1.0) {
                _beep1 = true;
                _beep2 = true;
                Beeper.count();
            }
        }
    }

    // 거리 질주 + 목표 페이스 켜짐?
    function usesTarget() {
        return state == ST_RUN && _runIsDist && _targetPace > 0;
    }

    // 목표 시간(초) = 거리 × 목표 페이스
    function targetTime() {
        return _runVal * _targetPace / 1000.0;
    }

    // manual = 랩버튼으로 강제 넘김
    function advance(manual, mute) {
        if (manual && (state == ST_RUN || state == ST_REST)) { _irregular = true; }
        var wasDist = phaseIsDist();
        var target = phaseTarget();

        // 오차 누적 방지: 정상 종료면 목표값 기준으로 다음 구간 시작점 고정
        var nextDist = _estDist;
        var nextMs = _activeMs;
        if (usesTarget()) {
            _runFinishDist = _phaseStartDist + _runVal;
            if (!manual) {
                nextDist = _runFinishDist;
                nextMs = _phaseStartMs + (targetTime() * 1000).toNumber();
            }
            _arrivePending = !arrived && !manual && rep < totalReps;
        } else if (!manual) {
            if (wasDist) {
                nextDist = _phaseStartDist + target;
            } else {
                nextMs = _phaseStartMs + target * 1000;
            }
        }

        if (state == ST_PREP) {
            startSession();
            _workStartMs = nextMs;
            nextDist = _estDist;
            state = ST_RUN;
            Beeper.go();

        } else if (state == ST_RUN) {
            recordRep();
            addLap();
            if (rep >= totalReps) {
                finish();
                return;
            }
            if (_restVal > 0) {
                state = ST_REST;
                if (!mute) { Beeper.restStart(); }
            } else {
                rep++;
                Beeper.go();
            }

        } else if (state == ST_REST) {
            addLap();
            _arrivePending = false;   // 휴식 끝날 때까지 도착 못 했으면 도착음은 버림 (다음 질주 중 엉뚱하게 울리지 않게)
            rep++;
            state = ST_RUN;
            Beeper.go();
        }

        _phaseStartDist = nextDist;
        _phaseStartMs = nextMs;
        _segStartDist = _estDist;
        _segStartMs = _activeMs;
        _segHrSum = 0;
        _segHrCnt = 0;
        arrived = false;
        behind = false;
        _flipSinceMs = -1;
        targetProgress = 0.0;
        _lastEndBeep = false;
        targetRemain = usesTarget() ? targetTime() : 0.0;   // 첫 화면에 '초과 +0:00' 깜빡임 방지
        _beep1 = false;
        _beep2 = false;
        _half = false;
        progress = 0.0;
        WatchUi.requestUpdate();
    }

    function targetPace() {
        return _targetPace;
    }

    function skipPhase() {
        if (state != ST_DONE && !paused) {
            advance(true, false);
        }
    }

    // 질주 1회 끝날 때 기록
    function recordRep() {
        var el = (_activeMs - _segStartMs) / 1000.0;
        var d = _estDist - _segStartDist;
        if (arrived && usesTarget()) {
            // 빨리 도착해서 기다린 시간은 빼고, 도착까지의 실제 기록
            el = (_arriveMs - _segStartMs) / 1000.0;
            d = _arriveDist - _segStartDist;
        }
        var pace = (d > 1.0 && el > 0) ? (el * 1000.0 / d).toNumber() : 0;
        var hr = (_segHrCnt > 0) ? _segHrSum / _segHrCnt : 0;
        _reps.add([pace, hr, d.toNumber(), el.toNumber()]);
    }

    function avgHr() {
        return (_hrCnt > 0) ? _hrSum / _hrCnt : 0;
    }

    function heartRate() {
        return _hr;
    }

    function planText() {
        var run = _runIsDist ? Fmt.dist(_runVal) : Fmt.time(_runVal);
        var rest;
        if (_restVal == 0) {
            rest = "휴식없음";
        } else {
            rest = _restIsDist ? Fmt.dist(_restVal) : Fmt.time(_restVal);
        }
        var txt = totalReps.toString() + "x " + run + " / " + rest;
        if (_targetPace > 0) {
            txt += " @" + Fmt.time(_targetPace);
        }
        return txt;
    }

    // 저장 + 최근기록에 추가. 기록 Dictionary 반환 (기록할 게 없으면 null)
    function finishAndSave() {
        if (!_sessionStarted) {
            discard();
            return null;
        }
        // 질주 도중 종료면 그 회차도 기록 (5초 이상 뛴 경우)
        if (state == ST_RUN && (_activeMs - _segStartMs) > 5000) {
            recordRep();
        }
        var g = Gregorian.info(Time.now(), Time.FORMAT_SHORT);
        var rec = {
            "t" => g.month.toString() + "/" + g.day.toString() + " " + g.hour.format("%02d") + ":" + g.min.format("%02d"),
            "plan" => planText(),
            "dist" => _estDist.toNumber(),
            "sec" => workSeconds(),
            "hr" => avgHr(),
            "reps" => _reps
        };
        // Build the compact metrics only for a fully completed natural
        // session. Discard and manual/partial saves never enter this store.
        var perf = null;
        if (state == ST_DONE && !_irregular) {
            perf = Performance.build(rec,_runIsDist,_runVal,_restIsDist,_restVal,totalReps);
        }
        if (perf == null) {
            rec["perfNote"] = state != ST_DONE ? "미완료 운동" : (_irregular ? "건너뛰기·일시정지" : "거리·시간 불일치");
        }
        save();
        if (perf != null) { rec["perf"] = Performance.add(perf); }
        History.add(rec);
        return rec;
    }

    function startSession() {
        if (_session != null && !_sessionStarted) {
            _session.start();
            _sessionStarted = true;
        }
    }

    function addLap() {
        if (_session != null && _sessionStarted) {
            _session.addLap();
        }
    }

    function finish() {
        state = ST_DONE;
        IdlePower.arm();
        progress = 1.0;
        remain = 0.0;
        if (_session != null && _session.isRecording()) {
            _session.stop();
        }
        Beeper.finish();
        WatchUi.requestUpdate();
    }

    function togglePause() {
        if (state == ST_DONE) {
            return;
        }
        paused = !paused;
        if (paused && (state == ST_RUN || state == ST_REST)) { _irregular = true; }
        if (paused) { IdlePower.arm(); } else { IdlePower.stop(); }
        if (_session != null && _sessionStarted) {
            if (paused) {
                _session.stop();
            } else {
                _session.start();
            }
        }
        if (!paused) {
            _rawDistTime = System.getTimer();
        }
        Beeper.click();
        WatchUi.requestUpdate();
    }

    function stopAll() {
        if (_timer != null) {
            _timer.stop();
            _timer = null;
        }
        Position.enableLocationEvents(Position.LOCATION_DISABLE, method(:onPosition));
    }

    function save() {
        stopAll();
        if (_session != null) {
            if (_session.isRecording()) {
                _session.stop();
            }
            if (_sessionStarted) {
                _session.save();
            } else {
                _session.discard();
            }
            _session = null;
        }
    }

    function discard() {
        stopAll();
        if (_session != null) {
            if (_session.isRecording()) {
                _session.stop();
            }
            _session.discard();
            _session = null;
        }
    }

    // ---------- 화면용 ----------
    function speed() {
        return _speed;
    }

    // 이번 구간 평균 속도 (m/s)
    function phaseAvgSpeed() {
        if (arrived && usesTarget()) {
            // 도착 후 대기 중엔 도착까지의 평균 고정
            var ael = (_arriveMs - _segStartMs) / 1000.0;
            return (ael > 0) ? (_arriveDist - _segStartDist) / ael : 0.0;
        }
        var el = (_activeMs - _segStartMs) / 1000.0;
        if (el < 3.0) {
            return 0.0;
        }
        return (_estDist - _segStartDist) / el;
    }

    // 전체 평균 속도 (m/s)
    function totalAvgSpeed() {
        var sec = workSeconds();
        if (sec < 3) {
            return 0.0;
        }
        return _estDist / sec;
    }

    function totalDist() {
        return _estDist;
    }

    function workSeconds() {
        if (state == ST_PREP) {
            return 0;
        }
        return (_activeMs - _workStartMs) / 1000;
    }
}
