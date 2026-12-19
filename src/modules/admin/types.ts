export type StaffRole = "owner" | "manager" | "fulfilment" | "support";

export type StaffPermission =
  | "catalogue:read"
  | "catalogue:write"
  | "inventory:read"
  | "inventory:write"
  | "orders:read"
  | "orders:fulfil"
  | "orders:refund"
  | "promotions:write"
  | "content:write"
  | "support:write"
  | "staff:audit";

export interface StaffSession {
  authenticated: boolean;
  staffId: string | null;
  role: StaffRole | null;
  reason?: "auth_not_configured" | "unauthorized";
}
