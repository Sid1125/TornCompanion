export interface VerifiedHappyItem {
  name: string;
  baseHappy: number;
  sourceUrl: string;
  category: "candy" | "booster" | "drug" | "special";
  cooldownMinutes?: number;
  energyGain?: number;
}
const WIKI_HAPPY = "https://wiki.torn.com/wiki/Happy";
const WIKI_CANDY = "https://wiki.torn.com/wiki/Candy";
export const VERIFIED_HAPPY_ITEMS: VerifiedHappyItem[] = [
  ...[
    "Bag of Bon Bons", "Bag of Chocolate Kisses", "Box of Bon Bons",
    "Box of Extra Strong Mints", "Box of Sweet Hearts", "Lollipop", "Box of Chocolate Bars"
  ].map(name => ({ name, baseHappy: 25, sourceUrl: WIKI_CANDY, category: "candy" as const, cooldownMinutes: 30 })),
  { name: "Big Box of Chocolate Bars", baseHappy: 35, sourceUrl: WIKI_CANDY, category: "candy", cooldownMinutes: 30 },
  { name: "Bag of Candy Kisses", baseHappy: 50, sourceUrl: WIKI_CANDY, category: "candy", cooldownMinutes: 30 },
  { name: "Chocolate Egg", baseHappy: 50, sourceUrl: WIKI_CANDY, category: "candy", cooldownMinutes: 30 },
  { name: "Bag of Bloody Eyeballs", baseHappy: 75, sourceUrl: WIKI_CANDY, category: "candy", cooldownMinutes: 30 },
  { name: "Bag of Tootsie Rolls", baseHappy: 75, sourceUrl: WIKI_CANDY, category: "candy", cooldownMinutes: 30 },
  { name: "Bag of Chocolate Truffles", baseHappy: 100, sourceUrl: WIKI_CANDY, category: "candy", cooldownMinutes: 30 },
  { name: "Bag of Reindeer Droppings", baseHappy: 100, sourceUrl: WIKI_CANDY, category: "candy", cooldownMinutes: 30 },
  { name: "Bag of Humbugs", baseHappy: 150, sourceUrl: WIKI_CANDY, category: "candy", cooldownMinutes: 30 },
  { name: "Bag of Sherbet", baseHappy: 150, sourceUrl: WIKI_CANDY, category: "candy", cooldownMinutes: 30 },
  { name: "Jawbreaker", baseHappy: 150, sourceUrl: WIKI_CANDY, category: "candy", cooldownMinutes: 30 },
  { name: "Pixie Sticks", baseHappy: 150, sourceUrl: WIKI_CANDY, category: "candy", cooldownMinutes: 30 },
  { name: "Birthday Cupcake", baseHappy: 250, sourceUrl: WIKI_CANDY, category: "candy", cooldownMinutes: 30 },
  { name: "Erotic DVD", baseHappy: 2500, cooldownMinutes: 360, sourceUrl: WIKI_HAPPY, category: "booster" },
  { name: "Feathery Hotel Coupon", baseHappy: 500, cooldownMinutes: 360, sourceUrl: WIKI_HAPPY, category: "special" },
  { name: "Yellow Easter Egg", baseHappy: 10000, cooldownMinutes: 360, sourceUrl: WIKI_HAPPY, category: "special" },
  { name: "Xanax", baseHappy: 75, energyGain: 250, sourceUrl: "https://wiki.torn.com/wiki/Drug", category: "drug" }
];
function normalize(name: string): string {
  return name.toLocaleLowerCase().replace(/[^a-z0-9]/g, "");
}
const lookup = new Map(VERIFIED_HAPPY_ITEMS.map(item => [normalize(item.name), item]));
export function findVerifiedHappyItem(name: string): VerifiedHappyItem | undefined {
  return lookup.get(normalize(name));
}

export const GUIDED_JUMP_CATEGORIES=["Candy","Booster","Drug"] as const;
export const GUIDED_JUMP_QUOTE_NAMES=["Xanax","Ecstasy","Erotic DVD","Big Box of Chocolate Bars","Bag of Chocolate Truffles","Bag of Humbugs","Birthday Cupcake","Bag of Candy Kisses","Bag of Sherbet","Jawbreaker","Pixie Sticks"] as const;
