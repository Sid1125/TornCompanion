import { describe, expect, it } from "vitest";
import { buildItemMarketUrl, buildTornSelectionUrl, buildUserInventoryUrl, buildUserSelectionUrl } from "../api/torn-endpoints";

describe("Torn v2 endpoint builders", () => {
  it("uses the v2 user inventory endpoint with a required supported category", () => {
    const url = new URL(buildUserInventoryUrl("abcdefghijklmnop", "Candy"));
    expect(url.pathname).toBe("/v2/user/inventory");
    expect(url.searchParams.get("cat")).toBe("Candy");
    expect(url.searchParams.get("key")).toBe("abcdefghijklmnop");
  });
  it("caps inventory page size and supports offset pagination", () => {
    const url = new URL(buildUserInventoryUrl("abcdefghijklmnop", "All", 100, 500));
    expect(url.searchParams.get("offset")).toBe("100");
    expect(url.searchParams.get("limit")).toBe("250");
  });
  it("rejects unsupported inventory categories", () => {
    expect(() => buildUserInventoryUrl("abcdefghijklmnop", "")).toThrow();
    expect(() => buildUserInventoryUrl("abcdefghijklmnop", "Unknown")).toThrow();
  });
  it("builds item market endpoint for a positive item ID", () => {
    const url = new URL(buildItemMarketUrl(123, "abcdefghijklmnop"));
    expect(url.pathname).toBe("/v2/market/123/itemmarket");
    expect(url.searchParams.get("key")).toBe("abcdefghijklmnop");
    expect(() => buildItemMarketUrl(0, "abcdefghijklmnop")).toThrow();
    expect(() => buildItemMarketUrl(123, "")).toThrow();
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
