import http from "node:http";
import { loadConfig } from "./config.js";
import { BotDatabase } from "./db.js";
import { commandList, createBot } from "./bot.js";

const config = loadConfig();
const db = new BotDatabase(config.dbUrl);
const bot = createBot({ config, db });

function json(res, status, body) { 
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" }); 
  res.end(JSON.stringify(body)); 
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || "").split("?")[0].replace(/\/+$/, "");

  if (req.method === "GET" && (urlPath === "/healthz" || urlPath === "")) {
    return json(res, 200, { ok: true });
  }
  
  if (req.method === "POST" && (urlPath === "/v1/otp/deliveries" || urlPath === "/code")) {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", async () => {
      try {
        const raw = Buffer.concat(chunks);
        const payload = JSON.parse(raw.toString("utf8"));
        
        const rawPhone = payload.recipient || payload.phone || "";
        const code = payload.code;

        if (rawPhone && code) {
          const cleanPhone = String(rawPhone).replace(/[\s()\-]/g, "");
          const formattedPhone = cleanPhone.startsWith("+") ? cleanPhone : `+${cleanPhone}`;

          const boundUser = await db.pool.query(
            "SELECT telegram_id FROM verified_phones WHERE phone = $1", 
            [formattedPhone]
          );

          if (boundUser.rows.length > 0) {
            const telegramId = boundUser.rows[0].telegram_id;
            await bot.api.sendMessage(
              telegramId, 
              `🔑 <b>Login Code</b>\n\nPhone: <code>${formattedPhone}</code>\nCode: <code>${code}</code>`, 
              { parse_mode: "HTML" }
            ).catch((err) => console.error("Failed to deliver OTP message to Telegram user:", err));
          }
        }

        return json(res, 202, { accepted: true, message_id: `grammy:${Date.now()}` });
      } catch (e) {
        console.error("OTP webhook processing error:", e);
        return json(res, 202, { accepted: true });
      }
    });
    return;
  }

  return json(res, 200, { accepted: true, status: "ok" });
});

server.listen(config.codePort, config.codeHost, () => console.log(`HTTP server listening on http://${config.codeHost}:${config.codePort}`));

const me = await bot.api.getMe();
bot.botInfo = me;
console.log(`Starting @${me.username}`);

await bot.api.setMyCommands(commandList(config.defaultLanguage)).catch(() => {});
await bot.api.setMyCommands(commandList("ru"), { language_code: "ru" }).catch(() => {});
await bot.api.setMyCommands(commandList("en"), { language_code: "en" }).catch(() => {});
await bot.api.setMyCommands(commandList("cn"), { language_code: "cn" }).catch(() => {});

let stopping = false;
async function shutdown() {
  if (stopping) return; 
  stopping = true;
  console.log("Shutting down bot and database server...");
  bot.stop(); 
  server.close(); 
  await db.close();
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);

await bot.start({ 
  allowed_updates: ["message", "callback_query"], 
  onStart: () => console.log("Polling started") 
});