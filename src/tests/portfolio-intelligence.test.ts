import { expect,it,describe } from "vitest";
import { ownedInventoryValues, liquidationQuoteCandidates, stockPayoutCandidates, parsePayout } from "../api/portfolio-intelligence";
import fixture from "../../fixtures/account.json";
const F=fixture.responses as Record<string,unknown>,now=fixture.fixtureTimestamp*1000;
const good=(data:unknown)=>({ok:true as const,data,updatedAt:now,stale:false});
const inv=(category:string,items:unknown[])=>good({inventory:items,schemaRecognised:true,truncated:false,timestamp:fixture.fixtureTimestamp});
const rows=(F["torn/items"] as {items:unknown[]}).items;
describe("account-backed portfolio opportunities",()=>{
 it("protects museum materials and consumables, excludes untradeable, stale, equipped and faction-owned items",()=>{
  const extra={itemCatalogue:good(F["torn/items"]),museumCatalogue:good(F["torn/museum"]),
   "inventory:Collectible":inv("Collectible",[{id:503,name:"Fixture Trade Collectible",quantity:3},{id:503,name:"Fixture Trade Collectible",quantity:9,equipped:true},{id:503,name:"Fixture Trade Collectible",quantity:7,faction_owned:true}]),
   "inventory:Other":inv("Other",[{id:504,name:"Fixture Nontradeable",quantity:1}]),
   "inventory:Flower":inv("Flower",[{id:501,name:"Fixture Flower",quantity:3}]),
   "inventory:Drug":inv("Drug",[{id:206,name:"Xanax",quantity:2}]),
   "quote:503":good({lowestListingPrice:1400000,cacheTimestamp:now/1000})};
  const vals=ownedInventoryValues(extra,now);
  expect(vals.find(x=>x.id===503)).toMatchObject({quantity:3,protected:true,quotedNet:3990000,shopNet:2400000});
  expect(vals.find(x=>x.id===501)?.protected).toBe(true);expect(vals.find(x=>x.id===206)?.protected).toBe(true);
  expect(vals.find(x=>x.id===504)?.protected).toBe(true);expect(liquidationQuoteCandidates(extra,now)).toEqual([]);
  expect(ownedInventoryValues({...extra,museumCatalogue:{...extra.museumCatalogue,stale:true}},now).every(x=>x.protected)).toBe(true);
  expect(ownedInventoryValues(extra,now+80*60_000)).toEqual([]);
 });
 it("only monetizes exact numeric cash and exact tradeable item payout descriptions",()=>{
  expect(parsePayout("$1,000,000",rows)).toEqual({cash:1000000});
  expect(parsePayout("1x Drug Pack",rows)).toEqual({itemId:39,quantity:1});
  expect(parsePayout("Fixture benefit",rows)).toBeUndefined();expect(parsePayout("10x unknown",rows)).toBeUndefined();expect(parsePayout("10% faster education",rows)).toBeUndefined();
 });
 it("computes incremental cash needed, full-block yield separately, unknown payout remains unknown",()=>{
  const extra={itemCatalogue:good(F["torn/items"]),stockCatalogue:good(F["torn/stocks"]),stocks:good(F["user/stocks"]),"quote:39":good({lowestListingPrice:4200000,lowestListingQuantity:2,cacheTimestamp:now/1000})};
  const s=stockPayoutCandidates(extra,{money:good(F["user/money"])},now);
  expect(s.find(x=>x.name==="SYM")).toMatchObject({remainingShares:1000000,capital:600000000,cycleNet:3990000,walletGap:546750000});
  expect(s.find(x=>x.name==="FCC")).toMatchObject({capital:10000000,cycleNet:1000000,walletGap:0});
  expect(s.find(x=>x.name==="FXH")?.cycleNet).toBeUndefined();
  expect(stockPayoutCandidates({...extra,"quote:39":good({lowestListingPrice:4200000,cacheTimestamp:now/1000})},{},now).find(x=>x.name==="SYM")?.cycleNet).toBeUndefined();
  expect(stockPayoutCandidates({...extra,stocks:{...extra.stocks,stale:true}}, {},now)).toEqual([]);
 });
});
