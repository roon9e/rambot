import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { commandList, createBot, settingsKeyboard } from "../src/bot.js";
import { BotDatabase } from "../src/db.js";
import { translate } from "../src/i18n.js";

const botInfo = { id: 999, is_bot: true, first_name: "Test", username: "test_bot", can_join_groups: true, can_read_all_group_messages: false, supports_inline_queries: false };
const soon = () => Math.floor(Date.now() / 1000) + 300;

function database(t) {
  const dir = mkdtempSync(path.join(tmpdir(), "telesrv-phone-"));
  const db = new BotDatabase(path.join(dir, "bot.sqlite3"));
  t.after(() => { db.close(); rmSync(dir, { recursive: true, force: true }); });
  return db;
}

function fixture(t, { phoneBinding = true } = {}) {
  const db = database(t);
  const calls = [];
  const config = {
    botToken: "999:TEST", defaultLanguage: "ru", defaultNumberCountry: "RU", ownerIDs: new Set(),
    requiredChannel: "", requiredChannelURL: "", referralBonus: 100, dailyBonus: 10,
    notificationTTLDays: 30, productName: "Telesrv", publicUsername: "test_bot", phoneBinding,
  };
  const bot = createBot({ config, db, gramsrv: {} });
  bot.botInfo = botInfo;
  bot.api.config.use(async (_previous, method, payload) => {
    calls.push({ method, payload });
    if (method === "answerCallbackQuery") return { ok: true, result: true };
    return { ok: true, result: { message_id: 100, date: 1, chat: { id: payload.chat_id ?? 1, type: "private" }, text: payload.text ?? "" } };
  });
  return { bot, calls, config, db };
}

const sender = { id: 10, is_bot: false, first_name: "User" };

function contactUpdate(contact, from = sender, chatID = 10) {
  return {
    update_id: 1,
    message: { message_id: 5, date: 1, chat: { id: chatID, type: "private" }, from, contact },
  };
}

function callbackUpdate(data, from = sender, chatID = 10) {
  return {
    update_id: 2,
    callback_query: { id: "cb", from, chat_instance: "instance", data, message: { message_id: 1, date: 1, chat: { id: chatID, type: "private" }, text: "x" } },
  };
}

const texts = (calls) => calls.filter((call) => call.method === "sendMessage").map((call) => call.payload.text);

test("a Telegram verified number receives its login codes without administrator help", (t) => {
  const db = database(t);
  db.upsertUser({ id: 1, first_name: "Owner" }, 11, "ru");
  db.upsertUser({ id: 2, first_name: "Real" }, 22, "ru");
  const bound = db.bindVerifiedPhone(2, 22, "7 (900) 123-45-67");
  assert.equal(bound.phone, "+79001234567");
  assert.deepEqual(db.codeRecipients("+79001234567").chatIDs, [22]);

  const delivery = db.acceptLoginCodeDelivery("otp-1", "hash-1", "+79001234567", "24680", soon());
  assert.deepEqual(delivery.chatIDs, [22]);
  assert.equal(delivery.number, null, "a real user number is not one of the generated numbers");

  assert.equal(db.unbindVerifiedPhone(2), true);
  assert.deepEqual(db.codeRecipients("+79001234567").chatIDs, []);
  assert.equal(db.unbindVerifiedPhone(2), false);
});

test("verified bindings are exclusive per number and per account, and never hijack another owner's number", (t) => {
  const db = database(t);
  db.upsertUser({ id: 1, first_name: "First" }, 11, "ru");
  db.upsertUser({ id: 2, first_name: "Second" }, 22, "ru");
  const number = db.createNumber(1, 11, "free", "RU", false);

  assert.throws(() => db.bindVerifiedPhone(2, 22, number.phone), /another account/);
  assert.equal(db.verifiedPhone(2), null);
  assert.throws(() => db.bindVerifiedPhone(2, 22, "12345"), /invalid phone number/);

  db.bindVerifiedPhone(1, 11, "+79001110000");
  db.bindVerifiedPhone(1, 11, "+79002220000");
  assert.equal(db.verifiedPhone(1).phone, "+79002220000", "one account keeps a single verified number");
  assert.deepEqual(db.codeRecipients("+79001110000").chatIDs, []);

  // A recycled number: whoever proves it through Telegram last owns the codes.
  db.bindVerifiedPhone(2, 22, "+79002220000");
  assert.equal(db.verifiedPhone(1), null);
  assert.deepEqual(db.codeRecipients("+79002220000").chatIDs, [22]);
});

test("verified recipients are added to the number owner and to administrator granted access", (t) => {
  const db = database(t);
  db.upsertUser({ id: 1, first_name: "Owner" }, 11, "ru");
  db.upsertUser({ id: 2, first_name: "Support" }, 22, "ru");
  db.upsertUser({ id: 3, first_name: "Verified" }, 33, "ru");
  const number = db.createNumber(1, 11, "free", "RU", false);
  db.grantCodeAccess(number.phone, 2);
  // The owner may confirm their own number through Telegram; it changes no routing.
  db.bindVerifiedPhone(1, 11, number.phone.replace("+", ""));

  const routed = db.updateLoginCode(number.phone, "13579");
  assert.deepEqual(new Set(routed.chatIDs), new Set([11, 22]));
  assert.equal(routed.number.login_code, "13579");

  // A real phone gramsrv delivers for has no numbers row at all.
  db.grantCodeAccess("+79004440000", 2);
  db.bindVerifiedPhone(3, 33, "+79004440000");
  const real = db.codeRecipients("+79004440000");
  assert.equal(real.number, null);
  assert.deepEqual(new Set(real.chatIDs), new Set([22, 33]));
});

test("a code that arrived before the binding is still delivered while it is valid", (t) => {
  const db = database(t);
  db.upsertUser({ id: 1, first_name: "Real" }, 11, "ru");
  db.acceptLoginCodeDelivery("otp-old", "hash-old", "+79005550000", "11111", Math.floor(Date.now() / 1000) - 1);
  db.acceptLoginCodeDelivery("otp-new", "hash-new", "+79005550000", "22222", soon());
  db.acceptLoginCodeDelivery("otp-other", "hash-other", "+79009990000", "33333", soon());

  assert.equal(db.liveLoginCode("+79005550000").code, "22222");
  assert.equal(db.liveLoginCode("79005550000").code, "22222");
  assert.equal(db.liveLoginCode("+70000000000"), null);
});

test("sharing your own contact binds the number and immediately returns the pending code", async (t) => {
  const { bot, calls, db } = fixture(t);
  db.acceptLoginCodeDelivery("otp-1", "hash-1", "+79001234567", "97531", soon());

  await bot.handleUpdate(contactUpdate({ phone_number: "79001234567", first_name: "User", user_id: 10 }));

  assert.equal(db.verifiedPhone(10).phone, "+79001234567");
  const sent = texts(calls);
  assert.match(sent[0], /\+79001234567/);
  assert.equal(calls[0].payload.reply_markup.remove_keyboard, true);
  assert.match(sent[1], /97531/);
  assert.match(sent[1], /Telesrv/);
});

test("a contact belonging to somebody else is refused and nothing is stored", async (t) => {
  const { bot, calls, db } = fixture(t);
  db.upsertUser({ id: 10, first_name: "User" }, 10, "ru");

  await bot.handleUpdate(contactUpdate({ phone_number: "79007770000", first_name: "Friend", user_id: 4242 }));
  await bot.handleUpdate(contactUpdate({ phone_number: "79007770000", first_name: "Friend" }));

  assert.equal(db.verifiedPhone(10), null);
  assert.equal(db.codeRecipients("+79007770000").chatIDs.length, 0);
  for (const text of texts(calls)) assert.equal(text, translate("ru", "errorContactNotOwn"));
});

test("no verified number is stored while the feature is disabled", async (t) => {
  const { bot, calls, db } = fixture(t, { phoneBinding: false });

  await bot.handleUpdate(contactUpdate({ phone_number: "79001234567", first_name: "User", user_id: 10 }));
  await bot.handleUpdate(callbackUpdate("settings:phone"));

  assert.equal(db.verifiedPhone(10), null);
  assert.deepEqual(texts(calls), []);
  const labels = settingsKeyboard("en", { language: "en", notifications: 1 }).inline_keyboard.flat().map((button) => button.text);
  assert.equal(labels.some((label) => label.includes("number")), false);
  assert.deepEqual(commandList("en").map((command) => command.command), ["start", "menu", "promo_code"]);
});

test("the settings panel offers the number entry point and unlinking when the feature is enabled", async (t) => {
  const { bot, calls, db } = fixture(t);
  db.upsertUser({ id: 10, first_name: "User" }, 10, "en");
  db.setLanguage(10, "en");
  db.bindVerifiedPhone(10, 10, "+79001234567");

  await bot.handleUpdate(callbackUpdate("settings:phone"));
  const panel = calls.find((call) => call.method === "editMessageText");
  assert.match(panel.payload.text, /\+79001234567/);
  const panelLabels = panel.payload.reply_markup.inline_keyboard.flat().map((button) => button.text);
  assert.ok(panelLabels.includes(translate("en", "phoneUnbindButton")));

  await bot.handleUpdate({ ...callbackUpdate("phone:unbind"), update_id: 3 });
  assert.equal(db.verifiedPhone(10), null);
  const answers = calls.filter((call) => call.method === "answerCallbackQuery");
  assert.equal(answers.at(-1).payload.text, translate("en", "phoneUnbound"));

  const labels = settingsKeyboard("en", db.user(10), true).inline_keyboard.flat().map((button) => button.text);
  assert.ok(labels.includes(translate("en", "phoneButton")));
  assert.deepEqual(commandList("en", true).map((command) => command.command), ["start", "menu", "promo_code", "phone"]);
});

test("/phone asks for the contact with a reply keyboard because inline keyboards cannot request one", async (t) => {
  const { bot, calls, db } = fixture(t);
  db.upsertUser({ id: 10, first_name: "User" }, 10, "ru");

  await bot.handleUpdate({
    update_id: 4,
    message: { message_id: 6, date: 1, chat: { id: 10, type: "private" }, from: sender, text: "/phone", entities: [{ type: "bot_command", offset: 0, length: 6 }] },
  });

  const prompt = calls.find((call) => call.method === "sendMessage");
  const rows = prompt.payload.reply_markup.keyboard;
  assert.equal(rows[0][0].request_contact, true);
  assert.equal(rows[1][0].text, translate("ru", "phoneCancelButton"));

  await bot.handleUpdate({
    update_id: 5,
    message: { message_id: 7, date: 1, chat: { id: 10, type: "private" }, from: sender, text: translate("ru", "phoneCancelButton") },
  });
  const cancel = calls.filter((call) => call.method === "sendMessage").at(-1);
  assert.equal(cancel.payload.text, translate("ru", "phoneCancelled"));
  assert.equal(cancel.payload.reply_markup.remove_keyboard, true);
  assert.equal(db.verifiedPhone(10), null);
});
