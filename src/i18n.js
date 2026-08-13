export const supportedLanguages = Object.freeze(["ru", "en"]);

export const messages = Object.freeze({
  ru: Object.freeze({
    back: "‹ Назад",
    genericError: "⚠️ Произошла ошибка. Попробуйте ещё раз.",
    languageChanged: "🌐 Язык переключён на русский.",
    startHello: "👋 <b>Добро пожаловать!</b>\n\nЗдесь можно пополнить баланс, привязать свой номер Telegram и использовать промокоды.",
    menuTitle: "🏠 <b>Главное меню</b>",
    buttonPhone: "📲 Мой номер",
    buttonTopup: "💰 Пополнить",
    buttonPromo: "🎟 Промокод",
    buttonReferrals: "👥 Рефералы",
    buttonSupport: "💬 Поддержка",
    buttonSettings: "⚙️ Настройки",
    buttonAdmin: "🛡 Админ-панель",
    topupPrompt: "Введите сумму пополнения в рублях (RUB):",
    invoiceCreated: "🧾 <b>Счёт создан</b>\nСумма: {amount} RUB.\nОплатите по кнопке ниже:",
    payButton: "💳 Оплатить",
    promoPrompt: "Отправьте промокод в чат:",
    promoGranted: "✅ Промокод активирован! Начислено: {amount} руб.",
    referralsTitle: "👥 <b>Реферальная система</b>",
    invited: "Приглашено: <b>{count}</b>",
    referralBonus: "Бонус за приглашение: <b>{amount} руб.</b>",
    supportPrompt: "💬 Отправьте одним сообщением ваш вопрос для поддержки:",
    supportTicketSent: "✅ Ваше сообщение отправлено поддержке.",
    supportOwnerTicket: "💬 <b>Новое обращение в поддержку!</b>",
    supportOwnerFrom: "От: {name} (<code>{id}</code>)\n\n{text}",
    settingsTitle: "⚙️ <b>Настройки</b>",
    languageRussian: "🌐 Русский",
    languageEnglish: "🌐 Английский",
    notificationsOn: "🔔 Уведомления: вкл",
    notificationsOff: "🔕 Уведомления: выкл",
    notificationsEnabled: "Уведомления включены",
    notificationsDisabled: "Уведомления выключены",
    phoneTitle: "📲 <b>Мой номер Telegram</b>",
    phoneIntro: "Поделитесь своим настоящим номером Telegram, и коды входа будут приходить сюда автоматически.",
    phoneShareButton: "📲 Отправить мой номер",
    phoneCancelButton: "✖️ Отмена",
    phoneBound: "✅ Номер привязан: <code>{phone}</code>",
    phoneStatus: "Ваш привязанный номер: <code>{phone}</code>",
    phoneUnbindButton: "🚫 Отвязать номер",
    phoneUnbound: "✅ Номер отвязан.",
    paymentReceived: "✅ Оплата получена! Баланс пополнен на {amount} RUB.",
    errorInvalidAmount: "Укажите корректную положительную сумму.",
    errorCampaignUnavailable: "Промокод не найден или недоступен.",
    errorCampaignLimit: "Лимит активаций промокода исчерпан.",
    errorAlreadyClaimed: "Вы уже активировали этот промокод.",
    errorContactNotOwn: "Отправьте свой номер кнопкой ниже: пересланный контакт не подходит.",
    commandStart: "Главное меню",
  }),
  en: Object.freeze({
    back: "‹ Back",
    genericError: "⚠️ An error occurred. Please try again.",
    languageChanged: "🌐 Language switched to English.",
    startHello: "👋 <b>Welcome!</b>\n\nTop up your balance, link your Telegram number, and use promo codes.",
    menuTitle: "🏠 <b>Main menu</b>",
    buttonPhone: "📲 My number",
    buttonTopup: "💰 Top Up",
    buttonPromo: "🎟 Promo Code",
    buttonReferrals: "👥 Referrals",
    buttonSupport: "💬 Support",
    buttonSettings: "⚙️ Settings",
    buttonAdmin: "🛡 Admin panel",
    topupPrompt: "Enter top up amount in rubles (RUB):",
    invoiceCreated: "🧾 <b>Invoice Created</b>\nAmount: {amount} RUB.\nClick below to pay:",
    payButton: "💳 Pay Now",
    promoPrompt: "Send your promo code in chat:",
    promoGranted: "✅ Promo code activated! Granted: {amount} RUB.",
    referralsTitle: "👥 <b>Referral program</b>",
    invited: "Invited: <b>{count}</b>",
    referralBonus: "Bonus per referral: <b>{amount} RUB</b>",
    supportPrompt: "💬 Send your question for support in one message:",
    supportTicketSent: "✅ Your message has been sent to support.",
    supportOwnerTicket: "💬 <b>New support request!</b>",
    supportOwnerFrom: "From: {name} (<code>{id}</code>)\n\n{text}",
    settingsTitle: "⚙️ <b>Settings</b>",
    languageRussian: "🌐 Russian",
    languageEnglish: "🌐 English",
    notificationsOn: "🔔 Notifications: on",
    notificationsOff: "🔕 Notifications: off",
    notificationsEnabled: "Notifications enabled",
    notificationsDisabled: "Notifications disabled",
    phoneTitle: "📲 <b>My Telegram number</b>",
    phoneIntro: "Share your real Telegram number to receive login codes automatically.",
    phoneShareButton: "📲 Send my number",
    phoneCancelButton: "✖️ Cancel",
    phoneBound: "✅ Number linked: <code>{phone}</code>",
    phoneStatus: "Your linked number: <code>{phone}</code>",
    phoneUnbindButton: "🚫 Unlink number",
    phoneUnbound: "✅ Number unlinked.",
    paymentReceived: "✅ Payment received! Balance topped up by {amount} RUB.",
    errorInvalidAmount: "Please enter a valid positive amount.",
    errorCampaignUnavailable: "Promo code not found or unavailable.",
    errorCampaignLimit: "Promo code activation limit reached.",
    errorAlreadyClaimed: "You have already claimed this promo code.",
    errorContactNotOwn: "Please send your own contact using the button below.",
    commandStart: "Main menu",
  }),
});

export function normalizeLanguage(value, fallback = "ru") {
  const language = String(value ?? "").toLowerCase();
  if (language.startsWith("ru")) return "ru";
  if (language.startsWith("en")) return "en";
  return supportedLanguages.includes(fallback) ? fallback : "ru";
}

export function translate(language, key, variables = {}) {
  const normalized = normalizeLanguage(language);
  const template = messages[normalized][key] ?? messages.en[key];
  if (template === undefined) throw new Error(`missing translation: ${key}`);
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