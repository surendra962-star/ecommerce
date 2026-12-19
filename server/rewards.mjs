export function ensureRewardsSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS reward_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL REFERENCES users(id),
      points INTEGER NOT NULL, event_key TEXT NOT NULL UNIQUE, description TEXT NOT NULL, created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS reward_vouchers (
      code TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id), kind TEXT NOT NULL,
      value_minor INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
    );
  `);
}

function issueCoupon(db, { code, type, value, minimum = 0, maxUses = null, expires = null, timestamp }) {
  db.prepare(`INSERT INTO coupons(id, code, discount_type, discount_value, minimum_subtotal_minor,
    max_redemptions, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(code.slice(0, 2) + code.slice(-22), code, type, value, minimum, maxUses, expires, timestamp);
}

export function referralError(db, code, userId) {
  if (!code) return "";
  const referral = db.prepare("SELECT user_id FROM reward_vouchers WHERE code = ? COLLATE NOCASE AND kind = 'referral'").get(code);
  if (!referral) return "";
  if (!userId) return "Sign in to use a referral code.";
  if (referral.user_id === userId) return "You cannot use your own referral code.";
  const prior = db.prepare("SELECT 1 FROM orders WHERE user_id = ? AND status != 'cancelled' LIMIT 1").get(userId);
  return prior ? "Referral codes are for a customer's first order." : "";
}

export function awardCollectedOrder(db, order, timestamp) {
  const customer = db.prepare("SELECT id, is_guest FROM users WHERE id = ?").get(order.user);
  if (!customer || customer.is_guest) return;
  const points = Math.floor(order.totalMinor / 1000);
  if (points > 0) db.prepare(`INSERT OR IGNORE INTO reward_ledger(user_id, points, event_key, description, created_at)
    VALUES (?, ?, ?, ?, ?)`).run(customer.id, points, `earn:${order.id}`, `Cash collected for ${order.orderNumber}`, timestamp);
  const referral = db.prepare("SELECT user_id FROM reward_vouchers WHERE code = ? COLLATE NOCASE AND kind = 'referral'").get(order.couponCode || "");
  if (referral && referral.user_id !== customer.id) {
    db.prepare(`INSERT OR IGNORE INTO reward_ledger(user_id, points, event_key, description, created_at)
      VALUES (?, 100, ?, ?, ?)`).run(referral.user_id, `referral:${order.id}`, `Referral order ${order.orderNumber}`, timestamp);
  }
}

export function registerRewards(app, { db, now, newId, requireAuth }) {
  const balance = (id) => db.prepare("SELECT COALESCE(SUM(points), 0) AS points FROM reward_ledger WHERE user_id = ?").get(id).points;
  app.get("/api/customer/rewards", requireAuth, (request, response) => {
    const vouchers = db.prepare(`
      SELECT v.code, v.kind, v.value_minor AS valueMinor, c.active, c.redemption_count AS uses, c.expires_at AS expiresAt
      FROM reward_vouchers v JOIN coupons c ON c.code = v.code WHERE v.user_id = ? ORDER BY v.created_at DESC
    `).all(request.user.id);
    const history = db.prepare("SELECT points, description, created_at AS createdAt FROM reward_ledger WHERE user_id = ? ORDER BY id DESC LIMIT 100").all(request.user.id);
    response.json({ points: balance(request.user.id), vouchers, history });
  });
  app.post("/api/customer/rewards/referral", requireAuth, (request, response) => {
    const existing = db.prepare("SELECT code FROM reward_vouchers WHERE user_id = ? AND kind = 'referral'").get(request.user.id);
    if (existing) return response.json(existing);
    const code = `FRIEND-${newId().toUpperCase()}`;
    const timestamp = now();
    db.transaction(() => {
      issueCoupon(db, { code, type: "percent", value: 5, timestamp });
      db.prepare("INSERT INTO reward_vouchers(code, user_id, kind, created_at) VALUES (?, ?, 'referral', ?)").run(code, request.user.id, timestamp);
    })();
    response.status(201).json({ code });
  });
  app.post("/api/customer/rewards/redeem", requireAuth, (request, response) => {
    const code = `REWARD-${newId().toUpperCase()}`;
    const timestamp = now();
    const redeemed = db.transaction(() => {
      if (balance(request.user.id) < 100) return false;
      db.prepare("INSERT INTO reward_ledger(user_id, points, event_key, description, created_at) VALUES (?, -100, ?, 'Reward voucher redeemed', ?)")
        .run(request.user.id, code, timestamp);
      issueCoupon(db, { code, type: "fixed", value: 1000, minimum: 1000, maxUses: 1, timestamp });
      db.prepare("INSERT INTO reward_vouchers(code, user_id, kind, value_minor, created_at) VALUES (?, ?, 'reward', 1000, ?)")
        .run(code, request.user.id, timestamp);
      return true;
    }).immediate();
    if (!redeemed) return response.status(409).json({ message: "You need 100 points for a ₹10 reward." });
    response.status(201).json({ code });
  });
  app.post("/api/admin/gift-cards", (request, response) => {
    const valueMinor = Number(request.body.valueMinor);
    if (!Number.isSafeInteger(valueMinor) || valueMinor < 100 || valueMinor > 10000000) {
      return response.status(400).json({ message: "Enter a gift voucher value between ₹1 and ₹100,000." });
    }
    const code = `GIFT-${newId().toUpperCase()}`;
    const timestamp = now();
    db.transaction(() => {
      issueCoupon(db, { code, type: "fixed", value: valueMinor, minimum: valueMinor, maxUses: 1, timestamp });
      db.prepare("INSERT INTO reward_vouchers(code, kind, value_minor, created_at) VALUES (?, 'gift', ?, ?)").run(code, valueMinor, timestamp);
    })();
    response.status(201).json({ code, valueMinor });
  });
  app.get("/api/admin/gift-cards", (_request, response) => {
    response.json({ cards: db.prepare(`SELECT v.code, v.value_minor AS valueMinor, v.created_at AS createdAt, c.redemption_count AS uses
      FROM reward_vouchers v JOIN coupons c ON c.code = v.code WHERE v.kind = 'gift' ORDER BY v.created_at DESC`).all() });
  });
}

export function reverseOrderRewards(db, orderId, timestamp) {
  const earned = db.prepare("SELECT user_id, points, event_key FROM reward_ledger WHERE event_key IN (?, ?)").all(`earn:${orderId}`, `referral:${orderId}`);
  const insert = db.prepare("INSERT OR IGNORE INTO reward_ledger(user_id, points, event_key, description, created_at) VALUES (?, ?, ?, 'Order refund adjustment', ?)");
  for (const entry of earned) insert.run(entry.user_id, -entry.points, `reverse:${entry.event_key}`, timestamp);
}
