// wings-live.js: lightweight browser client for Wings LiveView (Mode C) and version-guarded SSE (Mode B+).
// Supports component-level patches: replace, append, remove, reset.
(function (root) {
  "use strict";

  function parseElement(html) {
    var box = document.createElement("div");
    box.innerHTML = html;
    return box.firstElementChild;
  }

  function applySseSnapshot(targetId, html) {
    var cur = document.getElementById(targetId);
    if (!cur) return false;
    var next = parseElement(html);
    if (!next || next.id !== targetId) return false;
    var curInst = Number(cur.dataset.roomInstance || 0);
    var curVer = Number(cur.dataset.roomVersion || 0);
    var nextInst = Number(next.dataset.roomInstance || 0);
    var nextVer = Number(next.dataset.roomVersion || 0);
    if (nextInst !== curInst || nextVer > curVer) {
      cur.replaceWith(next);
      return true;
    }
    return false;
  }

  function connectSse(url, eventName, targetId) {
    if (typeof root.EventSource === "undefined") return null;
    var es = new root.EventSource(url);
    es.addEventListener(eventName || "members", function (ev) {
      applySseSnapshot(targetId || "room-members", ev.data);
    });
    return es;
  }

  function connectLive(url, opts) {
    opts = opts || {};
    var ws = null;
    var connGen = 0;
    var lastVersion = 0;
    var closedByUser = false;
    var retryMs = opts.retryMs || 500;

    function sendEvent(eventName, params) {
      if (!ws || ws.readyState !== 1) return false;
      var payload = Object.assign({ event: eventName }, params || {});
      ws.send(JSON.stringify(payload));
      return true;
    }

    function applyPatch(msg) {
      if (!msg || typeof msg.op !== "string") return;
      var ver = Number(msg.version || 0);
      if (msg.op === "reset") {
        lastVersion = ver;
        var el = document.getElementById(msg.target);
        var next = parseElement(msg.html || "");
        if (el && next) {
          el.replaceWith(next);
        }
        return;
      }
      // Ignore duplicate or stale updates.
      if (ver <= lastVersion) return;
      // Gap detected: request full reset.
      if (lastVersion > 0 && ver > lastVersion + 1) {
        sendEvent("reset", {});
        return;
      }
      var target = document.getElementById(msg.target);
      if (!target) {
        sendEvent("reset", {});
        return;
      }
      if (msg.op === "replace") {
        var replacement = parseElement(msg.html || "");
        if (replacement) target.replaceWith(replacement);
      } else if (msg.op === "append") {
        var box = document.createElement("div");
        box.innerHTML = msg.html || "";
        while (box.firstChild) target.appendChild(box.firstChild);
      } else if (msg.op === "remove") {
        target.remove();
      }
      lastVersion = ver;
    }

    function openSocket() {
      if (closedByUser || typeof root.WebSocket === "undefined") return;
      connGen += 1;
      var myGen = connGen;
      lastVersion = 0;
      var sock = new root.WebSocket(url);
      ws = sock;
      sock.onmessage = function (ev) {
        // Discard late messages from previous connections.
        if (myGen !== connGen) return;
        try {
          applyPatch(JSON.parse(ev.data));
        } catch (_e) {}
      };
      sock.onclose = function () {
        if (myGen !== connGen || closedByUser) return;
        root.setTimeout(openSocket, retryMs);
      };
    }

    openSocket();
    return {
      send: sendEvent,
      close: function () {
        closedByUser = true;
        if (ws) ws.close();
      },
      applyPatch: applyPatch,
    };
  }

  root.WingsLive = {
    applySseSnapshot: applySseSnapshot,
    connectSse: connectSse,
    connectLive: connectLive,
  };
})(typeof window !== "undefined" ? window : globalThis);
