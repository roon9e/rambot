export const supportedLanguages = Object.freeze(["ru", "en"]);

export const messages = Object.freeze({
  ru: Object.freeze({
    back: "‹ Назад",
    genericError: "⚠️ Ошибка. Попробуйте ещё раз.",
    languageChanged: "Язык изменен.",
    startHello: "👋 <b>Добро пожаловать!</b>\n\nЗдесь можно пополнить баланс, привязать свой номер и использовать промокоды.",
    menuTitle: "🏠 <b>Главное меню</b>",
    buttonPhone: "📲 Мой номер",
    buttonTopup: "💰 Пополнить",
    buttonPromo: "🎟 Промокод",
    buttonReferrals: "👥 Рефералы",
    buttonSupport: "💬 Поддержка",
    buttonSettings: "⚙️ Настройки",
    commandStart: "Главное меню",
    topupPrompt: "Введите сумму пополнения в рублях (RUB):",
    invoiceCreated: "🧾 <b>Счёт создан</b>\nСумма: {amount} RUB.\nОплатите по кнопке ниже:",
    payButton: "💳 Оплатить",
    promoPrompt: "Отправьте промокод:",
    promoGranted: "✅ Промокод активирован! Начислено: {amount} руб.",
    referralsTitle: "👥 <b>Реферальная система</b>",
    invited: "Приглашено: <b>{count}</b>",
    referralBonus: "Бонус: <b>{amount} руб.</b>",
    settingsTitle: "⚙️ <b>Настройки</b>",
    languageRussian: "🌐 Русский",
    languageEnglish: "🌐 Английский",
    phoneTitle: "📲 <b>Мой номер</b>",
    phoneIntro: "Поделитесь номером для привязки к аккаунту.",
    phoneShareButton: "📲 Отправить номер",
    phoneCancelButton: "✖️ Отмена",
    phoneBound: "✅ Номер привязан: <code>{phone}</code>",
    phoneStatus: "Ваш номер: <code>{phone}</code>",
    phoneUnbindButton: "🚫 Отвязать",
    phoneUnbound: "✅ Отвязано.",
    paymentReceived: "✅ Оплата получена! Баланс пополнен на {amount} RUB.",
    errorInvalidAmount: "Укажите корректную сумму.",
    errorCampaignUnavailable: "Промокод не найден.",
    errorCampaignLimit: "Лимит активаций исчерпан.",
    errorAlreadyClaimed: "Уже активирован.",
    errorContactNotOwn: "Чужой контакт не подходит.",
  }),
  en: Object.freeze({
    back: "‹ Back",
    genericError: "⚠️ Error. Try again.",
    languageChanged: "Language switched.",
    startHello: "👋 <b>Welcome!</b>\n\nTop up your balance, link your number and use promo codes.",
    menuTitle: "🏠 <b>Main menu</b>",
    buttonPhone: "📲 My number",
    buttonTopup: "💰 Top Up",
    buttonPromo: "🎟 Promo Code",
    buttonReferrals: "👥 Referrals",
    buttonSupport: "💬 Support",
    buttonSettings: "⚙️ Settings",
    commandStart: "Main menu",
    topupPrompt: "Enter top up amount in rubles (RUB):",
    invoiceCreated: "🧾 <b>Invoice Created</b>\nAmount: {amount} RUB.\nClick below to pay:",
    payButton: "💳 Pay Now",
    promoPrompt: "Send promo code:",
    promoGranted: "✅ Activated! Granted: {amount} RUB.",
    referralsTitle: "👥 <b>Referrals</b>",
    invited: "Invited: <b>{count}</b>",
    referralBonus: "Bonus: <b>{amount} RUB</b>",
    settingsTitle: "⚙️ <b>Settings</b>",
    languageRussian: "🌐 Russian",
    languageEnglish: "🌐 English",
    phoneTitle: "📲 <b>My number</b>",
    phoneIntro: "Share your number to link it.",
    phoneShareButton: "📲 Send my number",
    phoneCancelButton: "✖️ Cancel",
    phoneBound: "✅ Linked: <code>{phone}</code>",
    phoneStatus: "Your number: <code>{phone}</code>",
    phoneUnbindButton: "🚫 Unlink",
    phoneUnbound: "✅ Unlinked.",
    paymentReceived: "✅ Payment received! Balance topped up by {amount} RUB.",
    errorInvalidAmount: "Valid amount required.",
    errorCampaignUnavailable: "Promo code not found.",
    errorCampaignLimit: "Limit reached.",
    errorAlreadyClaimed: "Already claimed.",
    errorContactNotOwn: "Cannot bind someone else's contact.",
  }),
});

export function normalizeLanguage(value, fallback = "ru") {
  const language = String(value ?? "").toLowerCase();
  if (language.startsWith("ru")) return "ru";
  if (language.startsWith("en")) return "en";
  return supportedLanguages.includes(fallback) ? fallback : "ru";
}

export function translate(language, key, variables = {}) {
  const template = messages[normalizeLanguage(language)][key] ?? messages.en[key];
  if (!template) throw new Error(`missing translation: ${key}`);
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name) => variables[name] === undefined ? match : String(variables[name]));
}

const errorTranslations = Object.freeze([
  [/campaign is unavailable/i, "errorCampaignUnavailable"],
  [/campaign limit/i, "errorCampaignLimit"],
  [/already claimed/i, "errorAlreadyClaimed"],
  [/contact does not belong/i, "errorContactNotOwn"],
  [/invalid amount/i, "errorInvalidAmount"],
]);

export function translateError(language, error) {
  const detail = String(error?.message ?? error ?? "");
  const match = errorTranslations.find(([pattern]) => pattern.test(detail));
  return translate(language, match?.[1] ?? "genericError");
}