CREATE TABLE users (
  telegram_id BIGINT PRIMARY KEY,
  chat_id BIGINT NOT NULL,
  username TEXT NOT NULL DEFAULT '',
  first_name TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT 'ru',
  notifications INTEGER NOT NULL DEFAULT 1,
  balance NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  referred_by BIGINT REFERENCES users(telegram_id),
  referral_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE verified_phones (
  phone TEXT PRIMARY KEY,
  telegram_id BIGINT NOT NULL UNIQUE REFERENCES users(telegram_id),
  chat_id BIGINT NOT NULL,
  verified_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE pending (
  telegram_id BIGINT PRIMARY KEY,
  kind TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}',
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE promos (
  code TEXT PRIMARY KEY,
  amount NUMERIC(10,2) NOT NULL,
  max_acts INTEGER NOT NULL,
  activations INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE promo_claims (
  code TEXT NOT NULL REFERENCES promos(code),
  telegram_id BIGINT NOT NULL,
  claimed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(code, telegram_id)
);

CREATE TABLE invoices (
  order_id TEXT PRIMARY KEY,
  telegram_id BIGINT NOT NULL REFERENCES users(telegram_id),
  provider TEXT NOT NULL,
  amount NUMERIC(10,2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  provider_invoice_id TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  paid_at TIMESTAMP WITH TIME ZONE
);

-- Initial settings seeded into PostgreSQL
INSERT INTO settings (key, value) VALUES 
  ('referral_bonus', '100'),
  ('stars_rate', '2')
ON CONFLICT (key) DO NOTHING;