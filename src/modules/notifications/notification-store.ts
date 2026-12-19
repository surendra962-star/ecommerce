import { randomUUID } from "node:crypto";
import type { NotificationCategory, NotificationChannel, NotificationJob } from "./types";

interface JobInput {
  templateKey: string;
  channel: NotificationChannel;
  category: NotificationCategory;
  recipientMasked: string;
  idempotencyKey: string;
  maxAttempts?: number;
  availableAt?: number;
}

const jobs = new Map<string, NotificationJob>();
const idempotency = new Map<string, string>();

export function enqueueNotification(input: JobInput): NotificationJob {
  if (!input.templateKey.trim()) throw new RangeError("Notification template key is required.");
  if (!input.recipientMasked.trim()) throw new RangeError("Masked recipient is required.");
  if (!input.idempotencyKey.trim()) throw new RangeError("Notification idempotency key is required.");

  const idempotencyKey = `${input.channel}:${input.idempotencyKey}`;
  const existingId = idempotency.get(idempotencyKey);
  if (existingId) return jobs.get(existingId)!;

  const job: NotificationJob = {
    id: randomUUID(),
    templateKey: input.templateKey,
    channel: input.channel,
    category: input.category,
    recipientMasked: input.recipientMasked,
    idempotencyKey: input.idempotencyKey,
    status: "queued",
    attemptCount: 0,
    maxAttempts: input.maxAttempts ?? 5,
    availableAt: input.availableAt ?? Date.now(),
    sentAt: null,
    lastError: null,
  };
  jobs.set(job.id, job);
  idempotency.set(idempotencyKey, job.id);
  return job;
}

export function claimNotification(id: string, now = Date.now()):
  | { ok: true; job: NotificationJob }
  | { ok: false; message: string } {
  const job = jobs.get(id);
  if (!job) return { ok: false, message: "Notification job was not found." };
  if (job.status === "sent" || job.status === "cancelled" || job.status === "dead_letter") {
    return { ok: false, message: "Notification job is already final." };
  }
  if (job.availableAt > now) return { ok: false, message: "Notification job is not ready." };
  if (job.attemptCount >= job.maxAttempts) {
    job.status = "dead_letter";
    return { ok: false, message: "Notification job exhausted its retry limit." };
  }
  job.status = "sending";
  job.attemptCount += 1;
  return { ok: true, job };
}

export function markNotificationSent(id: string): NotificationJob | undefined {
  const job = jobs.get(id);
  if (!job) return undefined;
  job.status = "sent";
  job.sentAt = Date.now();
  job.lastError = null;
  return job;
}

export function markNotificationFailed(
  id: string,
  error: string,
  retryDelayMs = 60_000,
): NotificationJob | undefined {
  const job = jobs.get(id);
  if (!job) return undefined;
  job.lastError = error.slice(0, 500);
  if (job.attemptCount >= job.maxAttempts) {
    job.status = "dead_letter";
  } else {
    job.status = "failed";
    job.availableAt = Date.now() + retryDelayMs;
  }
  return job;
}

export function getNotificationJob(id: string): NotificationJob | undefined {
  return jobs.get(id);
}
