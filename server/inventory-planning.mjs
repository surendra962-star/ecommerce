export function inventoryPlan(db, timestamp, lowStockThreshold = 5) {
  const cutoff = new Date(new Date(timestamp).getTime() - 30 * 86400000).toISOString();
  const rows = db.prepare(`
    WITH variant_stock AS (
      SELECT product_id, COUNT(*) AS options, SUM(stock_quantity) AS stock
      FROM product_variants GROUP BY product_id
    ), demand AS (
      SELECT oi.product_id, SUM(oi.quantity) AS units
      FROM order_items oi JOIN orders o ON o.id = oi.order_id
      WHERE o.status = 'delivered' AND o.created_at >= ? AND o.created_at <= ?
      GROUP BY oi.product_id
    )
    SELECT p.id, p.name, p.category, COALESCE(v.options, 0) AS options,
      CASE WHEN v.options > 0 THEN v.stock ELSE p.stock_quantity END AS stock,
      COALESCE(d.units, 0) AS units
    FROM products p LEFT JOIN variant_stock v ON v.product_id = p.id
      LEFT JOIN demand d ON d.product_id = p.id
    WHERE p.publication_status = 'published'
    ORDER BY p.name COLLATE NOCASE
  `).all(cutoff, timestamp);
  const threshold = Math.max(0, Number(lowStockThreshold) || 0);
  return rows.map((r) => {
    // Fourteen days of recent demand plus the store's low-stock buffer.
    const target = Math.max(threshold, Math.ceil(r.units * 14 / 30) + threshold);
    return { id: r.id, name: r.name, category: r.category, stock: r.stock, units30Days: r.units,
      target, suggested: Math.max(0, target - r.stock), hasVariants: r.options > 0 };
  }).filter((r) => r.suggested > 0)
    .sort((a, b) => b.suggested - a.suggested || a.name.localeCompare(b.name));
}
