import pg from 'pg';

export class BotDatabase {
  constructor(dbUrl) {
    this.pool = new pg.Pool({ connectionString: dbUrl });
  }

  async close() { await this.pool.end(); }

  async upsertUser(from, chatID, language = "ru") {
    const client = await this.pool.connect();
    try {
      await client.query(`
        INSERT INTO users(telegram_id, chat_id, username, first_name, language)
        VALUES($1, $2, $3, $4, $5)
        ON CONFLICT(telegram_id) DO UPDATE SET chat_id = EXCLUDED.chat_id, username = EXCLUDED.username, first_name = EXCLUDED.first_name, updated_at = CURRENT_TIMESTAMP
      `, [from.id, chatID, from.username ?? "", from.first_name ?? "", language]);
    } finally {
      client.release();
    }
  }

  async user(id) {
    const res = await this.pool.query('SELECT * FROM users WHERE telegram_id = $1', [id]);
    return res.rows[0] ?? null;
  }

  async setLanguage(id, language) {
    await this.pool.query('UPDATE users SET language = $1, updated_at = CURRENT_TIMESTAMP WHERE telegram_id = $2', [language, id]);
  }

  async toggleNotifications(id) {
    const res = await this.pool.query('UPDATE users SET notifications = 1 - notifications, updated_at = CURRENT_TIMESTAMP WHERE telegram_id = $1 RETURNING notifications', [id]);
    return Boolean(res.rows[0]?.notifications);
  }

  async verifiedPhone(telegramID) {
    const res = await this.pool.query('SELECT * FROM verified_phones WHERE telegram_id = $1', [telegramID]);
    return res.rows[0] ?? null;
  }

  async bindVerifiedPhone(telegramID, chatID, phone) {
    const formatted = String(phone).replace(/[\s()\-]/g, "");
    await this.pool.query(`
      INSERT INTO verified_phones(phone, telegram_id, chat_id) VALUES($1, $2, $3)
      ON CONFLICT(telegram_id) DO UPDATE SET phone = EXCLUDED.phone, chat_id = EXCLUDED.chat_id, verified_at = CURRENT_TIMESTAMP
    `, [formatted.startsWith("+") ? formatted : `+${formatted}`, telegramID, chatID]);
    return await this.verifiedPhone(telegramID);
  }

  async unbindVerifiedPhone(telegramID) {
    const res = await this.pool.query('DELETE FROM verified_phones WHERE telegram_id = $1', [telegramID]);
    return res.rowCount > 0;
  }
}