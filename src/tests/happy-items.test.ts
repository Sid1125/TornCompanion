import { describe, expect, it } from "vitest";
import { findVerifiedHappyItem, VERIFIED_HAPPY_ITEMS } from "../api/happy-items";

describe("verified happiness item catalogue", () => {
  it("recognises known candy and DVD effects", () => {
    expect(findVerifiedHappyItem("Lollipop")?.baseHappy).toBe(25);
    expect(findVerifiedHappyItem("Erotic DVD")?.baseHappy).toBe(2500);
    expect(findVerifiedHappyItem("Bag of Chocolate Truffles")?.baseHappy).toBe(100);
  });
  it("does not invent effects for unknown items", () => {
    expect(findVerifiedHappyItem("Mystery Candy")).toBeUndefined();
  });
  it("keeps the catalogue linked to the official game wiki reference", () => {
    expect(VERIFIED_HAPPY_ITEMS.every(item => item.sourceUrl.includes("wiki.torn.com"))).toBe(true);
  });
});
