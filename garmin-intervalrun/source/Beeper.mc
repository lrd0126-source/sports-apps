import Toybox.Attention;
import Toybox.Lang;

// 소리 + 진동
// tones 배열: [주파수Hz, 길이ms, 주파수Hz, 길이ms, ...]
module Beeper {

    function play(tones, vibeMs) {
        if (Attention has :playTone) {
            var profile = [];
            for (var i = 0; i + 1 < tones.size(); i += 2) {
                profile.add(new Attention.ToneProfile(tones[i], tones[i + 1]));
            }
            Attention.playTone({:toneProfile => profile, :repeatCount => 0});
        }
        if (vibeMs > 0 && (Attention has :vibrate) && Settings.get("vibe")) {
            Attention.vibrate([new Attention.VibeProfile(100, vibeMs)]);
        }
    }

    // 2초 전, 1초 전 "삑"
    function count() {
        play([2600, 150], 150);
    }

    // 질주 시작 "삐-익" (올라가는 소리)
    function go() {
        play([2600, 150, 3300, 600], 600);
    }

    // 질주 끝 = 휴식 시작 (내려가는 소리)
    function restStart() {
        play([3300, 150, 1800, 600], 600);
    }

    // 중간 지점 "삑삑"
    function half() {
        play([2200, 120, 2900, 120], 120);
    }

    // 목표 거리 도착 (목표시간 전에 도착 → 대기) : 짧게 올라가는 3연음 + 진동 2번
    function arrive() {
        play([2400, 70, 3000, 70, 3600, 220], 0);
        if ((Attention has :vibrate) && Settings.get("vibe")) {
            Attention.vibrate([
                new Attention.VibeProfile(100, 120),
                new Attention.VibeProfile(0, 100),
                new Attention.VibeProfile(100, 120)
            ]);
        }
    }

    // 목표 페이스보다 뒤처짐 (링 빨강) : 떨리는 높은음 "삐리리리" + 짧은 진동 3번
    function warn() {
        play([3500, 80, 2500, 80, 3500, 80, 2500, 80, 3500, 80], 0);
        if ((Attention has :vibrate) && Settings.get("vibe")) {
            Attention.vibrate([
                new Attention.VibeProfile(100, 150),
                new Attention.VibeProfile(0, 100),
                new Attention.VibeProfile(100, 150),
                new Attention.VibeProfile(0, 100),
                new Attention.VibeProfile(100, 150)
            ]);
        }
    }

    // 목표 페이스로 복귀 (링 초록) : 부드러운 "띠링" + 약한 진동 1번
    function safe() {
        play([1900, 100, 2600, 160], 0);
        if ((Attention has :vibrate) && Settings.get("vibe")) {
            Attention.vibrate([new Attention.VibeProfile(50, 150)]);
        }
    }

    // 전체 완료
    function finish() {
        play([3300, 200, 2600, 200, 3300, 200, 2600, 200, 3300, 800], 1000);
    }

    // 버튼 확인음
    function click() {
        play([2000, 60], 0);
    }
}
