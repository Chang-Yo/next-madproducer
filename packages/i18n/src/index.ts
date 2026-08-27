import en from "../locales/en.json";
import zhCN from "../locales/zh-CN.json";

export const locales = ["zh-CN", "en"] as const;

export type Locale = (typeof locales)[number];
export type MessageKey = keyof typeof zhCN;

const resources = {
  "zh-CN": zhCN,
  en,
} satisfies Record<Locale, Record<MessageKey, string>>;

export function t(locale: Locale, key: MessageKey): string {
  return resources[locale][key];
}
