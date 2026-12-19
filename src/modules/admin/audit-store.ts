import { randomUUID } from "node:crypto";

export interface AuditEventInput {
  staffId: string | null;
  action: string;
  resourceType: string;
  resourceId?: string;
  before?: unknown;
  after?: unknown;
  reason?: string;
  ipHash?: string;
}

const auditEvents: Array<AuditEventInput & { id: string; createdAt: string }> = [];

export function recordAdminAuditEvent(input: AuditEventInput) {
  if (!input.action.trim() || !input.resourceType.trim()) {
    throw new RangeError("Audit action and resource type are required.");
  }
  const event = {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    ...input,
  };
  auditEvents.push(event);
  return event;
}

export function getAdminAuditEvents(limit = 50) {
  return [...auditEvents]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, Math.max(1, Math.min(limit, 200)));
}
