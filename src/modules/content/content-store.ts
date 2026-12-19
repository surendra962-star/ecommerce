import type { ContentEntry } from "./types";

const entries = new Map<string, ContentEntry>();

export function setContentEntry(entry: ContentEntry): ContentEntry {
  if (!entry.key.trim() || !entry.title.trim()) {
    throw new RangeError("Content key and title are required.");
  }
  if (entry.canonicalPath && !entry.canonicalPath.startsWith("/")) {
    throw new RangeError("Canonical paths must start with '/'.");
  }
  entries.set(entry.key, { ...entry });
  return entries.get(entry.key)!;
}

export function getContentEntry(key: string): ContentEntry | undefined {
  return entries.get(key);
}

export function getPublishedContentEntries(): ContentEntry[] {
  return [...entries.values()].filter((entry) => entry.status === "published");
}
