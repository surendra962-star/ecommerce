import { NextRequest } from "next/server";
import { guardAdmin } from "@/modules/admin/guard";
import { setContentEntry } from "@/modules/content/content-store";
import type { ContentEntry } from "@/modules/content/types";

export async function POST(request: NextRequest) {
  const guard = await guardAdmin("content:write");
  if (!guard.allowed) return Response.json({ message: guard.message }, { status: guard.status });
  const body = await request.json().catch(() => null) as Partial<ContentEntry> | null;
  if (!body || typeof body.key !== "string" || typeof body.title !== "string") {
    return Response.json({ message: "Content key and title are required." }, { status: 400 });
  }
  try {
    const entry = setContentEntry({
      key: body.key,
      type: body.type ?? "story",
      status: body.status ?? "draft",
      title: body.title,
      body: body.body ?? {},
      seoTitle: body.seoTitle,
      seoDescription: body.seoDescription,
      canonicalPath: body.canonicalPath,
      noindex: body.noindex ?? false,
    });
    return Response.json(entry, { status: 201 });
  } catch (error) {
    return Response.json({
      message: error instanceof Error ? error.message : "Invalid content entry.",
    }, { status: 422 });
  }
}
