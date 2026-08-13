import db from './db.js';

export async function handleGramsrvWebhook(req, res) {
  try {
    const { phone, code, secret } = req.body;

    // Optional secret token verification
    if (secret !== process.env.GRAMSRV_WEBHOOK_SECRET) {
      console.warn('[Gramsrv] Unauthorized webhook attempt');
      return res.status(401).json({ error: 'Unauthorized' });
    }

    console.log(`[Gramsrv Webhook] Code received for phone: ${phone}`);

    // Lookup user bound to phone
    const user = db.prepare('SELECT telegram_id FROM users WHERE phone = ?').get(phone);

    if (user) {
      // Forward code to user
      await req.app.get('bot').api.sendMessage(
        user.telegram_id,
        `🔐 **Your Verification Code:** \`${code}\``,
        { parse_mode: 'Markdown' }
      );
      return res.status(200).json({ status: 'ok' });
    } else {
      console.warn(`[Gramsrv Webhook] Phone ${phone} not associated with any bot user.`);
      return res.status(404).json({ error: 'User not found' });
    }
  } catch (error) {
    console.error('[Gramsrv Webhook Error]:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}