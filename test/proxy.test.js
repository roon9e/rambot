import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { createBot } from "../src/bot.js";
import { createProxyAgent, parseProxyURL, socks5Connect } from "../src/proxy.js";

// Reads exact byte counts from a socket so the fake proxy never depends on how
// TCP happens to split the handshake.
function reader(socket) {
  let buffer = Buffer.alloc(0);
  let waiter = null;
  let failure = null;
  const pump = () => {
    if (!waiter) return;
    if (failure) { const { reject } = waiter; waiter = null; return reject(failure); }
    if (buffer.length < waiter.length) return;
    const { length, resolve } = waiter;
    waiter = null;
    const head = buffer.subarray(0, length);
    buffer = buffer.subarray(length);
    resolve(head);
  };
  const onData = (chunk) => { buffer = Buffer.concat([buffer, chunk]); pump(); };
  socket.on("data", onData);
  socket.on("close", () => { failure = new Error("client closed the connection"); pump(); });
  return {
    read: (length) => new Promise((resolve, reject) => { waiter = { length, resolve, reject }; pump(); }),
    release: () => { socket.off("data", onData); const rest = buffer; buffer = Buffer.alloc(0); return rest; },
  };
}

function startProxy(t, { requireAuth = false, insist = false, expected = null, forward = null, replyCode = 0x00, boundName = "" } = {}) {
  const requests = [];
  const credentials = [];
  const server = net.createServer((socket) => {
    socket.on("error", () => {});
    handle(socket).catch(() => socket.destroy());
  });

  function reply(socket, code) {
    if (!boundName) return Buffer.from([0x05, code, 0x00, 0x01, 127, 0, 0, 1, 0x04, 0x38]);
    const name = Buffer.from(boundName, "utf8");
    return Buffer.concat([Buffer.from([0x05, code, 0x00, 0x03, name.length]), name, Buffer.from([0x04, 0x38])]);
  }

  async function handle(socket) {
    const io = reader(socket);
    const greeting = await io.read(2);
    const methods = [...(await io.read(greeting[1]))];
    if (requireAuth) {
      if (!methods.includes(0x02) && !insist) return void socket.end(Buffer.from([0x05, 0xff]));
      socket.write(Buffer.from([0x05, 0x02]));
      const header = await io.read(2);
      const username = (await io.read(header[1])).toString("utf8");
      const password = (await io.read((await io.read(1))[0])).toString("utf8");
      credentials.push({ version: header[0], username, password });
      const accepted = !expected || (expected.username === username && expected.password === password);
      socket.write(Buffer.from([0x01, accepted ? 0x00 : 0x01]));
      if (!accepted) return void socket.end();
    } else {
      if (!methods.includes(0x00)) return void socket.end(Buffer.from([0x05, 0xff]));
      socket.write(Buffer.from([0x05, 0x00]));
    }
    const head = await io.read(4);
    const atyp = head[3];
    const host = atyp === 0x03 ? (await io.read((await io.read(1))[0])).toString("utf8")
      : atyp === 0x01 ? [...(await io.read(4))].join(".")
      : (await io.read(16)).toString("hex");
    const port = (await io.read(2)).readUInt16BE(0);
    requests.push({ version: head[0], command: head[1], atyp, host, port });
    socket.write(reply(socket, replyCode));
    if (replyCode !== 0x00 || !forward) return void socket.end();
    const leftover = io.release();
    const target = net.connect(forward, () => {
      if (leftover.length) target.write(leftover);
      socket.pipe(target).pipe(socket);
    });
    target.on("error", () => socket.destroy());
  }

  server.listen(0, "127.0.0.1");
  t.after(() => server.close());
  return new Promise((resolve) => server.once("listening", () => resolve({
    requests,
    credentials,
    proxy: (scheme = "socks5h", overrides = {}) => parseProxyURL(`${scheme}://127.0.0.1:${server.address().port}`, overrides),
  })));
}

function startTarget(t, body = "tunnelled") {
  const server = http.createServer((_request, response) => { response.writeHead(200, { "content-type": "text/plain" }); response.end(body); });
  server.listen(0, "127.0.0.1");
  t.after(() => server.close());
  return new Promise((resolve) => server.once("listening", () => resolve({ host: "127.0.0.1", port: server.address().port })));
}

function get(agent, host, port) {
  return new Promise((resolve, reject) => {
    const request = http.get({ host, port, path: "/", agent }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve({ status: response.statusCode, body: Buffer.concat(chunks).toString("utf8") }));
    });
    request.on("error", reject);
  });
}

test("Bot API traffic reaches its target through the tunnel and is resolved by the proxy", async (t) => {
  const target = await startTarget(t, "getMe");
  const { requests, proxy } = await startProxy(t, { forward: target });
  const agent = createProxyAgent(proxy())({ protocol: "http:" });

  const response = await get(agent, "api.telegram.org", 443);

  assert.equal(response.status, 200);
  assert.equal(response.body, "getMe");
  assert.deepEqual(requests, [{ version: 0x05, command: 0x01, atyp: 0x03, host: "api.telegram.org", port: 443 }]);
});

test("socks5:// resolves the host locally and sends an address literal instead of a name", async (t) => {
  const target = await startTarget(t, "local-dns");
  const { requests, proxy } = await startProxy(t, { forward: target });
  const agent = createProxyAgent(proxy("socks5"))({ protocol: "http:" });

  const response = await get(agent, "localhost", 8443);

  assert.equal(response.body, "local-dns");
  assert.ok([0x01, 0x04].includes(requests[0].atyp), `unexpected address type ${requests[0].atyp}`);
  assert.equal(requests[0].port, 8443);
});

test("a variable length bound address in the reply does not corrupt the tunnelled response", async (t) => {
  const target = await startTarget(t, "framed");
  const { proxy } = await startProxy(t, { forward: target, boundName: "exit-node.proxy.internal" });
  const agent = createProxyAgent(proxy())({ protocol: "http:" });

  assert.equal((await get(agent, "api.telegram.org", 443)).body, "framed");
});

test("consecutive calls reuse one tunnel instead of renegotiating per request", async (t) => {
  const target = await startTarget(t, "pooled");
  const { requests, proxy } = await startProxy(t, { forward: target });
  const agent = createProxyAgent(proxy())({ protocol: "http:" });

  assert.equal((await get(agent, "api.telegram.org", 443)).body, "pooled");
  assert.equal((await get(agent, "api.telegram.org", 443)).body, "pooled");

  assert.equal(requests.length, 1);
  agent.destroy();
});

test("password authentication uses the RFC 1929 subnegotiation version", async (t) => {
  const target = await startTarget(t, "authenticated");
  const expected = { username: "bot", password: "s3cr#t/pass" };
  const { credentials, proxy } = await startProxy(t, { forward: target, requireAuth: true, expected });
  const agent = createProxyAgent(proxy("socks5h", expected))({ protocol: "http:" });

  assert.equal((await get(agent, "api.telegram.org", 443)).body, "authenticated");
  assert.deepEqual(credentials, [{ version: 0x01, ...expected }]);
});

test("TLS is negotiated with the Bot API host itself, the proxy only forwards bytes", async (t) => {
  const blackhole = net.createServer((socket) => socket.destroy());
  blackhole.listen(0, "127.0.0.1");
  t.after(() => blackhole.close());
  await once(blackhole, "listening");
  const { requests, proxy } = await startProxy(t, { forward: { host: "127.0.0.1", port: blackhole.address().port } });
  const agent = createProxyAgent(proxy())({ protocol: "https:" });

  const request = https.get({ host: "api.telegram.org", port: 443, path: "/bot123:TEST/getMe", agent });
  await assert.rejects(() => new Promise((resolve, reject) => {
    request.once("error", reject);
    request.once("response", resolve);
  }));

  assert.deepEqual(requests, [{ version: 0x05, command: 0x01, atyp: 0x03, host: "api.telegram.org", port: 443 }]);
});

test("createBot sends Bot API calls through the configured proxy", async (t) => {
  const blackhole = net.createServer((socket) => socket.destroy());
  blackhole.listen(0, "127.0.0.1");
  t.after(() => blackhole.close());
  await once(blackhole, "listening");
  const { requests, proxy } = await startProxy(t, { forward: { host: "127.0.0.1", port: blackhole.address().port } });
  const config = { botToken: "999:TEST", telegramProxy: proxy(), defaultLanguage: "ru", productName: "Telesrv", ownerIDs: new Set() };

  const bot = createBot({ config, db: {}, gramsrv: {} });
  await assert.rejects(() => bot.api.getMe());

  assert.deepEqual(requests, [{ version: 0x05, command: 0x01, atyp: 0x03, host: "api.telegram.org", port: 443 }]);
});

test("IPv6 targets are encoded as 16 byte addresses, including IPv4 mapped forms", async (t) => {
  const { requests, proxy } = await startProxy(t);

  for (const host of ["::1", "2001:db8::ff00:42:8329", "::ffff:127.0.0.1"]) {
    const socket = await socks5Connect({ proxy: proxy(), host, port: 443 });
    socket.destroy();
  }

  assert.deepEqual(requests.map((request) => `${request.atyp}:${request.host}`), [
    "4:00000000000000000000000000000001",
    "4:20010db8000000000000ff0000428329",
    "4:00000000000000000000ffff7f000001",
  ]);
});

test("proxy handshake failures name the missing configuration or the refusal reason", async (t) => {
  const demanding = await startProxy(t, { requireAuth: true, expected: { username: "bot", password: "right" } });
  await assert.rejects(
    () => socks5Connect({ proxy: demanding.proxy(), host: "api.telegram.org", port: 443 }),
    /rejected every authentication method offered: set TELEGRAM_PROXY_USERNAME/,
  );
  await assert.rejects(
    () => socks5Connect({ proxy: demanding.proxy("socks5h", { username: "bot", password: "wrong" }), host: "api.telegram.org", port: 443 }),
    /rejected the configured username and password/,
  );

  const insisting = await startProxy(t, { requireAuth: true, insist: true });
  await assert.rejects(
    () => socks5Connect({ proxy: insisting.proxy(), host: "api.telegram.org", port: 443 }),
    /requires credentials: set TELEGRAM_PROXY_USERNAME and TELEGRAM_PROXY_PASSWORD/,
  );

  const refusing = await startProxy(t, { replyCode: 0x05 });
  await assert.rejects(
    () => socks5Connect({ proxy: refusing.proxy(), host: "api.telegram.org", port: 443 }),
    /refused CONNECT to api\.telegram\.org:443: connection refused/,
  );
});

test("an unreachable proxy fails with the proxy endpoint in the message", async () => {
  const proxy = parseProxyURL("socks5h://127.0.0.1:1");
  await assert.rejects(
    () => socks5Connect({ proxy, host: "api.telegram.org", port: 443 }),
    /SOCKS5 proxy 127\.0\.0\.1:1 is unreachable/,
  );
});

test("proxy URLs are validated and default to port 1080 with proxy side resolution", () => {
  assert.equal(parseProxyURL(""), null);
  assert.equal(parseProxyURL("   "), null);
  assert.equal(parseProxyURL(undefined), null);

  assert.deepEqual(parseProxyURL("socks5h://proxy.internal"), {
    host: "proxy.internal", port: 1080, username: "", password: "", remoteDNS: true,
  });
  assert.deepEqual(parseProxyURL("socks5://10.0.0.5:9050"), {
    host: "10.0.0.5", port: 9050, username: "", password: "", remoteDNS: false,
  });
  assert.equal(parseProxyURL("socks5h://[2001:db8::1]:9050").host, "2001:db8::1");

  assert.deepEqual(parseProxyURL("socks5h://bot%40telesrv:p%40ss%3Aword@127.0.0.1:1080"), {
    host: "127.0.0.1", port: 1080, username: "bot@telesrv", password: "p@ss:word", remoteDNS: true,
  });
  assert.equal(parseProxyURL("socks5h://inline:secret@127.0.0.1", { username: "env", password: "envpass" }).username, "env");

  assert.throws(() => parseProxyURL("http://127.0.0.1:8080"), /socks5:\/\/ and socks5h:\/\/ only/);
  assert.throws(() => parseProxyURL("socks5h://127.0.0.1:0"), /invalid port/);
  assert.throws(() => parseProxyURL("127.0.0.1:1080"), /must look like socks5h:\/\//);
  assert.throws(() => parseProxyURL("socks5h://127.0.0.1", { password: "orphan" }), /requires TELEGRAM_PROXY_USERNAME/);
  assert.throws(() => parseProxyURL("socks5h://127.0.0.1", { username: "x".repeat(256) }), /at most 255 bytes/);
});
