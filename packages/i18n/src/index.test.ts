import { describe, expect, it } from "vitest";

import en from "../locales/en.json";
import zhCN from "../locales/zh-CN.json";
import { t } from "./index";

describe("interface translations", () => {
  it("keeps both locale files on the same key set", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(zhCN).sort());
  });

  it("returns a localized message", () => {
    expect(t("zh-CN", "site.title")).toBe("MAD Producer");
  });
});
