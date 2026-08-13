import pg from 'pg';

export class BotDatabase {
  constructor(dbUrl) {
    this.pool = new pg.Pool({ connectionString: dbUrl });
  }

  async close() { await this.pool.end(); }

  // Settings Management
  async getSetting(key, fallback = "") {
    const res = await this.pool.query('SELECT value FROM settings WHERE key = $1', [key]);
    return res.rows[0]?.value ?? fallback;
  }

  async setSetting(key, value) {
    await this.pool.query(`
      INSERT INTO settings(key, value) VALUES($1, $2)
      ON CONFLICT(key) DO UPDATE SET value = EXCLUDED.value
    `, [key, String(value)]);
  }

  async getStarsRate() {
    const val = Number(await this.getSetting("stars_rate", "2"));
    return isNaN(val) || val <= 0 ? 2 : val;
  }

  async getReferralBonus() {
    const val = Number(await this.getSetting("referral_bonus", "100"));
    return isNaN(val) || val < 0 ? 100 : val;
  }

  async upsertUser(from, chatID, language = "ru", referrerID = 0) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const res = await client.query('SELECT telegram_id, referred_by FROM users WHERE telegram_id = $1', [from.id]);
      const existing = res.rows[0];

      await client.query(`
        INSERT INTO users(telegram_id, chat_id, username, first_name, language)
        VALUES($1, $2, $3, $4, $5)
        ON CONFLICT(telegram_id) DO UPDATE SET chat_id = EXCLUDED.chat_id, username = EXCLUDED.username, first_name = EXCLUDED.first_name, updated_at = CURRENT_TIMESTAMP
      `, [from.id, chatID, from.username ?? "", from.first_name ?? "", language]);

      if (!existing && referrerID > 0 && referrerID !== from.id) {
        const referrerRes = await client.query('SELECT telegram_id FROM users WHERE telegram_id = $1', [referrerID]);
        if (referrerRes.rowCount > 0) {
          const referralBonus = await this.getReferralBonus();
          await client.query('UPDATE users SET referred_by = $1 WHERE telegram_id = $2 AND referred_by IS NULL', [referrerID, from.id]);
          await client.query('UPDATE users SET referral_count = referral_count + 1, balance = balance + $1, updated_at = CURRENT_TIMESTAMP WHERE telegram_id = $2', [referralBonus, referrerID]);
        }
      }
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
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

  async setPending(id, kind, payload = {}) {
    await this.pool.query(`
      INSERT INTO pending(telegram_id, kind, payload) VALUES($1, $2, $3)
      ON CONFLICT(telegram_id) DO UPDATE SET kind = EXCLUDED.kind, payload = EXCLUDED.payload, updated_at = CURRENT_TIMESTAMP
    `, [id, kind, JSON.stringify(payload)]);
  }

  async pending(id) {
    const res = await this.pool.query('SELECT kind, payload FROM pending WHERE telegram_id = $1', [id]);
    return res.rows[0] ?? null;
  }

  async clearPending(id) {
    await this.pool.query('DELETE FROM pending WHERE telegram_id = $1', [id]);
  }

  async claimPromo(code, telegramId) {
    const cleanCode = code.trim().toLowerCase();
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const promoRes = await client.query('SELECT * FROM promos WHERE code = $1 FOR UPDATE', [cleanCode]);
      const promo = promoRes.rows[0];
      
      if (!promo || !promo.active) throw new Error("errorCampaignUnavailable");
      if (promo.max_acts > 0 && promo.activations >= promo.max_acts) throw new Error("errorCampaignLimit");
      
      const claimRes = await client.query('SELECT 1 FROM promo_claims WHERE code = $1 AND telegram_id = $2', [cleanCode, telegramId]);
      if (claimRes.rowCount > 0) throw new Error("errorAlreadyClaimed");

      await client.query('INSERT INTO promo_claims(code, telegram_id) VALUES($1, $2)', [cleanCode, telegramId]);
      await client.query('UPDATE promos SET activations = activations + 1, active = ($1 <= 0 OR activations + 1 < $1) WHERE code = $2', [promo.max_acts, cleanCode]);
      await client.query('COMMIT');
      return { amount: promo.amount };
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  async addBalance(telegramId, amount) {
    await this.pool.query('UPDATE users SET balance = balance + $1, updated_at = CURRENT_TIMESTAMP WHERE telegram_id = $2', [amount, telegramId]);
  }

  async createInvoice(orderId, telegramId, provider, amount) {
    await this.pool.query('INSERT INTO invoices(order_id, telegram_id, provider, amount) VALUES($1, $2, $3, $4)', [orderId, telegramId, provider, amount]);
  }

  async updateInvoiceStatus(orderId, status, providerInvoiceId = null) {
    const query = providerInvoiceId 
      ? 'UPDATE invoices SET status = $1, provider_invoice_id = $2, paid_at = CURRENT_TIMESTAMP WHERE order_id = $3 RETURNING *'
      : 'UPDATE invoices SET status = $1 WHERE order_id = $2 RETURNING *';
    const params = providerInvoiceId ? [status, providerInvoiceId, orderId] : [status, orderId];
    const res = await this.pool.query(query, params);
    return res.rows[0];
  }

  async getInvoice(orderId) {
    const res = await this.pool.query('SELECT * FROM invoices WHERE order_id = $1', [orderId]);
    return res.rows[0] ?? null;
  }
}