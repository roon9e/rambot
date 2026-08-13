import "dotenv/config";
import { parseProxyURL } from "./proxy.js";

function required(name) {
  const value = (process.env[name] ?? "").trim();
  if (!value) throw new Error(`${name} is required`);
  return value;
}

function flag(name, fallback) {
  const raw = (process.env[name] ?? "").trim().toLowerCase();
  if (!raw) return fallback;
  if (["1", "true", "yes", "on"].includes(raw)) return true;
  if (["0", "false", "no", "off"].includes(raw)) return false;
  throw new Error(`${name} must be one of 1/0, true/false, yes/no, on/off`);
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
    adminIDs: new Set((process.env.ADMIN_IDS ?? "").split(",").filter(Boolean).map(Number)),
    webhookUrl,

    // Lava
    lavaEnabled: flag("LAVA_ENABLED", false),
    lavaShopId: process.env.LAVA_SHOP_ID,
    lavaSecretKey: process.env.LAVA_SECRET_KEY,
    lavaWebhookSecret: process.env.LAVA_WEBHOOK_SECRET,
    lavaBaseUrl: (process.env.LAVA_BASE_URL ?? "https://api.lava.ru").replace(/\/+$/, ""),
    lavaWebhookUrl: webhookUrl ? `${webhookUrl}/lava-webhook` : undefined,

    // Platega
    plategaEnabled: flag("PLATEGA_ENABLED", false),
    plategaMerchantId: process.env.PLATEGA_MERCHANT_ID,
    plategaSecret: process.env.PLATEGA_SECRET,
    plategaBaseUrl: (process.env.PLATEGA_BASE_URL ?? "https://app.platega.io").replace(/\/+$/, ""),
    plategaApiVersion: (process.env.PLATEGA_API_VERSION ?? "v1").toLowerCase(),
    plategaReturnUrl: process.env.PLATEGA_RETURN_URL,

    codeHost: (process.env.CODE_HTTP_HOST ?? "0.0.0.0").trim(),
    codePort: Number(process.env.CODE_HTTP_PORT ?? 2800),
    defaultLanguage: (process.env.DEFAULT_LANGUAGE ?? "ru").toLowerCase() === "en" ? "en" : "ru",
  });
}