import { buildItemMarketUrl, buildNextInventoryUrl, buildTornSelectionUrl, buildUserInventoryUrl, buildUserSelectionUrl, HONOR_CATEGORIES, MEDAL_CATEGORIES } from "./torn-endpoints";
import { hasInventoryRowsSchema, summarizeInventory } from "./inventory";
import { summarizeMarketPrice } from "./market";
import { summarizeItemCatalogue } from "./item-catalogue";
import { VERIFIED_HAPPY_ITEMS } from "./happy-items";
import { ApiFailure, RequestGovernor, type ReadResult } from "./request-governor";
export type Sections = Record<string, ReadResult>;
export const HAPPY_CATEGORIES = ["Candy", "Booster", "Drug", "Special"] as const;
export const rec = (v: unknown): Record<string, unknown> | undefined => v && typeof v === "object" && !Array.isArray(v) ? v as Record<string,unknown> : undefined;
export const num = (v: unknown): number | undefined => typeof v === "number" && Number.isFinite(v) ? v : undefined;
const min = 60_000;
const hours = 60*min;
const ttl: Record<string, number> = { basic:5*min,bars:30_000,cooldowns:30_000,travel:min,money:5*min,networth:30*min,stocks:5*min,job:30*min,jobpoints:15*min,perks:30*min,refills:5*min,battlestats:15*min,gym:15*min,honors:60*min,merits:30*min,travelinventory:5*min,education:5*min,missions:5*min,organizedcrime:5*min,virus:5*min,skills:15*min,criminalrecord:15*min,property:30*min,workstats:30*min,medals:60*min };
const publicTtl: Record<string, number> = { stocks:5*min,bank:30*min,items:24*hours,companies:24*hours,honors:24*hours,merits:24*hours,education:24*hours,museum:24*hours,gyms:24*hours,calendar:24*hours,medals:24*hours };
export function body(s: ReadResult | undefined): unknown { return s?.ok ? s.data : undefined; }
export class AccountSync {
  constructor(private governor: RequestGovernor, private key: string) {}
  async permissions() { return this.governor.read("key:info", 30*min, get => get("https://api.torn.com/v2/key/info")); }
  async user(selection: string, category?: string, reserve=0): Promise<ReadResult> {
    const url = buildUserSelectionUrl(selection, this.key,category);
    const permissions = await this.permissions();
    if (!permissions.ok) return permissions;
    const available = rec(rec(rec(permissions.data)?.info)?.selections)?.user;
    if (Array.isArray(available) && !available.includes(selection)) return { ok:false,error:"Not included in this API key.",errorCode:16 };
    return this.governor.read("user:"+selection+(category?":"+category.toLowerCase():""),ttl[selection]??15*min, get=>get(url),reserve);
  }
  async public(selection: string, reserve=0): Promise<ReadResult> {
    const url=buildTornSelectionUrl(selection,this.key);
    return this.governor.read("torn:"+selection,publicTtl[selection]??hours,async get=>{
      if(selection!=="honors") return get(url);
      // Follow only the documented catalogue pagination; reject loops and other paths.
      const honors: unknown[]=[]; const visited=new Set<string>(); let next: string|undefined=url;
      while(next && visited.size<30) {
        const u=new URL(next); u.searchParams.delete("key");
        if(u.origin!=="https://api.torn.com"||u.pathname!=="/v2/torn/honors"||visited.has(u.href)) throw new ApiFailure("Unexpected honor pagination.");
        visited.add(u.href);
        const page=rec(await get(u.href)); if(!Array.isArray(page?.honors)) throw new ApiFailure("Unrecognized honor catalogue.");
        honors.push(...page.honors);
        const raw=rec(rec(page._metadata)?.links)?.next;
        next=typeof raw==="string"&&raw?new URL(raw,url).href:undefined;
      }
      if(next) throw new ApiFailure("Honor catalogue incomplete.");
      return { honors };
    },reserve);
  }
  async inventory(category: string, reserve=0): Promise<ReadResult> {
    const url=buildUserInventoryUrl(this.key,category,0,250);
    const permissions=await this.permissions();
    if(!permissions.ok) return permissions;
    const available=rec(rec(rec(permissions.data)?.info)?.selections)?.user;
    if(Array.isArray(available)&&!available.includes("inventory")) return {ok:false,error:"Inventory not included in this API key.",errorCode:16};
    return this.governor.read("inventory:"+category.toLowerCase(),15*min,async get=>{
      const items: ReturnType<typeof summarizeInventory>=[]; const visited=new Set<string>();
      let next: string|undefined=url; let timestamp:number|undefined;
      while(next && visited.size<10) {
        const u=new URL(next); u.searchParams.delete("key");
        if(visited.has(u.href)||u.searchParams.get("cat")?.toLowerCase()!==category.toLowerCase()) throw new ApiFailure("Unexpected inventory pagination.");
        visited.add(u.href);
        const page=await get(u.href);
        if(!hasInventoryRowsSchema(page)) throw new ApiFailure("Unrecognized inventory schema; holdings unknown.");
        const ts=num(rec(rec(page)?.inventory)?.timestamp);
        if(timestamp!==undefined && ts!==undefined && timestamp!==ts) throw new ApiFailure("Inventory changed during pagination; try again later.");
        timestamp=ts??timestamp;
        items.push(...summarizeInventory(page).map(x=>({...x,category})));
        const raw=rec(rec(rec(page)?._metadata)?.links)?.next;
        next=typeof raw==="string"&&raw?buildNextInventoryUrl(raw,this.key):undefined;
      }
      return { inventory:items, schemaRecognised: true, pagesFetched:visited.size, truncated:!!next, timestamp, pagination:{total:items.length} };
    },reserve);
  }
  quote(itemId: number, reserve=0) {
    const url=buildItemMarketUrl(itemId,this.key);
    return this.governor.read("quote:"+itemId,15*min,async get=>summarizeMarketPrice(await get(url)),reserve);
  }
  async core(): Promise<Sections> {
    const basic=await this.user("basic");
    if(!basic.ok && basic.errorCode===2) return { basic,bars:basic,cooldowns:basic };
    const [bars,cooldowns,travel,money]=await Promise.all(["bars","cooldowns","travel","money"].map(s=>this.user(s)));
    return { basic,bars,cooldowns,travel,money };
  }
  async extras(includeHonors: boolean, travel?: unknown): Promise<Sections> {
    const out: Sections={};
    const pairs = [
      ...["networth","stocks","job","jobpoints","perks","refills","battlestats","gym","travelinventory","merits"].map(s=>[s,()=>this.user(s,undefined,5)] as const),
      ...[["stockCatalogue","stocks"],["bankRates","bank"],["itemCatalogue","items"],["companies","companies"]].map(([k,s])=>[k,()=>this.public(s,5)] as const),
      ...HAPPY_CATEGORIES.map(c=>["inventory:"+c,()=>this.inventory(c,5)] as const),
      ...["education","missions","organizedcrime","virus","skills","criminalrecord","property","workstats"].map(s=>[s,()=>this.user(s,undefined,5)] as const),
      ...[["educationCatalogue","education"],["museumCatalogue","museum"],["gymCatalogue","gyms"],["calendarCatalogue","calendar"]].map(([k,s])=>[k,()=>this.public(s,5)] as const),
      ...["Flower","Plushie","Artifact","Medical","Alcohol","Energy Drink","Supply Pack"].map(c=>["inventory:"+c,()=>this.inventory(c,5)] as const)
    ];
    // Bounded, sequential logical reads (the governor serializes actual HTTP).
    for(const [k,read] of pairs) out[k]=await read();
    const catalog=summarizeItemCatalogue(body(out.itemCatalogue));
    const owned=HAPPY_CATEGORIES.flatMap(c=>summarizeInventory(body(out["inventory:"+c])));
    // Quote a compact useful shortlist plus stocked verified supplies. No speculative scanning.
    const preferred=["Xanax","Ecstasy","Erotic DVD","Feathery Hotel Coupon","Big Box of Chocolate Bars","Bag of Chocolate Truffles","Bag of Humbugs","Birthday Cupcake","Drug Pack"];
    const recognized=new Set(VERIFIED_HAPPY_ITEMS.map(x=>x.name.toLowerCase()));
    const names=[...new Set([...preferred,...owned.filter(i=>recognized.has(i.name.toLowerCase())).map(i=>i.name)])].slice(0,12);
    // The official item catalogue provides shop prices, not live overseas stock.
    // Select a few candidates using published market estimates, then fetch actual listing quotes.
    const rows=rec(body(out.itemCatalogue))?.items;
    const destination=rec(rec(travel)?.travel)?.destination;
    if(Array.isArray(rows)){
      const candidates=rows.map(rec).flatMap(item=>{
        const value=rec(item?.value), price=num(value?.market_price);
        if(typeof item?.name!=="string"||price===undefined||!Array.isArray(value?.shops)||!["Plushie","Flower","Candy","Other"].includes(String(item.type)))return [];
        return value.shops.map(rec).flatMap(shop=>{
          const buy=num(shop?.buy_price), country=shop?.country;
          return buy!==undefined&&buy>0&&typeof country==="string"&&(destination==="Torn"||country===destination||country==="Torn")&&price*.95>buy?[{name:item.name as string,spread:price*.95-buy,country}]:[];
        });
      }).sort((a,b)=>b.spread-a.spread);
      const local=candidates.filter(x=>x.country==="Torn").slice(0,2);
      const abroad=candidates.filter(x=>x.country!=="Torn").slice(0,3);
      names.push(...new Set([...local,...abroad].map(x=>x.name).filter(x=>!names.includes(x))));
    }
    for(const name of names) {
      const id=catalog.find(i=>i.name.toLowerCase()===name.toLowerCase())?.id??owned.find(i=>i.name.toLowerCase()===name.toLowerCase())?.id;
      if(id) out["quote:"+id]=await this.quote(id,5);
    }
    if(includeHonors) {
      out.honors=await this.user("honors",undefined,5);
      out.medals=await this.user("medals",undefined,5);
      out.meritCatalogue=await this.public("merits",5);
      for(let i=0;i<Math.max(HONOR_CATEGORIES.length,MEDAL_CATEGORIES.length);i++){
        if(i<MEDAL_CATEGORIES.length){const c=MEDAL_CATEGORIES[i];out["medal:"+c]=await this.user("medals",c,5);}
        if(i<HONOR_CATEGORIES.length){const c=HONOR_CATEGORIES[i];out["honor:"+c]=await this.user("honors",c,5);}
      }
    }
    return out;
  }
}
