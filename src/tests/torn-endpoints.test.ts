import { describe, expect, it } from "vitest";
import { buildItemMarketUrl, buildNextInventoryUrl, buildTornSelectionUrl, buildUserInventoryUrl, buildUserSelectionUrl } from "../api/torn-endpoints";

describe("Torn API endpoint builders", () => {
  it("uses the v2 user inventory endpoint with a required supported category", () => {
    const url = new URL(buildUserInventoryUrl("abcdefghijklmnop", "Candy"));
    expect(url.pathname).toBe("/v2/user/inventory");
    expect(url.searchParams.get("cat")).toBe("Candy");
    expect(url.searchParams.get("key")).toBe("abcdefghijklmnop");
  });
  it("caps inventory page size and supports offset pagination", () => {
    const url = new URL(buildUserInventoryUrl("abcdefghijklmnop", "Book", 100, 500));
    expect(url.searchParams.get("offset")).toBe("100");
    expect(url.searchParams.get("limit")).toBe("250");
  });
  it("follows only Torn inventory pagination links and attaches the key when absent", () => {
    const next = buildNextInventoryUrl("/v2/user/inventory?cat=Candy&offset=100", "abcdefghijklmnop");
    expect(new URL(next!).origin).toBe("https://api.torn.com");
    expect(new URL(next!).searchParams.get("offset")).toBe("100");
    expect(new URL(next!).searchParams.get("key")).toBe("abcdefghijklmnop");
    expect(() => buildNextInventoryUrl("https://example.com/steal-key", "abcdefghijklmnop")).toThrow();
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
  it("uses documented v2 public full item catalogue selection", () => {
    const url = new URL(buildTornSelectionUrl("items", "abcdefghijklmnop"));
    expect(url.pathname).toBe("/v2/torn/items");
    expect(url.searchParams.get("cat")).toBe("All");
    expect(url.searchParams.get("key")).toBe("abcdefghijklmnop");
    expect(url.searchParams.has("offset")).toBe(false);
  });
  it("uses the v2 public stock metadata endpoint", () => {
    const url = new URL(buildTornSelectionUrl("stocks", "abcdefghijklmnop"));
    expect(url.pathname).toBe("/v2/torn/stocks");
    expect(new URL(buildTornSelectionUrl("bank", "abcdefghijklmnop")).pathname).toBe("/v2/torn/bank");
  });
  it("allows only explicit supported user data selections", () => {
    expect(new URL(buildUserSelectionUrl("gym", "abcdefghijklmnop")).pathname).toBe("/v2/user/gym");
    expect(new URL(buildUserSelectionUrl("honors", "abcdefghijklmnop", "attacking")).searchParams.get("cat")).toBe("attacking");
    expect(new URL(buildUserSelectionUrl("travel", "abcdefghijklmnop")).pathname).toBe("/v2/user/travel");
    expect(new URL(buildUserSelectionUrl("travelinventory", "abcdefghijklmnop")).pathname).toBe("/v2/user/travelinventory");
    expect(new URL(buildTornSelectionUrl("honors", "abcdefghijklmnop")).pathname).toBe("/v2/torn/honors");
    expect(new URL(buildTornSelectionUrl("merits", "abcdefghijklmnop")).pathname).toBe("/v2/torn/merits");
    expect(new URL(buildTornSelectionUrl("bank", "abcdefghijklmnop")).pathname).toBe("/v2/torn/bank");
    expect(() => buildUserSelectionUrl("attacks", "abcdefghijklmnop")).toThrow();
  });
});
