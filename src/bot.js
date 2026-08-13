import { Bot, GrammyError, HttpError, InlineKeyboard, Keyboard } from "grammy";
import { normalizeLanguage, translate, translateError } from "./i18n.js";
import { createProxyAgent } from "./proxy.js";
import { StarsService } from "./payment/stars.js";

function escapeHTML(value) { return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;"); }
function initialLanguage(from, fallback) { return normalizeLanguage(from?.language_code, fallback); }
function isAdmin(config, id) { return config.adminIDs.has(id); }

export function commandList(language) {
  return [
    { command: "start", description: translate(language, "commandStart") },
    { command: "phone", description: translate(language, "buttonPhone") },
  ];
}

export function mainKeyboard(language, admin = false) {
  const kb = new InlineKeyboard()
    .text(translate(language, "buttonPhone"), "settings:phone").text(translate(language, "buttonTopup"), "shop:topup").row()
    .text(translate(language, "buttonPromo"), "menu:promo").text(translate(language, "buttonReferrals"), "menu:referrals").row()
    .text(translate(language, "buttonSupport"), "menu:support").text(translate(language, "buttonSettings"), "menu:settings");
  if (admin) kb.row().text(translate(language, "buttonAdmin"), "admin:menu");
  return kb;
}

export function backKeyboard(language, target = "menu:home") {
  return new InlineKeyboard().text(translate(language, "back"), target);
}

export function topupMethodsKeyboard(language) {
  return new InlineKeyboard()
    .text("Lava", "topup:lava").text("Platega", "topup:platega").row()
    .text("Telegram Stars", "topup:stars").row()
    .text(translate(language, "back"), "menu:home");
}

export function adminKeyboard(language) {
  return new InlineKeyboard()
    .text("Set Stars Rate", "admin:rate")
    .text("Set Ref Bonus", "admin:ref").row()
    .text(translate(language, "back"), "menu:home");
}

export function settingsKeyboard(language, user) {
  const current = normalizeLanguage(user?.language, language);
  const ru = `${current === "ru" ? "✅ " : ""}${translate(language, "languageRussian")}`;
  const en = `${current === "en" ? "✅ " : ""}${translate(language, "languageEnglish")}`;
  return new InlineKeyboard()
    .text(ru, "settings:lang:ru").text(en, "settings:lang:en").row()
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

export function createBot({ config, db, lavaService, plategaService }) {
  const bot = new Bot(config.botToken, config.telegramProxy ? { client: { baseFetchConfig: { agent: createProxyAgent(config.telegramProxy) } } } : undefined);
  const starsService = new StarsService(config, db, bot);
  const languageOf = async (id) => normalizeLanguage((await db.user(id))?.language, config.defaultLanguage);
  const tr = async (id, key, vars = {}) => translate(await languageOf(id), key, { product: escapeHTML(config.productName), ...vars });

  bot.use(async (ctx, next) => {
    const isStart = /^\/start(?:@\w+)?(?:\s|$)/i.test(ctx.message?.text ?? "");
    if (ctx.from && ctx.chat && !isStart) await db.upsertUser(ctx.from, ctx.chat.id, initialLanguage(ctx.from, config.defaultLanguage));
    await next();
  });

  bot.command(["start", "menu"], async (ctx) => {
    const referrer = Number(String(ctx.match ?? "").match(/^ref_(\d+)$/)?.[1] ?? 0);
    const existed = await db.user(ctx.from.id);
    await db.upsertUser(ctx.from, ctx.chat.id, initialLanguage(ctx.from, config.defaultLanguage), referrer);
    
    const referralApplied = !existed && referrer > 0 && (await db.user(ctx.from.id))?.referred_by == referrer;
    const lines = [await tr(ctx.from.id, "startHello")];
    if (referralApplied) lines.push(await tr(ctx.from.id, "referralAccepted"));
    
    await ctx.reply(lines.join("\n\n"), { parse_mode: "HTML", reply_markup: mainKeyboard(await languageOf(ctx.from.id), isAdmin(config, ctx.from.id)) });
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

    if (page === "home") return editOrReply(ctx, await tr(ctx.from.id, "menuTitle"), mainKeyboard(language, isAdmin(config, ctx.from.id)));
    if (page === "promo") {
      await db.setPending(ctx.from.id, "promo_entry");
      return editOrReply(ctx, await tr(ctx.from.id, "promoPrompt"), backKeyboard(language));
    }
    if (page === "referrals") {
      const link = `https://t.me/${bot.botInfo?.username}?start=ref_${ctx.from.id}`;
      const refBonus = await db.getReferralBonus();
      return editOrReply(ctx, `${await tr(ctx.from.id, "referralsTitle")}\n\n${await tr(ctx.from.id, "invited", { count: user.referral_count })}\n${await tr(ctx.from.id, "referralBonus", { amount: refBonus })}\n\n<code>${link}</code>`, backKeyboard(language));
    }
    if (page === "support") {
      await db.setPending(ctx.from.id, "support");
      return editOrReply(ctx, await tr(ctx.from.id, "supportPrompt"), backKeyboard(language));
    }
    if (page === "settings") return editOrReply(ctx, await tr(ctx.from.id, "settingsTitle"), settingsKeyboard(language, user));
  });

  bot.callbackQuery(/^admin:(menu|rate|ref)$/, async (ctx) => {
    if (!isAdmin(config, ctx.from.id)) return;
    await ctx.answerCallbackQuery();
    const action = ctx.match[1];
    const language = await languageOf(ctx.from.id);

    if (action === "menu") return editOrReply(ctx, "🛡 <b>Admin Panel</b>", adminKeyboard(language));
    if (action === "rate") {
      await db.setPending(ctx.from.id, "admin_rate");
      return editOrReply(ctx, "Enter new Stars Rate (RUB per 1 Star):", backKeyboard(language, "admin:menu"));
    }
    if (action === "ref") {
      await db.setPending(ctx.from.id, "admin_ref");
      return editOrReply(ctx, "Enter new Referral Bonus amount in RUB:", backKeyboard(language, "admin:menu"));
    }
  });

  bot.callbackQuery(/^shop:topup$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await editOrReply(ctx, "Select payment method:", topupMethodsKeyboard(await languageOf(ctx.from.id)));
  });

  bot.callbackQuery(/^topup:(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await db.setPending(ctx.from.id, "topup_amount", { provider: ctx.match[1] });
    await editOrReply(ctx, await tr(ctx.from.id, "topupPrompt"), backKeyboard(await languageOf(ctx.from.id), "shop:topup"));
  });

  bot.callbackQuery(/^settings:phone$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const bound = await db.verifiedPhone(ctx.from.id);
    const language = await languageOf(ctx.from.id);
    if (!bound) return ctx.reply(`${await tr(ctx.from.id, "phoneTitle")}\n\n${await tr(ctx.from.id, "phoneIntro")}`, { parse_mode: "HTML", reply_markup: phoneShareKeyboard(language) });
    const kb = new InlineKeyboard().text(await tr(ctx.from.id, "phoneUnbindButton"), "phone:unbind").row().text(await tr(ctx.from.id, "back"), "menu:home");
    await editOrReply(ctx, `${await tr(ctx.from.id, "phoneTitle")}\n\n${await tr(ctx.from.id, "phoneStatus", { phone: escapeHTML(bound.phone) })}`, kb);
  });

  bot.callbackQuery(/^settings:lang:(ru|en)$/, async (ctx) => {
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

  bot.on("pre_checkout_query", async (ctx) => {
    const [scope] = String(ctx.preCheckoutQuery.invoice_payload).split("|");
    if (scope === "stars" && ctx.preCheckoutQuery.currency === "XTR") {
      await ctx.answerPreCheckoutQuery(true);
    } else {
      await ctx.answerPreCheckoutQuery(false, { error_message: "Invalid transaction" });
    }
  });

  bot.on("message:successful_payment", async (ctx) => {
    const payload = ctx.message.successful_payment.invoice_payload;
    const [scope, orderId, amount] = String(payload).split("|");
    
    if (scope === "stars") {
      await db.updateInvoiceStatus(orderId, "success", ctx.message.successful_payment.telegram_payment_charge_id);
      await db.addBalance(ctx.from.id, parseFloat(amount));
      await ctx.reply(await tr(ctx.from.id, "paymentReceived", { amount }));
    }
  });

  bot.on("message:text", async (ctx) => {
    if (ctx.message.text.startsWith("/")) return;
    const pending = await db.pending(ctx.from.id);
    if (!pending) return;
    const input = ctx.message.text.trim();

    try {
      if (pending.kind === "admin_rate" && isAdmin(config, ctx.from.id)) {
        const rate = parseFloat(input);
        if (isNaN(rate) || rate <= 0) throw new Error("errorInvalidAmount");
        await db.setSetting("stars_rate", rate);
        await db.clearPending(ctx.from.id);
        return ctx.reply(`✅ Stars Rate set to ${rate} RUB per Star.`);
      }

      if (pending.kind === "admin_ref" && isAdmin(config, ctx.from.id)) {
        const bonus = parseFloat(input);
        if (isNaN(bonus) || bonus < 0) throw new Error("errorInvalidAmount");
        await db.setSetting("referral_bonus", bonus);
        await db.clearPending(ctx.from.id);
        return ctx.reply(`✅ Referral Bonus set to ${bonus} RUB.`);
      }

      if (pending.kind === "support") {
        await db.clearPending(ctx.from.id);
        const name = [ctx.from.first_name, ctx.from.last_name].filter(Boolean).join(" ");
        for (const adminId of config.adminIDs) {
          await bot.api.sendMessage(
            adminId,
            `${await tr(adminId, "supportOwnerTicket")}\n${await tr(adminId, "supportOwnerFrom", { name: escapeHTML(name), id: ctx.from.id, text: escapeHTML(input) })}`,
            { parse_mode: "HTML" }
          ).catch(() => {});
        }
        return ctx.reply(await tr(ctx.from.id, "supportTicketSent"));
      }

      if (pending.kind === "promo_entry") {
        const promo = await db.claimPromo(input, ctx.from.id);
        await db.addBalance(ctx.from.id, promo.amount);
        await db.clearPending(ctx.from.id);
        return ctx.reply(await tr(ctx.from.id, "promoGranted", { amount: promo.amount }));
      }

      if (pending.kind === "topup_amount") {
        const amount = parseFloat(input);
        if (isNaN(amount) || amount <= 0) throw new Error("errorInvalidAmount");
        
        await db.clearPending(ctx.from.id);
        const orderId = `topup_${ctx.from.id}_${Date.now()}`;
        await db.createInvoice(orderId, ctx.from.id, pending.payload.provider, amount);

        if (pending.payload.provider === "stars") {
          return await starsService.sendStarsInvoice(ctx, amount, orderId);
        }

        let invoiceUrl;
        if (pending.payload.provider === "lava") {
          const invoice = await lavaService.createInvoice(amount, orderId);
          invoiceUrl = invoice.data?.url || invoice.url;
        } else if (pending.payload.provider === "platega") {
          const invoice = await plategaService.createPayment(amount, orderId);
          invoiceUrl = invoice.redirectUrl;
        }

        const kb = new InlineKeyboard().url(await tr(ctx.from.id, "payButton"), invoiceUrl);
        return ctx.reply(await tr(ctx.from.id, "invoiceCreated", { amount }), { parse_mode: "HTML", reply_markup: kb });
      }
    } catch (error) { await ctx.reply(translateError(await languageOf(ctx.from.id), error)); }
  });

  bot.catch(async ({ error, ctx }) => {
    console.error(`Bot update failed`, error);
    if (ctx.from && ctx.chat) await ctx.reply(await tr(ctx.from.id, "genericError")).catch(() => {});
  });

  return bot;
}