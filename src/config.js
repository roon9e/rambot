import "dotenv/config";
import { parseProxyURL } from "./proxy.js";

function required(name) {
  const value = (process.env[name] ?? "").trim();
  if (!value) throw new Error(`${name} is required`);
  return value;
}

export function loadConfig() {
  const webhookUrl = (process.env.WEBHOOK_URL ?? "").replace(/\/+$/, "");

  return Object.freeze({
    botToken: required("BOT_TOKEN"),
    telegramProxy: parseProxyURL(process.env.TELEGRAM_PROXY_URL, {
      username: process.env.TELEGRAM_PROXY_USERNAME,
      password: process.env.TELEGRAM_PROXY_PASSWORD,
    }),
    productName: (process.env.PRODUCT_NAME ?? "Telesrv").trim() || "Telesrv",
    dbUrl: required("DATABASE_URL"),
    webhookUrl,
    codeHost: (process.env.CODE_HTTP_HOST ?? "0.0.0.0").trim(),
    codePort: Number(process.env.CODE_HTTP_PORT ?? 2800),
    defaultLanguage: ["en", "ru", "cn"].includes((process.env.DEFAULT_LANGUAGE ?? "ru").toLowerCase()) ? (process.env.DEFAULT_LANGUAGE ?? "ru").toLowerCase() : "ru",
  });
}