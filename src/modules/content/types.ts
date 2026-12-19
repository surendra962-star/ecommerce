export type ContentType = "homepage" | "navigation" | "story" | "faq" | "policy" | "announcement";
export type ContentStatus = "draft" | "published" | "archived";

export interface ContentEntry {
  key: string;
  type: ContentType;
  status: ContentStatus;
  title: string;
  body: Record<string, unknown>;
  seoTitle?: string;
  seoDescription?: string;
  canonicalPath?: string;
  noindex: boolean;
}
