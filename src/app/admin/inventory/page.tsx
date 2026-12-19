import { AdminSection } from "@/components/admin/admin-section";

export default function AdminInventoryPage() {
  return (
    <AdminSection
      eyebrow="Operations"
      title="Inventory"
      description="Review stock movements, reservations and restocking exceptions. Adjustments require an owner, manager or fulfilment role."
    />
  );
}
