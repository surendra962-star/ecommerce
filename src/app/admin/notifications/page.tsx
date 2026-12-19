import { AdminSection } from "@/components/admin/admin-section";

export default function AdminNotificationsPage() {
  return (
    <AdminSection
      eyebrow="Operations"
      title="Notifications"
      description="Transactional email jobs can be queued with idempotency and retry limits. Marketing delivery is separated and blocked until consent and a provider are approved."
    />
  );
}
