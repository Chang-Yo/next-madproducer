import { describe, expect, it } from "vitest";

import { ArticleSummarySchema } from "./index";

describe("ArticleSummarySchema", () => {
  it("rejects unsupported locales", () => {
    const result = ArticleSummarySchema.safeParse({
      excerpt: "Example",
      id: "article-1",
      locale: "ja",
      publishedAt: "2026-08-27T00:00:00.000Z",
      slug: "example",
      title: "Example",
    });

    expect(result.success).toBe(false);
  });
});
