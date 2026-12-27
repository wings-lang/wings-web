import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const dir = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(dir, "wings-live.js"), "utf8");

function makeFakeDom(initialHtmlById) {
  const nodes = new Map();
  for (const [id, info] of Object.entries(initialHtmlById)) {
    nodes.set(id, { id, dataset: { ...(info.dataset || {}) }, html: info.html || "", children: [], removed: false });
  }
  const parseOne = (html) => {
    const idMatch = html.match(/id="([^"]+)"/);
    const instMatch = html.match(/data-room-instance="([^"]+)"/);
    const verMatch = html.match(/data-room-version="([^"]+)"/);
    return {
      id: idMatch ? idMatch[1] : "",
      dataset: {
        roomInstance: instMatch ? instMatch[1] : "0",
        roomVersion: verMatch ? verMatch[1] : "0",
      },
      html,
      children: [],
      removed: false,
    };
  };
  const attachMethods = (node) => {
    node.replaceWith = (next) => {
      attachMethods(next);
      nodes.set(next.id || node.id, next);
    };
    node.appendChild = (child) => {
      node.children.push(child);
    };
    node.remove = () => {
      node.removed = true;
      nodes.delete(node.id);
    };
    return node;
  };
  for (const n of nodes.values()) attachMethods(n);

  const document = {
    getElementById: (id) => nodes.get(id) || null,
    createElement: () => {
      let inner = "";
      let queue = [];
      return {
        set innerHTML(v) {
          inner = v;
          queue = [attachMethods(parseOne(v))];
        },
        get firstElementChild() {
          return queue[0] || null;
        },
        get firstChild() {
          return queue.shift() || null;
        },
      };
    },
  };
  return { document, nodes };
}

// 1. SSE version guard & room instance resync
{
  const { document, nodes } = makeFakeDom({
    "room-members": { dataset: { roomInstance: "1", roomVersion: "5" }, html: "<ul id=\"room-members\">v5</ul>" },
  });
  const sandbox = { document, setTimeout, Object };
  vm.runInNewContext(src, sandbox);
  const { applySseSnapshot } = sandbox.WingsLive;

  // Stale version in same instance is ignored.
  assert.equal(applySseSnapshot("room-members", '<ul id="room-members" data-room-instance="1" data-room-version="4">stale</ul>'), false);
  assert.equal(nodes.get("room-members").dataset.roomVersion, "5");

  // Newer version in same instance applies.
  assert.equal(applySseSnapshot("room-members", '<ul id="room-members" data-room-instance="1" data-room-version="6">v6</ul>'), true);
  assert.equal(nodes.get("room-members").dataset.roomVersion, "6");

  // Recreated room instance (lower version 1, new instance 2) resynchronizes.
  assert.equal(applySseSnapshot("room-members", '<ul id="room-members" data-room-instance="2" data-room-version="1">new</ul>'), true);
  assert.equal(nodes.get("room-members").dataset.roomInstance, "2");
  assert.equal(nodes.get("room-members").dataset.roomVersion, "1");
}

// 2. LiveView patch ops, gap reset, missing target reset, reconnect stale discard
{
  const { document, nodes } = makeFakeDom({
    "room-members": { html: '<ul id="room-members">init</ul>' },
    "room-status": { html: '<div id="room-status"></div>' },
    "external-input": { html: '<input id="external-input" value="draft">' },
  });
  const sockets = [];
  class FakeWebSocket {
    constructor(url) {
      this.url = url;
      this.readyState = 1;
      this.sent = [];
      sockets.push(this);
    }
    send(data) {
      this.sent.push(JSON.parse(data));
    }
    close() {
      this.readyState = 3;
    }
  }
  const timers = [];
  const sandbox = {
    document,
    WebSocket: FakeWebSocket,
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    Object,
  };
  vm.runInNewContext(src, sandbox);
  const client = sandbox.WingsLive.connectLive("ws://127.0.0.1:8080/rooms/1/live");
  const s1 = sockets[0];

  // Initial reset
  s1.onmessage({ data: JSON.stringify({ op: "reset", target: "room-members", version: 1, html: '<ul id="room-members"><li>1</li></ul>' }) });
  assert.match(nodes.get("room-members").html, /<li>1<\/li>/);

  // Duplicate/stale ignored
  s1.onmessage({ data: JSON.stringify({ op: "replace", target: "room-members", version: 1, html: '<ul id="room-members">dup</ul>' }) });
  assert.match(nodes.get("room-members").html, /<li>1<\/li>/);

  // Replace v2 leaves external-input untouched
  s1.onmessage({ data: JSON.stringify({ op: "replace", target: "room-members", version: 2, html: '<ul id="room-members"><li>2</li></ul>' }) });
  assert.match(nodes.get("room-members").html, /<li>2<\/li>/);
  assert.equal(nodes.get("external-input").html, '<input id="external-input" value="draft">');

  // Append v3 & remove v4
  s1.onmessage({ data: JSON.stringify({ op: "append", target: "room-members", version: 3, html: '<li>3</li>' }) });
  assert.equal(nodes.get("room-members").children.length, 1);
  s1.onmessage({ data: JSON.stringify({ op: "remove", target: "room-status", version: 4 }) });
  assert.equal(nodes.has("room-status"), false);

  // Sequence gap (v4 -> v7) requests reset
  s1.onmessage({ data: JSON.stringify({ op: "replace", target: "room-members", version: 7, html: '<ul id="room-members">gap</ul>' }) });
  assert.deepEqual(s1.sent[0], { event: "reset" });

  // Missing target requests reset
  s1.onmessage({ data: JSON.stringify({ op: "replace", target: "room-status", version: 5, html: '<div id="room-status">x</div>' }) });
  assert.deepEqual(s1.sent[1], { event: "reset" });

  // Reconnect discards late messages from s1
  s1.onclose();
  timers.shift()();
  assert.equal(sockets.length, 2);
  const s2 = sockets[1];
  s2.onmessage({ data: JSON.stringify({ op: "reset", target: "room-members", version: 1, html: '<ul id="room-members">reconnected</ul>' }) });
  s1.onmessage({ data: JSON.stringify({ op: "replace", target: "room-members", version: 2, html: '<ul id="room-members">from-old-socket</ul>' }) });
  assert.match(nodes.get("room-members").html, /reconnected/);
  client.close();
}

console.log("wings-live.js tests passed");
