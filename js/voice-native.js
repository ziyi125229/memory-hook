/**
 * Memory Hook — Voice input (Capacitor native + Web Speech fallback)
 *
 * Contract (regression V1): final transcript → enterVoiceDraft only; never auto-submit.
 */
(function (root) {
  "use strict";

  function isCapacitorNative() {
    return (
      typeof root.Capacitor !== "undefined" &&
      typeof root.Capacitor.isNativePlatform === "function" &&
      root.Capacitor.isNativePlatform()
    );
  }

  function getNativePlugin() {
    if (!isCapacitorNative() || !root.Capacitor.registerPlugin) return null;
    if (!root.__MHSpeechRecognition) {
      root.__MHSpeechRecognition = root.Capacitor.registerPlugin("SpeechRecognition");
    }
    return root.__MHSpeechRecognition;
  }

  function createWebSpeechController(handlers) {
    var SpeechRecognition = root.SpeechRecognition || root.webkitSpeechRecognition;
    if (!SpeechRecognition) return null;

    var recognition = new SpeechRecognition();
    var listening = false;

    recognition.lang = "zh-CN";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = function () {
      listening = true;
      if (handlers.onStart) handlers.onStart();
    };

  // recognition.onresult — interim updates input; final → onFinal (enterVoiceDraft), never requestSubmit
    recognition.onresult = function (event) {
      var transcript = "";
      var allFinal = true;
      for (var i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
        if (!event.results[i].isFinal) allFinal = false;
      }
      var text = transcript.trim();
      if (handlers.onPartial) handlers.onPartial(text);
      if (allFinal && text && handlers.onFinal) handlers.onFinal(text);
    };

    recognition.onerror = function (event) {
      if (handlers.onError) handlers.onError(event.error || "error");
    };

    recognition.onend = function () {
      listening = false;
      if (handlers.onEnd) handlers.onEnd();
    };

    return {
      isAvailable: function () { return true; },
      start: function () {
        try { recognition.start(); }
        catch (_err) {
          if (handlers.onError) handlers.onError("audio-capture");
        }
      },
      stop: function () {
        try { recognition.stop(); } catch (_e) {}
      },
      isListening: function () { return listening; },
    };
  }

  function createNativeSpeechController(handlers) {
    var plugin = getNativePlugin();
    if (!plugin) return null;

    var listening = false;
    var partialHandle = null;
    var stateHandle = null;
    var lastPartial = "";
    var deliveredFinal = false;

    function deliverFinal() {
      if (deliveredFinal) return;
      deliveredFinal = true;
      var text = lastPartial.trim();
      if (text && handlers.onFinal) handlers.onFinal(text);
      lastPartial = "";
    }

    function cleanupListeners() {
      if (partialHandle && partialHandle.remove) {
        partialHandle.remove().catch(function () {});
        partialHandle = null;
      }
      if (stateHandle && stateHandle.remove) {
        stateHandle.remove().catch(function () {});
        stateHandle = null;
      }
    }

    async function stop() {
      if (!listening) return;
      try { await plugin.stop(); } catch (_e) {}
      setTimeout(function () {
        if (!deliveredFinal) {
          listening = false;
          deliverFinal();
          cleanupListeners();
          if (handlers.onEnd) handlers.onEnd();
        }
      }, 400);
    }

    return {
      isAvailable: function () { return true; },
      start: async function () {
        if (listening) {
          await stop();
          return;
        }
        try {
          var avail = await plugin.available();
          if (!avail || !avail.available) {
            if (handlers.onError) handlers.onError("service-not-allowed");
            return;
          }
          var perm = await plugin.requestPermissions();
          if (!perm || perm.speechRecognition !== "granted") {
            if (handlers.onError) handlers.onError("not-allowed");
            return;
          }
          lastPartial = "";
          deliveredFinal = false;
          cleanupListeners();
          partialHandle = await plugin.addListener("partialResults", function (data) {
            var text = (data && data.matches && data.matches[0]) || "";
            if (!text) return;
            lastPartial = text;
            if (handlers.onPartial) handlers.onPartial(text);
          });
          stateHandle = await plugin.addListener("listeningState", function (data) {
            if (data && data.status === "started") {
              listening = true;
              if (handlers.onStart) handlers.onStart();
            }
            if (data && data.status === "stopped") {
              listening = false;
              deliverFinal();
              cleanupListeners();
              if (handlers.onEnd) handlers.onEnd();
            }
          });
          await plugin.start({
            language: "zh-CN",
            maxResults: 1,
            partialResults: true,
            popup: false,
          });
        } catch (_err) {
          listening = false;
          cleanupListeners();
          if (handlers.onError) handlers.onError("service-not-allowed");
          if (handlers.onEnd) handlers.onEnd();
        }
      },
      stop: function () {
        return stop();
      },
      isListening: function () { return listening; },
    };
  }

  function createVoiceController(handlers) {
    var native = createNativeSpeechController(handlers);
    if (native) return native;
    return createWebSpeechController(handlers);
  }

  root.MemoryHookVoice = {
    createVoiceController: createVoiceController,
    isCapacitorNative: isCapacitorNative,
    usesNativeSpeech: function () { return Boolean(getNativePlugin()); },
  };
})(typeof window !== "undefined" ? window : globalThis);
