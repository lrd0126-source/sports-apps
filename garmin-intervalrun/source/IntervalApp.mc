import Toybox.Application;
import Toybox.Lang;
import Toybox.WatchUi;

class IntervalApp extends Application.AppBase {

    function initialize() {
        AppBase.initialize();
    }

    function onStart(state) {
    }

    function onStop(state) {
        IdlePower.stop();
    }

    function getInitialView() {
        var menu = new SetupMenu();
        return [menu, new SetupDelegate(menu)];
    }
}
