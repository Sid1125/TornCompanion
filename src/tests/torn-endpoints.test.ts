import { describe, expect, it } from "vitest";
import { buildItemMarketUrl, buildTornSelectionUrl, buildUserInventoryUrl, buildUserSelectionUrl } from "../api/torn-endpoints";

describe("Torn v2 endpoint builders", () => {
  it("uses the v1-only user inventory selection with a required supported category", () => {
    const url = new URL(buildUserInventoryUrl("abcdefghijklmnop", "Candy"));
    expect(url.pathname).toBe("/user/");
    expect(url.searchParams.get("selections")).toBe("inventory");
    expect(url.searchParams.get("cat")).toBe("Candy");
    expect(url.searchParams.get("key")).toBe("abcdefghijklmnop");
  });
  it("does not add unsupported v2 pagination parameters to the v1 inventory selection", () => {
    const url = new URL(buildUserInventoryUrl("abcdefghijklmnop", "All", 100, 500));
    expect(url.searchParams.has("offset")).toBe(false);
    expect(url.searchParams.has("limit")).toBe(false);
  });
  it("rejects unsupported inventory categories", () => {
    expect(() => buildUserInventoryUrl("abcdefghijklmnop", "")).toThrow();
    expect(() => buildUserInventoryUrl("abcdefghijklmnop", "Unknown")).toThrow();
  });
  it("builds item market endpoint for a positive item ID", () => {
    const url = new URL(buildItemMarketUrl(123, ""));
    expect(url.pathname).toBe("/v2/market/123/itemmarket");
    expect(url.searchParams.has("key")).toBe(false);
    expect(() => buildItemMarketUrl(0, "")).toThrow();
  });
  it("builds paginated public item catalogue requests", () => {
    const url = new URL(buildTornSelectionUrl("items", "abcdefghijklmnop", 250, 500));
    expect(url.pathname).toBe("/v2/torn/items");
    expect(url.searchParams.get("offset")).toBe("250");
    expect(url.searchParams.get("limit")).toBe("250");
  });
  it("allows the public Torn stock catalogue only", () => {
    expect(new URL(buildTornSelectionUrl("stocks", "abcdefghijklmnop")).pathname).toBe("/v2/torn/stocks");
    expect(() => buildTornSelectionUrl("bank", "abcdefghijklmnop")).toThrow();
  });
  it("allows only explicit supported user data selections", () => {
    expect(new URL(buildUserSelectionUrl("gym", "abcdefghijklmnop")).pathname).toBe("/v2/user/gym");
    expect(() => buildUserSelectionUrl("attacks", "abcdefghijklmnop")).toThrow();
  });
});
