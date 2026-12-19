export type NotificationChannel = "email" | "sms" | "whatsapp";
export type NotificationCategory = "transactional" | "marketing";
export type NotificationStatus =
  | "queued"
  | "sending"
  | "sent"
  | "failed"
  | "cancelled"
  | "dead_letter";

export interface NotificationJob {
  id: string;
  templateKey: string;
  channel: NotificationChannel;
  category: NotificationCategory;
  recipientMasked: string;
  idempotencyKey: string;
  status: NotificationStatus;
  attemptCount: number;
  maxAttempts: number;
  availableAt: number;
  sentAt: number | null;
  lastError: string | null;
}
