import { describe, expect, it } from "vitest";
import { getRolePermissions, hasPermission } from "../../src/modules/admin/permissions";
import { createAdminConfirmation, consumeAdminConfirmation } from "../../src/modules/admin/confirmation";
import { recordAdminAuditEvent, getAdminAuditEvents } from "../../src/modules/admin/audit-store";
import type { StaffSession } from "../../src/modules/admin/types";

const session = (role: StaffSession["role"]): StaffSession => ({
  authenticated: true,
  staffId: "staff-test",
  role,
});

describe("admin role permissions", () => {
  it("allows owner catalogue writes", () => {
    expect(hasPermission(session("owner"), "catalogue:write")).toBe(true);
  });

  it("allows fulfilment inventory writes but not catalogue writes", () => {
    expect(hasPermission(session("fulfilment"), "inventory:write")).toBe(true);
    expect(hasPermission(session("fulfilment"), "catalogue:write")).toBe(false);
  });

  it("allows support order reads but not refunds", () => {
    expect(hasPermission(session("support"), "orders:read")).toBe(true);
    expect(hasPermission(session("support"), "orders:refund")).toBe(false);
  });

  it("does not grant permissions to an unauthenticated session", () => {
    expect(hasPermission({ authenticated: false, staffId: null, role: null }, "staff:audit")).toBe(false);
  });

  it("returns a bounded owner permission set", () => {
    expect(getRolePermissions("owner")).toContain("orders:refund");
  });
});

describe("destructive admin confirmations", () => {
  it("requires a matching confirmation token", () => {
    const confirmation = createAdminConfirmation("archive", "product", "product-123");
    expect(consumeAdminConfirmation(
      confirmation.token,
      "archive",
      "product",
      "product-123",
    ).valid).toBe(true);
  });

  it("rejects a mismatched resource", () => {
    const confirmation = createAdminConfirmation("archive", "product", "product-123");
    expect(consumeAdminConfirmation(
      confirmation.token,
      "archive",
      "product",
      "product-456",
    ).valid).toBe(false);
  });

  it("rejects a consumed token", () => {
    const confirmation = createAdminConfirmation("archive", "product", "product-789");
    consumeAdminConfirmation(confirmation.token, "archive", "product", "product-789");
    expect(consumeAdminConfirmation(
      confirmation.token,
      "archive",
      "product",
      "product-789",
    ).valid).toBe(false);
  });
});

describe("admin audit records", () => {
  it("records staff actions for review", () => {
    const event = recordAdminAuditEvent({
      staffId: "staff-test",
      action: "archive",
      resourceType: "product",
      resourceId: "product-123",
      reason: "requested by test",
    });
    expect(event.resourceId).toBe("product-123");
    expect(getAdminAuditEvents(10).some((item) => item.id === event.id)).toBe(true);
  });
});
