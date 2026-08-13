export const supportedLanguages = Object.freeze(["ru", "en", "cn"]);

export const messages = Object.freeze({
  ru: Object.freeze({
    back: "‹ Назад",
    genericError: "⚠️ Произошла ошибка. Попробуйте ещё раз.",
    languageChanged: "🌐 Язык переключён на русский.",
    startHello: "👋 <b>Добро пожаловать!</b>\n\nЗдесь можно привязать свой номер Telegram и получать коды входа.",
    menuTitle: "🏠 <b>Главное меню</b>",
    buttonPhone: "📲 Мой номер",
    buttonSettings: "⚙️ Настройки",
    settingsTitle: "⚙️ <b>Настройки</b>",
    languageRussian: "🌐 Русский",
    languageEnglish: "🌐 English",
    languageChinese: "🌐 中文",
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
    errorContactNotOwn: "Отправьте свой номер кнопкой ниже: пересланный контакт не подходит.",
    commandStart: "Главное меню",
  }),
  en: Object.freeze({
    back: "‹ Back",
    genericError: "⚠️ An error occurred. Please try again.",
    languageChanged: "🌐 Language switched to English.",
    startHello: "👋 <b>Welcome!</b>\n\nLink your Telegram number here to receive login codes.",
    menuTitle: "🏠 <b>Main menu</b>",
    buttonPhone: "📲 My number",
    buttonSettings: "⚙️ Settings",
    settingsTitle: "⚙️ <b>Settings</b>",
    languageRussian: "🌐 Русский",
    languageEnglish: "🌐 English",
    languageChinese: "🌐 中文",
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
    errorContactNotOwn: "Please send your own contact using the button below.",
    commandStart: "Main menu",
  }),
  cn: Object.freeze({
    back: "‹ 返回",
    genericError: "⚠️ 发生错误。请重试。",
    languageChanged: "🌐 语言已切换为中文。",
    startHello: "👋 <b>欢迎！</b>\n\n在此绑定您的 Telegram 号码以接收登录验证码。",
    menuTitle: "🏠 <b>主菜单</b>",
    buttonPhone: "📲 我的号码",
    buttonSettings: "⚙️ 设置",
    settingsTitle: "⚙️ <b>设置</b>",
    languageRussian: "🌐 Русский",
    languageEnglish: "🌐 English",
    languageChinese: "🌐 中文",
    notificationsOn: "🔔 通知: 开启",
    notificationsOff: "🔕 通知: 关闭",
    notificationsEnabled: "通知已启用",
    notificationsDisabled: "通知已禁用",
    phoneTitle: "📲 <b>我的 Telegram 号码</b>",
    phoneIntro: "分享您真实的 Telegram 号码，验证码将自动发送到这里。",
    phoneShareButton: "📲 发送我的号码",
    phoneCancelButton: "✖️ 取消",
    phoneBound: "✅ 号码已绑定: <code>{phone}</code>",
    phoneStatus: "您绑定的号码: <code>{phone}</code>",
    phoneUnbindButton: "🚫 解绑号码",
    phoneUnbound: "✅ 号码已解绑。",
    errorContactNotOwn: "请使用下方的按钮发送您自己的联系方式。",
    commandStart: "主菜单",
  }),
});

export function normalizeLanguage(value, fallback = "ru") {
  const language = String(value ?? "").toLowerCase();
  if (language.startsWith("ru")) return "ru";
  if (language.startsWith("en")) return "en";
  if (language.startsWith("zh") || language.startsWith("cn")) return "cn";
  return supportedLanguages.includes(fallback) ? fallback : "ru";
}

export function translate(language, key, variables = {}) {
  const normalized = normalizeLanguage(language);
  const template = messages[normalized][key] ?? messages.en[key];
  if (template === undefined) throw new Error(`missing translation: ${key}`);
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name) => variables[name] === undefined ? match : String(variables[name]));
}

const errorTranslations = Object.freeze([
  [/contact does not belong/i, "errorContactNotOwn"],
]);

export function translateError(language, error) {
  const detail = String(error?.message ?? error ?? "");
  const match = errorTranslations.find(([pattern]) => pattern.test(detail));
  return translate(language, match?.[1] ?? "genericError");
}