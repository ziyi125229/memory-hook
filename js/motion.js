/**
 * Memory Hook — Device Motion abstraction
 *
 * Web / Capacitor shared entry for physical shake detection.
 * Desktop without sensors must no-op gracefully.
 *
 * Public API (also via MemoryHookMotion.createMotionController()):
 *   startMotionTracking(options?)
 *   stopMotionTracking()
 *   onShake(callback) → unsubscribe
 *   requestPermission()
 *   isSupported()
 *   needsPermission()
 *   isTracking()
 */
(function (root) {
  "use strict";

  // Linear acceleration (gravity-free) threshold in m/s².
  var SHAKE_ACCEL_THRESHOLD = 2.4;
  // Delta on accelerationIncludingGravity — iOS WKWebView often only exposes this.
  var SHAKE_DELTA_THRESHOLD = 11;
  // Rotation-rate fallback (deg/s sum).
  var SHAKE_ROTATION_THRESHOLD = 16;
  var SHAKE_COOLDOWN_MS = 1000;

  var listeners = [];
  var started = false;
  var lastShakeAt = 0;
  var boundMotion = null;
  var lastGrav = null;

  function isSupported() {
    return typeof DeviceMotionEvent !== "undefined";
  }

  function isTracking() {
    return started;
  }

  function needsPermission() {
    return (
      isSupported() &&
      typeof DeviceMotionEvent.requestPermission === "function"
    );
  }

  function requestPermission() {
    if (!needsPermission()) {
      return Promise.resolve("granted");
    }
    return DeviceMotionEvent.requestPermission()
      .then(function (res) {
        return res || "denied";
      })
      .catch(function () {
        return "denied";
      });
  }

  function onShake(callback) {
    if (typeof callback !== "function") {
      return function () {};
    }
    listeners.push(callback);
    return function unsubscribe() {
      var i = listeners.indexOf(callback);
      if (i >= 0) listeners.splice(i, 1);
    };
  }

  function emitShake(payload) {
    for (var i = 0; i < listeners.length; i++) {
      try {
        listeners[i](payload);
      } catch (_err) {
        /* never break the host app */
      }
    }
  }

  function handleDeviceMotion(e) {
    if (!e) return;
    var now = Date.now();
    if (now - lastShakeAt <= SHAKE_COOLDOWN_MS) return;

    var a = e.acceleration;
    if (a && (a.x != null || a.y != null || a.z != null)) {
      var ax = a.x || 0;
      var ay = a.y || 0;
      var az = a.z || 0;
      var mag = Math.sqrt(ax * ax + ay * ay + az * az);
      if (mag > SHAKE_ACCEL_THRESHOLD) {
        lastShakeAt = now;
        emitShake({
          ax: ax,
          ay: ay,
          az: az,
          magnitude: mag,
          at: now,
          source: "device-motion",
        });
        return;
      }
    }

    var g = e.accelerationIncludingGravity;
    if (g && g.x != null) {
      var gx = g.x || 0;
      var gy = g.y || 0;
      var gz = g.z || 0;
      if (lastGrav) {
        var dx = gx - lastGrav.x;
        var dy = gy - lastGrav.y;
        var dz = gz - lastGrav.z;
        var delta = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (delta > SHAKE_DELTA_THRESHOLD) {
          lastShakeAt = now;
          emitShake({
            ax: dx,
            ay: dy,
            az: dz,
            magnitude: delta,
            at: now,
            source: "device-motion-delta",
          });
          lastGrav = { x: gx, y: gy, z: gz };
          return;
        }
      }
      lastGrav = { x: gx, y: gy, z: gz };
    }

    var rr = e.rotationRate;
    if (rr) {
      var rot =
        Math.abs(rr.alpha || 0) +
        Math.abs(rr.beta || 0) +
        Math.abs(rr.gamma || 0);
      if (rot > SHAKE_ROTATION_THRESHOLD) {
        lastShakeAt = now;
        emitShake({
          ax: rr.alpha || 0,
          ay: rr.beta || 0,
          az: rr.gamma || 0,
          magnitude: rot,
          at: now,
          source: "rotation-rate",
        });
      }
    }
  }

  /**
   * @param {{ requestPermission?: boolean }} [options]
   * @returns {Promise<{ ok: boolean, reason?: string }>}
   */
  function startMotionTracking(options) {
    var opts = options || {};
    if (started) {
      return Promise.resolve({ ok: true, reason: "already-started" });
    }
    if (typeof window === "undefined" || typeof window.addEventListener !== "function") {
      return Promise.resolve({ ok: false, reason: "no-window" });
    }
    if (!isSupported()) {
      return Promise.resolve({ ok: false, reason: "unsupported" });
    }

    var gate =
      opts.requestPermission === false
        ? Promise.resolve("granted")
        : requestPermission();

    return gate.then(function (permission) {
      if (permission !== "granted") {
        return { ok: false, reason: "permission-denied" };
      }
      boundMotion = handleDeviceMotion;
      lastGrav = null;
      window.addEventListener("devicemotion", boundMotion, { passive: true });
      started = true;
      return { ok: true };
    });
  }

  function stopMotionTracking() {
    if (boundMotion && typeof window !== "undefined" && window.removeEventListener) {
      window.removeEventListener("devicemotion", boundMotion);
    }
    boundMotion = null;
    lastGrav = null;
    started = false;
  }

  function createMotionController() {
    return {
      startMotionTracking: startMotionTracking,
      stopMotionTracking: stopMotionTracking,
      onShake: onShake,
      requestPermission: requestPermission,
      isSupported: isSupported,
      needsPermission: needsPermission,
      isTracking: isTracking,
    };
  }

  root.MemoryHookMotion = {
    startMotionTracking: startMotionTracking,
    stopMotionTracking: stopMotionTracking,
    onShake: onShake,
    requestPermission: requestPermission,
    isSupported: isSupported,
    needsPermission: needsPermission,
    isTracking: isTracking,
    createMotionController: createMotionController,
  };
})(typeof window !== "undefined" ? window : globalThis);
