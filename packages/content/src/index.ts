import { z } from "zod";

export const LocaleSchema = z.enum(["zh-CN", "en"]);

export const ArticleSummarySchema = z.object({
  excerpt: z.string(),
  id: z.string(),
  locale: LocaleSchema,
  publishedAt: z.iso.datetime(),
  slug: z.string().min(1),
  title: z.string().min(1),
});

export type ArticleSummary = z.infer<typeof ArticleSummarySchema>;
