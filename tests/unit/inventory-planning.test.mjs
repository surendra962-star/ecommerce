import { describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { inventoryPlan } from "../../server/inventory-planning.mjs";

describe("inventory planning", () => {
  it("uses delivered demand, variant stock and the configured buffer", () => {
    const db = new Database(":memory:");
    try {
      db.exec(`
        CREATE TABLE products(id TEXT, name TEXT, category TEXT, stock_quantity INTEGER, publication_status TEXT);
        CREATE TABLE product_variants(product_id TEXT, stock_quantity INTEGER);
        CREATE TABLE orders(id TEXT, status TEXT, created_at TEXT);
        CREATE TABLE order_items(product_id TEXT, order_id TEXT, quantity INTEGER);
        INSERT INTO products VALUES ('a','Cake','Cakes',100,'published'), ('b','Bread','Bread',2,'published'), ('c','Draft','Other',0,'draft');
        INSERT INTO product_variants VALUES ('a', 3), ('a', 2);
        INSERT INTO orders VALUES ('1','delivered','2026-12-10T00:00:00.000Z'), ('2','cancelled','2026-12-10T00:00:00.000Z'), ('3','delivered','2026-10-01T00:00:00.000Z');
        INSERT INTO order_items VALUES ('a','1',30), ('a','2',50), ('a','3',100);
      `);
      const plan = inventoryPlan(db, "2026-12-20T00:00:00.000Z", 5);
      expect(plan).toHaveLength(2);
      expect(plan[0]).toMatchObject({ id: "a", stock: 5, units30Days: 30, target: 19, suggested: 14, hasVariants: true });
      expect(plan[1]).toMatchObject({ id: "b", stock: 2, suggested: 3 });
    } finally { db.close(); }
  });
});
