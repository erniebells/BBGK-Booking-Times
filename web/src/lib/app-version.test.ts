import { afterEach, describe, expect, it } from "vitest";
import { getAppVersion, getAppVersionLabel } from "./app-version";

describe("getAppVersion", () => {
  const prevPublic = process.env.NEXT_PUBLIC_APP_VERSION;
  const prevApp = process.env.APP_VERSION;

  afterEach(() => {
    if (prevPublic === undefined) delete process.env.NEXT_PUBLIC_APP_VERSION;
    else process.env.NEXT_PUBLIC_APP_VERSION = prevPublic;
    if (prevApp === undefined) delete process.env.APP_VERSION;
    else process.env.APP_VERSION = prevApp;
  });

  it("prefers NEXT_PUBLIC_APP_VERSION over package.json", () => {
    process.env.NEXT_PUBLIC_APP_VERSION = "v9.9.9";
    expect(getAppVersion()).toBe("9.9.9");
    expect(getAppVersionLabel()).toBe("v9.9.9");
  });

  it("falls back to package.json when env unset", () => {
    delete process.env.NEXT_PUBLIC_APP_VERSION;
    delete process.env.APP_VERSION;
    const v = getAppVersion();
    expect(v).toMatch(/^\d+\.\d+\.\d+/);
    expect(getAppVersionLabel()).toBe(`v${v}`);
  });
});
