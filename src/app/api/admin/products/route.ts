import { NextRequest } from "next/server";
import { guardAdmin } from "@/modules/admin/guard";
import { consumeAdminConfirmation } from "@/modules/admin/confirmation";
import { recordAdminAuditEvent } from "@/modules/admin/audit-store";
import { getAllProducts, addProduct } from "@/modules/catalog/product-store";
import type { CatalogueProduct } from "@/modules/catalog/types";

export async function GET() {
  const products = getAllProducts();
  return Response.json({ products });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as {
    action?: string;
    product?: Partial<CatalogueProduct>;
    resourceId?: string;
    confirmationToken?: string;
  } | null;

  if (!body) {
    return Response.json({ message: "Invalid request payload." }, { status: 400 });
  }

  // Handle product creation
  if (body.action === "create") {
    const raw = body.product;
    if (!raw || !raw.name || !raw.description) {
      return Response.json({ message: "Product name and description are required." }, { status: 400 });
    }

    const slug = (raw.slug || raw.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")).replace(/(^-|-$)/g, "");
    const productId = `prod-${Date.now()}`;
    const variantId = `var-${Date.now()}`;

    const newProduct: CatalogueProduct = {
      id: productId,
      name: raw.name,
      slug,
      description: raw.description,
      specifications: raw.specifications || {},
      seoTitle: raw.seoTitle || raw.name,
      seoDescription: raw.seoDescription || raw.description.slice(0, 150),
      collectionSlugs: raw.collectionSlugs && raw.collectionSlugs.length > 0 ? raw.collectionSlugs : ["kitchen"],
      tags: raw.tags || ["new"],
      publicationStatus: "published",
      variants: raw.variants && raw.variants.length > 0
        ? raw.variants
        : [
            {
              id: variantId,
              sku: `CG-${slug.toUpperCase()}-01`,
              name: "Standard",
              options: { Option: "Standard" },
              priceMinor: 100000,
              currency: "INR",
              stockQuantity: 10,
              image: raw.images?.[0]?.src || "/store/hero.svg",
              altText: raw.name,
            },
          ],
      images: raw.images && raw.images.length > 0
        ? raw.images
        : [{ src: "/store/hero.svg", alt: raw.name }],
    };

    const saved = addProduct(newProduct);

    return Response.json({
      message: "Product created successfully.",
      product: saved,
    });
  }

  // Handle archive action
  const guard = await guardAdmin("catalogue:write");
  if (!guard.allowed) return Response.json({ message: guard.message }, { status: guard.status });

  if (
    body.action !== "archive" ||
    typeof body.resourceId !== "string" ||
    typeof body.confirmationToken !== "string"
  ) {
    return Response.json(
      { message: "Archive action, resource ID and confirmation token are required." },
      { status: 400 }
    );
  }

  const confirmation = consumeAdminConfirmation(
    body.confirmationToken,
    "archive",
    "product",
    body.resourceId
  );
  if (!confirmation.valid) return Response.json({ message: confirmation.message }, { status: 422 });

  recordAdminAuditEvent({
    staffId: guard.session.staffId,
    action: "archive",
    resourceType: "product",
    resourceId: body.resourceId,
  });

  return Response.json({ archived: true, resourceId: body.resourceId });
}
