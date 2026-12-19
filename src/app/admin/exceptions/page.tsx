import { AdminSection } from "@/components/admin/admin-section";

export default function AdminExceptionsPage() {
  return (
    <AdminSection
      eyebrow="Operations"
      title="Exceptions"
      description="Review stuck reservations, failed refunds, payment mismatches, shipment delays and stock discrepancies."
    />
  );
}
