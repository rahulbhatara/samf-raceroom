/**
 * ============================================================================
 * SAMC RaceRoom - Driver HUD: Main Boot Orchestrator
 * ============================================================================
 */

(function (window) {
  "use strict";

  window.HUD = window.HUD || {};

  function init() {
    window.HUD.cacheDom();

    var params = new URLSearchParams(window.location.search);
    var qId = parseInt(params.get("driver_id") || params.get("id") || "0", 10) || 0;
    if (qId > 0) {
      window.HUD.state.driverId = qId;
    }

    var qUnit = params.get("unit") || params.get("speed_unit");
    window.HUD.state.speedUnit = "mph";

    window.HUD.setupBridge();

    if (window.HUD.gauges) {
      window.HUD.gauges.updateSpeedometerDOM();
      window.HUD.gauges.updateTelemetryDOM();
      window.HUD.gauges.initLiveLapTimer();
    }

    if (window.HUD.ws) {
      window.HUD.ws.connect();
      window.HUD.ws.initSender();
    }
  }

  window.HUD.init = init;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})(window);
