function normalize(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    let lastDiagonal = previous[0];
    previous[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const nextDiagonal = previous[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      previous[j] = Math.min(previous[j] + 1, previous[j - 1] + 1, lastDiagonal + cost);
      lastDiagonal = nextDiagonal;
    }
  }
  return previous[b.length];
}

export function fuzzyScore(query, ...fields) {
  const needle = normalize(query);
  if (!needle) return 0;
  const haystack = normalize(fields.filter(Boolean).join(" "));
  if (!haystack) return 0;
  if (haystack === needle) return 100;
  if (haystack.startsWith(needle)) return 92;
  if (haystack.includes(needle)) return 80;
  const tokens = needle.split(" ");
  let tokenHits = 0;
  for (const token of tokens) {
    if (haystack.includes(token)) {
      tokenHits += 1;
      continue;
    }
    const words = haystack.split(" ");
    if (words.some((word) => word.length >= 3 && token.length >= 3 && levenshtein(token, word) <= 1)) {
      tokenHits += 0.7;
    }
  }
  if (tokenHits) return 50 + Math.min(30, tokenHits * 12);
  const compactHay = haystack.replace(/\s/g, "");
  const compactNeedle = needle.replace(/\s/g, "");
  if (compactNeedle.length < 3) return 0;
  const distance = levenshtein(compactNeedle, compactHay.slice(0, compactNeedle.length + 2));
  const ratio = 1 - distance / Math.max(compactNeedle.length, 1);
  return ratio >= 0.6 ? Math.round(ratio * 55) : 0;
}

export function rankCatalogue(products, query, { limit = 24 } = {}) {
  const scored = products
    .map((product) => ({
      product,
      score: fuzzyScore(
        query,
        product.name,
        product.category,
        product.subcategory,
        product.brand,
        ...(product.tags || []),
        ...(product.occasionTags || []),
        product.ingredients,
        product.description,
      ),
    }))
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score || left.product.name.localeCompare(right.product.name));
  return {
    products: scored.slice(0, limit).map((entry) => entry.product),
    suggestions: scored.slice(0, 8).map((entry) => ({
      name: entry.product.name,
      slug: entry.product.slug,
      category: entry.product.category,
      score: entry.score,
    })),
  };
}
