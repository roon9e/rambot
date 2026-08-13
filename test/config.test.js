import test from "node:test";
import assert from "node:assert/strict";
import { loadConfig } from "../src/config.js";

const managedEnv = [
  "BOT_TOKEN",
  "OWNER_IDS",
  "GRAMSRV_TOKEN",
  "CODE_WEBHOOK_SECRET",
  "DEFAULT_LANGUAGE",
  "DEFAULT_NUMBER_COUNTRY",
  "REFERRAL_BONUS",
  "DAILY_BONUS",
  "NOTIFICATION_TTL_DAYS",
  "TELEGRAM_PROXY_URL",
  "TELEGRAM_PROXY_USERNAME",
  "TELEGRAM_PROXY_PASSWORD",
  "PHONE_BINDING",
];

function withEnv(values, fn) {
  const previous = new Map(managedEnv.map((key) => [key, process.env[key]]));
  for (const key of managedEnv) delete process.env[key];
  Object.assign(process.env, values);
  try {
    return fn();
  } finally {
    for (const key of managedEnv) {
      if (previous.get(key) === undefined) delete process.env[key];
      else process.env[key] = previous.get(key);
    }
  }
}

test("loadConfig supplies defaults required by runtime bot flows", () => {
  const config = withEnv({
    BOT_TOKEN: "999:TEST",
    OWNER_IDS: "1",
    GRAMSRV_TOKEN: "token",
    CODE_WEBHOOK_SECRET: "abcdefghijklmnopqrstuvwxyz",
  }, () => loadConfig());

  assert.equal(config.defaultLanguage, "ru");
  assert.equal(config.referralBonus, 100);
  assert.equal(config.dailyBonus, 15);
  assert.equal(config.notificationTTLDays, 30);
  assert.equal(config.telegramProxy, null);
});

test("phone binding stays off unless it is explicitly enabled", () => {
  const base = {
    BOT_TOKEN: "999:TEST",
    OWNER_IDS: "1",
    GRAMSRV_TOKEN: "token",
    CODE_WEBHOOK_SECRET: "abcdefghijklmnopqrstuvwxyz",
  };
  assert.equal(withEnv(base, () => loadConfig()).phoneBinding, false);
  assert.equal(withEnv({ ...base, PHONE_BINDING: "0" }, () => loadConfig()).phoneBinding, false);
  assert.equal(withEnv({ ...base, PHONE_BINDING: "yes" }, () => loadConfig()).phoneBinding, true);
  assert.equal(withEnv({ ...base, PHONE_BINDING: "1" }, () => loadConfig()).phoneBinding, true);
  assert.throws(() => withEnv({ ...base, PHONE_BINDING: "maybe" }, () => loadConfig()), /PHONE_BINDING must be one of/);
});

test("loadConfig validates bonus and notification overrides", () => {
  const config = withEnv({
    BOT_TOKEN: "999:TEST",
    OWNER_IDS: "1",
    GRAMSRV_TOKEN: "token",
    CODE_WEBHOOK_SECRET: "abcdefghijklmnopqrstuvwxyz",
    DEFAULT_LANGUAGE: "en",
    REFERRAL_BONUS: "7",
    DAILY_BONUS: "3",
    NOTIFICATION_TTL_DAYS: "9",
  }, () => loadConfig());

  assert.equal(config.defaultLanguage, "en");
  assert.equal(config.referralBonus, 7);
  assert.equal(config.dailyBonus, 3);
  assert.equal(config.notificationTTLDays, 9);
});

test("the Telegram proxy is configured separately from the loopback gramsrv API", () => {
  const config = withEnv({
    BOT_TOKEN: "999:TEST",
    OWNER_IDS: "1",
    GRAMSRV_TOKEN: "token",
    CODE_WEBHOOK_SECRET: "abcdefghijklmnopqrstuvwxyz",
    TELEGRAM_PROXY_URL: "socks5h://127.0.0.1:9050",
    TELEGRAM_PROXY_USERNAME: "bot",
    TELEGRAM_PROXY_PASSWORD: "secret",
  }, () => loadConfig());

  assert.deepEqual(config.telegramProxy, { host: "127.0.0.1", port: 9050, username: "bot", password: "secret", remoteDNS: true });
  assert.equal(config.gramsrvAPI, "http://127.0.0.1:2399");
});

test("an unsupported proxy scheme fails at startup instead of leaking direct traffic", () => {
  assert.throws(() => withEnv({
    BOT_TOKEN: "999:TEST",
    OWNER_IDS: "1",
    GRAMSRV_TOKEN: "token",
    CODE_WEBHOOK_SECRET: "abcdefghijklmnopqrstuvwxyz",
    TELEGRAM_PROXY_URL: "http://127.0.0.1:8080",
  }, () => loadConfig()), /TELEGRAM_PROXY_URL supports socks5/);
});
