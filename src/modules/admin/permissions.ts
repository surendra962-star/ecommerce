import type { StaffPermission, StaffRole, StaffSession } from "./types";

const permissions: Record<StaffRole, ReadonlySet<StaffPermission>> = {
  owner: new Set([
    "catalogue:read", "catalogue:write", "inventory:read", "inventory:write",
    "orders:read", "orders:fulfil", "orders:refund", "promotions:write",
    "content:write", "support:write", "staff:audit",
  ]),
  manager: new Set([
    "catalogue:read", "catalogue:write", "inventory:read", "inventory:write",
    "orders:read", "orders:fulfil", "promotions:write", "content:write",
    "support:write", "staff:audit",
  ]),
  fulfilment: new Set([
    "catalogue:read", "inventory:read", "inventory:write",
    "orders:read", "orders:fulfil", "support:write",
  ]),
  support: new Set(["orders:read", "support:write"]),
};

export function getRolePermissions(role: StaffRole): readonly StaffPermission[] {
  return [...permissions[role]];
}

export function hasPermission(session: StaffSession, permission: StaffPermission): boolean {
  return Boolean(
    session.authenticated
    && session.role
    && permissions[session.role].has(permission),
  );
}
