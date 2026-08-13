import http from "node:http";
import { loadConfig } from "./config.js";
import { BotDatabase } from "./db.js";
import { createBot } from "./bot.js";
import { LavaService } from "./payment/lava.js";
import { PlategaService } from "./payment/platega.js";

const config = loadConfig();
const db = new BotDatabase(config.dbUrl);
const lavaService = new LavaService(config);
const plategaService = new PlategaService(config);
const bot = createBot({ config, db, lavaService, plategaService });

function json(res, status, body) { 
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" }); 
  res.end(JSON.stringify(body)); 
}

const server = http.createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/healthz") return json(res, 200, { ok: true });
  
  if (req.method === "POST" && req.url === "/lava-webhook") {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", async () => {
      try {
        const raw = Buffer.concat(chunks);
        if (!lavaService.verifyWebhookSignature(raw, req.headers["authorization"] || req.headers["signature"])) {
          return json(res, 401, { error: "invalid signature" });
        }
        const payload = JSON.parse(raw.toString("utf8"));
        if (payload.order_id && (payload.status || "").toLowerCase() === "success") {
          const invoice = await db.getInvoice(payload.order_id);
          if (invoice && invoice.status !== "success") {
            await db.updateInvoiceStatus(payload.order_id, "success", payload.invoice_id);
            await db.addBalance(invoice.telegram_id, invoice.amount);
            await bot.api.sendMessage(invoice.telegram_id, `✅ Balance topped up via Lava: ${invoice.amount} RUB!`);
          }
        }
        return json(res, 200, { status: "ok" });
      } catch (e) { return json(res, 400, { error: "bad request" }); }
    });
    return;
  }

  if (req.method === "POST" && req.url === "/platega-webhook") {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", async () => {
      try {
        const payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        const orderId = payload.payload;
        if (orderId && (payload.status || "").toUpperCase() === "CONFIRMED") {
          const invoice = await db.getInvoice(orderId);
          if (invoice && invoice.status !== "success") {
            await db.updateInvoiceStatus(orderId, "success", payload.transactionId || payload.id);
            await db.addBalance(invoice.telegram_id, invoice.amount);
            await bot.api.sendMessage(invoice.telegram_id, `✅ Balance topped up via Platega: ${invoice.amount} RUB!`);
          }
        }
        return json(res, 200, { status: "ok" });
      } catch (e) { return json(res, 400, { error: "bad request" }); }
    });
    return;
  }
  return json(res, 404, { error: "not found" });
});

server.listen(config.codePort, config.codeHost, () => console.log(`HTTP server on http://${config.codeHost}:${config.codePort}`));

const me = await bot.api.getMe();
bot.botInfo = me;
console.log(`Starting @${me.username}`);

let stopping = false;
async function shutdown() {
  if (stopping) return; stopping = true;
  bot.stop(); server.close(); await db.close();
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);

await bot.start({ allowed_updates: ["message", "callback_query", "pre_checkout_query"], onStart: () => console.log("Polling started") });