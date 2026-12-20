import Toybox.Application;
import Toybox.Lang;

// 설정값 저장/불러오기 (시계 내부 저장소)
module Settings {

    function get(key) {
        var v = Application.Storage.getValue(key);
        if (v != null) {
            return v;
        }
        return defaultFor(key);
    }

    function set(key, value) {
        Application.Storage.setValue(key, value);
    }

    function defaultFor(key) {
        if (key.equals("reps"))     { return 8; }     // 반복 횟수
        if (key.equals("runMode"))  { return 0; }     // 0 = 거리, 1 = 시간
        if (key.equals("runDist"))  { return 400; }   // m
        if (key.equals("runTime"))  { return 60; }    // 초
        if (key.equals("restMode")) { return 0; }
        if (key.equals("restDist")) { return 200; }   // m (0 = 휴식 없음)
        if (key.equals("restTime")) { return 60; }    // 초
        if (key.equals("prep"))     { return 5; }     // 시작 전 준비 카운트(초)
        if (key.equals("targetPace")) { return 0; }   // 목표 페이스 초/km (0 = 끔)
        if (key.equals("half"))     { return true; }  // 중간 알림음
        if (key.equals("vibe"))     { return true; }  // 진동
        return null;
    }
}

module Fmt {

    function dist(m) {
        if (m >= 1000) {
            return (m / 1000.0).format("%.2f") + "km";
        }
        return m.toNumber().toString() + "m";
    }

    function time(sec) {
        var s = sec.toNumber();
        if (s < 0) { s = 0; }
        return (s / 60).toString() + ":" + (s % 60).format("%02d");
    }

    // m/s -> 분:초 /km
    function pace(speed) {
        if (speed == null || speed < 0.5) {
            return "--:--";
        }
        return time((1000.0 / speed).toNumber());
    }
}
