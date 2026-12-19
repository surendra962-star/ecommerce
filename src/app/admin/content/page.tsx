import { AdminSection } from "@/components/admin/admin-section";

export default function AdminContentPage() {
  return (
    <AdminSection
      eyebrow="Publishing"
      title="Content"
      description="Manage homepage, navigation and policy content only after approved source text is available. Metadata, canonical paths and image alt text are validated before publication."
    />
  );
}
