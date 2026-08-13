import { Bot, InlineKeyboard, Keyboard } from "grammy";
import { normalizeLanguage, translate, translateError } from "./i18n.js";
import { createProxyAgent } from "./proxy.js";

function escapeHTML(value) { return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;"); }
function initialLanguage(from, fallback) { return normalizeLanguage(from?.language_code, fallback); }

export function commandList(language) {
  return [
    { command: "start", description: translate(language, "commandStart") },
    { command: "phone", description: translate(language, "buttonPhone") },
  ];
}

export function mainKeyboard(language) {
  return new InlineKeyboard()
    .text(translate(language, "buttonPhone"), "settings:phone").row()
    .text(translate(language, "buttonSettings"), "menu:settings");
}

export function backKeyboard(language, target = "menu:home") {
  return new InlineKeyboard().text(translate(language, "back"), target);
}

export function settingsKeyboard(language, user) {
  const current = normalizeLanguage(user?.language, language);
  const ru = `${current === "ru" ? "✅ " : ""}${translate(language, "languageRussian")}`;
  const en = `${current === "en" ? "✅ " : ""}${translate(language, "languageEnglish")}`;
  const cn = `${current === "cn" ? "✅ " : ""}${translate(language, "languageChinese")}`;
  return new InlineKeyboard()
    .text(ru, "settings:lang:ru").text(en, "settings:lang:en").text(cn, "settings:lang:cn").row()
    .text(translate(language, user?.notifications ? "notificationsOn" : "notificationsOff"), "settings:notifications").row()
    .text(translate(language, "back"), "menu:home");
}

export function phoneShareKeyboard(language) {
  return new Keyboard().requestContact(translate(language, "phoneShareButton")).row().text(translate(language, "phoneCancelButton")).resized().oneTime();
}

async function editOrReply(ctx, message, keyboard = undefined) {
  const options = { parse_mode: "HTML", link_preview_options: { is_disabled: true }, reply_markup: keyboard };
  if (ctx.callbackQuery?.message) {
    try { return await ctx.editMessageText(message, options); } catch (e) { if (!String(e).includes("not modified")) throw e; }
    return;
  }
  return ctx.reply(message, options);
}

export function createBot({ config, db }) {
  const bot = new Bot(config.botToken, config.telegramProxy ? { client: { baseFetchConfig: { agent: createProxyAgent(config.telegramProxy) } } } : undefined);
  const languageOf = async (id) => normalizeLanguage((await db.user(id))?.language, config.defaultLanguage);
  const tr = async (id, key, vars = {}) => translate(await languageOf(id), key, { product: escapeHTML(config.productName), ...vars });

  bot.use(async (ctx, next) => {
    const isStart = /^\/start(?:@\w+)?(?:\s|$)/i.test(ctx.message?.text ?? "");
    if (ctx.from && ctx.chat && !isStart) await db.upsertUser(ctx.from, ctx.chat.id, initialLanguage(ctx.from, config.defaultLanguage));
    await next();
  });

  bot.command(["start", "menu"], async (ctx) => {
    await db.upsertUser(ctx.from, ctx.chat.id, initialLanguage(ctx.from, config.defaultLanguage));
    const lines = [await tr(ctx.from.id, "startHello")];
    await ctx.reply(lines.join("\n\n"), { parse_mode: "HTML", reply_markup: mainKeyboard(await languageOf(ctx.from.id)) });
  });

  bot.command("phone", async (ctx) => {
    const language = await languageOf(ctx.from.id);
    const bound = await db.verifiedPhone(ctx.from.id);
    if (!bound) {
      return ctx.reply(`${await tr(ctx.from.id, "phoneTitle")}\n\n${await tr(ctx.from.id, "phoneIntro")}`, { parse_mode: "HTML", reply_markup: phoneShareKeyboard(language) });
    }
    const kb = new InlineKeyboard().text(await tr(ctx.from.id, "phoneUnbindButton"), "phone:unbind").row().text(await tr(ctx.from.id, "back"), "menu:home");
    await ctx.reply(`${await tr(ctx.from.id, "phoneTitle")}\n\n${await tr(ctx.from.id, "phoneStatus", { phone: escapeHTML(bound.phone) })}`, { parse_mode: "HTML", reply_markup: kb });
  });

  bot.callbackQuery(/^menu:(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const page = ctx.match[1];
    const user = await db.user(ctx.from.id);
    const language = await languageOf(ctx.from.id);

    if (page === "home") return editOrReply(ctx, await tr(ctx.from.id, "menuTitle"), mainKeyboard(language));
    if (page === "settings") return editOrReply(ctx, await tr(ctx.from.id, "settingsTitle"), settingsKeyboard(language, user));
  });

  bot.callbackQuery(/^settings:phone$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const bound = await db.verifiedPhone(ctx.from.id);
    const language = await languageOf(ctx.from.id);
    if (!bound) return ctx.reply(`${await tr(ctx.from.id, "phoneTitle")}\n\n${await tr(ctx.from.id, "phoneIntro")}`, { parse_mode: "HTML", reply_markup: phoneShareKeyboard(language) });
    const kb = new InlineKeyboard().text(await tr(ctx.from.id, "phoneUnbindButton"), "phone:unbind").row().text(await tr(ctx.from.id, "back"), "menu:home");
    await editOrReply(ctx, `${await tr(ctx.from.id, "phoneTitle")}\n\n${await tr(ctx.from.id, "phoneStatus", { phone: escapeHTML(bound.phone) })}`, kb);
  });

  bot.callbackQuery(/^settings:lang:(ru|en|cn)$/, async (ctx) => {
    await db.setLanguage(ctx.from.id, ctx.match[1]);
    const updatedUser = await db.user(ctx.from.id);
    const language = updatedUser.language;
    await ctx.answerCallbackQuery({ text: translate(language, "languageChanged") });
    await editOrReply(ctx, await tr(ctx.from.id, "settingsTitle"), settingsKeyboard(language, updatedUser));
  });

  bot.callbackQuery(/^settings:notifications$/, async (ctx) => {
    await db.toggleNotifications(ctx.from.id);
    const updatedUser = await db.user(ctx.from.id);
    const language = updatedUser.language;
    await ctx.answerCallbackQuery({ text: translate(language, updatedUser.notifications ? "notificationsEnabled" : "notificationsDisabled") });
    await editOrReply(ctx, await tr(ctx.from.id, "settingsTitle"), settingsKeyboard(language, updatedUser));
  });

  bot.callbackQuery(/^phone:unbind$/, async (ctx) => {
    await db.unbindVerifiedPhone(ctx.from.id);
    await ctx.answerCallbackQuery({ text: translate(await languageOf(ctx.from.id), "phoneUnbound") });
    await editOrReply(ctx, await tr(ctx.from.id, "settingsTitle"), settingsKeyboard(await languageOf(ctx.from.id), await db.user(ctx.from.id)));
  });

  bot.on("message:contact", async (ctx) => {
    const language = await languageOf(ctx.from.id);
    try {
      if (ctx.message.contact.user_id !== ctx.from.id) throw new Error("errorContactNotOwn");
      const bound = await db.bindVerifiedPhone(ctx.from.id, ctx.chat.id, ctx.message.contact.phone_number);
      await ctx.reply(await tr(ctx.from.id, "phoneBound", { phone: escapeHTML(bound.phone) }), { parse_mode: "HTML", reply_markup: { remove_keyboard: true } });
    } catch (error) { await ctx.reply(translateError(language, error), { reply_markup: { remove_keyboard: true } }); }
  });

  bot.catch(async ({ error, ctx }) => {
    console.error(`Bot update failed`, error);
    if (ctx.from && ctx.chat) await ctx.reply(await tr(ctx.from.id, "genericError")).catch(() => {});
  });

  return bot;
}