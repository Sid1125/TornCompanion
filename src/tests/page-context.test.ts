import {describe,it,expect} from "vitest";
import fixture from "../../fixtures/account.json";
import live from "../../fixtures/rc6-live-observations.json";
import {contextModel,contextualAwards,contextualGyms,contextualQuote,pageKind,marketItemId,marketItemUrl,marketCatalogue,PAGE_LABELS,PAGE_PATHS} from "../api/page-context";
import {deriveJumpGuide} from "../api/jump-guide";
import {deriveActionQueue} from "../api/action-queue";
import {nativeBadgeModel} from "../api/native-badges";
import {DEFAULT_PROFILE} from "../api/goal-profile";
import {normalizeSettings} from "../api/account-settings";
import type {Sections} from "../api/account-sync";
const now=Date.UTC(2027,0,1,12,1),F=fixture.responses as Record<string,any>;
const ok=(data:unknown,at=now)=>({ok:true as const,data,updatedAt:at,stale:false});
const base=()=>{
 const core:Sections=Object.fromEntries(["basic","bars","cooldowns","money","travel"].map(k=>[k,ok(F["user/"+k])]));
 const extra:Sections=Object.fromEntries(["gym","battlestats","stocks","education","skills","criminalrecord","travelinventory","missions","organizedcrime","job","jobpoints","refills","merits"].map(k=>[k,ok(F["user/"+k])]));
 for(const [k,v] of [["gymCatalogue","gyms"],["stockCatalogue","stocks"],["itemCatalogue","items"],["educationCatalogue","education"],["museumCatalogue","museum"],["companies","companies"]])extra[k]=ok(F["torn/"+v]);
 core.bars=ok({bars:{energy:live.energy,happy:live.happy,nerve:{current:0,maximum:60}}});
 core.money=ok({money:{wallet:live.wallet,points:260,city_bank:{amount:50e6,profit:4.5e6,until:now/1000+331*3600}}});
 core.cooldowns=ok({cooldowns:live.cooldowns});
 extra["honor:attacking"]=ok({honors:[{...live.soldier,current:2498}]});
 for(const c of ["Candy","Booster","Drug"])extra["inventory:"+c]=ok({inventory:c==="Candy"?live.candy:[],schemaRecognised:true,truncated:false,timestamp:now/1000});
 const defs=structuredClone(F["torn/stocks"]);defs.stocks[0].market.price=live.symPrice;extra.stockCatalogue=ok(defs);
 return {core,extra};
};
const model=(kind:Parameters<typeof contextModel>[0],core:Sections,extra:Sections)=>{
 const j=deriveJumpGuide(core,extra,{target:live.jumpTarget},now);
 return contextModel(kind,core,extra,j,deriveActionQueue(core,extra,j,now),now);
};
describe("Native-page context",()=>{
 it("routes exact allowlisted Torn paths and documented sid values",()=>{
  const paths=["index.php","gym.php","item.php","page.php?sid=ItemMarket","bank.php","page.php?sid=stocks","awards.php","education.php","page.php?sid=crimes","mission.php","factions.php?step=your&type=1","travelagency.php","museum.php","points.php","job.php","page.php?sid=racing","hospitalview.php","jailview.php"];
  expect(paths.map(p=>pageKind("https://www.torn.com/"+p))).toEqual(Object.keys(PAGE_LABELS));
  expect(pageKind("https://www.torn.com/loader.php?sid=gym")).toBe("gym");
  for(const u of ["https://torn.com/gym.php","https://www.torn.com/forums.php?sid=stocks","https://www.torn.com/factions.php?step=profile","https://www.torn.com/page.php?sid=stockspoof","https://www.torn.com/loader.php?sid=attack","https://www.torn.com/notgym.php","https://www.torn.com.evil.test/gym.php","invalid"])expect(pageKind(u)).toBeUndefined();
 });
 it("recognizes observed modern routes plus legacy links without widening unrelated routes",()=>{
  for(const [kind,path] of Object.entries(PAGE_PATHS))expect(pageKind("https://www.torn.com/"+path)).toBe(kind);
  for(const path of ["jobs.php","companies.php","joblist.php","job.php"])expect(pageKind("https://www.torn.com/"+path)).toBe("company");
  for(const path of ["awards","education","missions","travel","points","ItemMarket"])expect(pageKind("https://www.torn.com/page.php?sid="+path)).toBeDefined();
  for(const path of ["page.php?sid=awards&sid=crimes","page.php?sid=companies","loader.php?sid=awards","factions.php?step=your&step=profile","page.php?sid=travelspoof"])expect(pageKind("https://www.torn.com/"+path)).toBeUndefined();
 });
 it("matches the actual stock name as well as its API ticker without reading TornTools",()=>{
  const {core,extra}=base(),jump=deriveJumpGuide(core,extra,{target:live.jumpTarget},now);
  const rows=nativeBadgeModel("stocks",core,extra,jump,[],now,DEFAULT_PROFILE);
  expect(rows.find(r=>r.id==="stock:43")).toMatchObject({label:"Fixture Holdings",aliases:["FXH"]});
 });
 it("extracts only validated public Market route IDs and creates click-only links",()=>{
  const url=marketItemUrl(206)!;
  expect(marketItemId(url+"&itemName=Untrusted")).toBe(206);
  expect(marketItemId(url+"&itemID=1")).toBeUndefined();
  expect(marketItemId(url.replace("206","0"))).toBeUndefined();
  expect(marketItemId(url.replace("view=search","view=category"))).toBeUndefined();
  expect(marketItemUrl(-1)).toBeUndefined();
 });
 it("defaults inline panels on and respects explicit off through migration",()=>{
  expect(normalizeSettings({}).inlinePages).toBe(true);
  expect(normalizeSettings({inlinePages:false}).inlinePages).toBe(false);
 });
 it("protects stacked energy and gives only observed gym ratios",()=>{
  const {core,extra}=base(),m=model("gym",core,extra);
  expect(m.notice).toContain("Stacked energy");expect(m.metrics[0].value).toBe("1,000 / 100");
  expect(m.rows.find(r=>r.id==="strength")?.detail).toContain("25.5%");
  expect(contextualGyms(extra,now).some(g=>g.current)).toBe(true);
  extra.battlestats=ok(F["user/battlestats"],now-60*60_000);
  expect(model("gym",core,extra).rows[0].label).toBe("Stat balance unavailable");
 });
 it("doesn't reintroduce the invalid stacked refill or false funded supply list",()=>{
  const {core,extra}=base();
  expect(model("points",core,extra).notice).toBe("Energy refill not recommended");
  expect(model("points",core,extra).rows.some(r=>r.id==="refill:energy")).toBe(false);
  expect(model("items",core,extra).rows.some(r=>r.id==="jump:Bag of Bon Bons")).toBe(false);
 });
 it("shows wallet shortfall and distant bank maturity as context rather than immediate action",()=>{
  const {core,extra}=base(),s=model("stocks",core,extra),b=model("bank",core,extra);
  expect(s.notice).toContain("not affordable");expect(s.metrics.find(x=>x.label==="Extra capital")?.detail).toBe("$274,545,363 wallet shortfall");
  expect(b.metrics.find(x=>x.label==="Maturity")?.value).toBe("331h 0m");
 });
 it("keeps exact award progress and rejects outdated award sections",()=>{
  const {core,extra}=base();
  expect(contextualAwards(extra,now).find(r=>r.name==="Soldier")).toMatchObject({percent:99,remaining:2});
  expect(model("awards",core,extra).rows[0]).toMatchObject({label:"Soldier",value:"2 remaining",percent:99});
  extra["honor:attacking"]=ok({honors:[live.soldier]},now-49*3600_000);
  expect(contextualAwards(extra,now)).toEqual([]);
 });
 it("requires current quote timestamp, positive price and depth",()=>{
  expect(contextualQuote(ok({cacheTimestamp:now/1000-60,lowestListingPrice:500,lowestListingQuantity:3}),now)).toMatchObject({price:500,quantity:3});
  for(const q of [{cacheTimestamp:now/1000-76*60,lowestListingPrice:500,lowestListingQuantity:3},{cacheTimestamp:now/1000,lowestListingPrice:500,lowestListingQuantity:0},{lowestListingPrice:500,lowestListingQuantity:3},{cacheTimestamp:now/1000+100,lowestListingPrice:500,lowestListingQuantity:3}])expect(contextualQuote(ok(q),now)).toBeUndefined();
  expect(contextualQuote({...ok({cacheTimestamp:now/1000,lowestListingPrice:500,lowestListingQuantity:3}),stale:true},now)).toBeUndefined();
 });
 it("uses only fresh catalogue and ignores unrelated skills on crime pages",()=>{
  const {core,extra}=base();expect(marketCatalogue(extra,now).length).toBeGreaterThan(0);
  expect(model("crimes",core,extra).rows.some(r=>r.label==="Racing")).toBe(false);
  expect(model("crimes",core,extra).rows.some(r=>r.label==="Search for Cash")).toBe(true);
  extra.itemCatalogue=ok(F["torn/items"],now-49*3600_000);expect(marketCatalogue(extra,now)).toEqual([]);
 });
 it("fails closed across every route when account observations are missing",()=>{
  for(const k of Object.keys(PAGE_LABELS) as (keyof typeof PAGE_LABELS)[]){
   const m=model(k,{},{});expect(m.title).toBeTruthy();
   expect(JSON.stringify(m)).not.toMatch(/NaN|Infinity|undefined/);
   expect(m.tone).not.toBe("good");
  }
 });
});
