import { body, num, rec, type Sections } from "./account-sync";
import { summarizeHonorCatalogue, type HonorEntry } from "./honor-hunter";
import { summarizeFinance } from "./finance";
import { summarizeSymStock, summarizeStockPortfolio } from "./stocks";
import { compareProgress } from "./activity";
import { fresh } from "./life-planner";
import type { MarketPriceSummary } from "./market";

export function detailedHonors(sections: Sections): HonorEntry[] {
  const achieved = new Set(summarizeHonorCatalogue(body(sections.honors)).filter(x=>x.unlocked).map(x=>x.id));
  const entries = new Map<number,HonorEntry>();
  for(const [key,result] of Object.entries(sections)) if(key.startsWith("honor:")&&result.ok&&!result.stale) {
    for(const row of summarizeHonorCatalogue(result.data)) entries.set(row.id,{...row,category:key.slice(6),unlocked:row.unlocked||achieved.has(row.id)});
  }
  return [...entries.values()];
}
export function detailedMedals(sections:Sections):HonorEntry[] {
  const achieved=new Set(summarizeHonorCatalogue(body(sections.medals)).filter(x=>x.unlocked).map(x=>x.id));
  const rows=new Map<number,HonorEntry>();
  for(const [key,result] of Object.entries(sections))if(key.startsWith("medal:")&&result.ok&&!result.stale){
    for(const row of summarizeHonorCatalogue(result.data))rows.set(row.id,{...row,kind:"medal",category:key.slice(6),unlocked:row.unlocked||achieved.has(row.id)});
  }
  return [...rows.values()];
}
/** Never infer a counter from a fuzzy award title. The description, target and
 * current progress must independently agree with a supported lifetime counter. */
function paceMetric(x:HonorEntry):string|undefined{
 const desc=(x.description??"").trim().toLowerCase().replace(/[.!]$/,"");
 const tests:Array<[RegExp,string,string[]]>=[
   [/^win ([\d,]+) attacks?$/,"attackswon",["attacking"]],
   [/^(?:commit|complete) ([\d,]+) crimes?$/,"criminaloffenses",["crimes"]],
   [/^(?:complete ([\d,]+) journeys?|travel ([\d,]+) times?)$/,"traveltimes",["travel"]],
   [/^(?:use|take) ([\d,]+) xanax$/,"xantaken",["drugs"]],
   [/^(?:use|purchase) ([\d,]+) energy refills?$/,"refills",["misc","items","commitment"]]
 ];
 for(const [pattern,metric,cats] of tests){
   const m=desc.match(pattern);if(!m||!x.category||!cats.includes(x.category))continue;
   if(Number((m[1]??m[2]??"").replaceAll(",",""))===x.requirement)return metric;
 }
}
export function rankTrackedHonors(rows: HonorEntry[],sections:Sections={},now=Date.now(),sort:"completion"|"pace"|"effort"="completion") {
  const historic=fresh(sections.progressCurrent,now,60*60_000)&&fresh(sections.progress30,now,24*3600_000)?compareProgress(sections,30,now):[];
  return rows.filter(x=>!x.unlocked&&x.progress!==undefined&&x.requirement!==undefined&&x.requirement>0&&x.progress>=0&&x.progress<x.requirement)
    .map(x=>{
      const remaining=x.requirement!-x.progress!,desc=x.description??"",metric=paceMetric(x);
      const energy=metric==="attackswon"||/^win [\d,]+ attacks?$/i.test(desc.trim().replace(/[.!]$/,""))?remaining*25:undefined;
      const pace=historic.find(p=>p.name===metric&&p.current===x.progress&&p.days!==undefined&&p.days>=7&&p.days<=45&&p.change!==undefined&&p.change>0&&p.latestAt!==undefined&&now-p.latestAt*1000<=48*3600_000);
      const estimatedDays=pace?remaining/(pace.change!/pace.days!):undefined;
      return {...x,percent:Math.min(99,Math.floor(x.progress!/x.requirement!*100)),remaining,minimumEnergy:energy,estimatedDays,paceInterval:pace?.days,
        effort:energy!==undefined?energy.toLocaleString()+" energy minimum (25 per attack; retries excluded)":"Time/energy cost not verified"};
    }).sort((a,b)=>sort==="effort"?((a.minimumEnergy??Infinity)-(b.minimumEnergy??Infinity)||b.percent-a.percent||a.remaining-b.remaining||a.name.localeCompare(b.name)):sort==="pace"?((a.estimatedDays??Infinity)-(b.estimatedDays??Infinity)||b.percent-a.percent||a.remaining-b.remaining||a.name.localeCompare(b.name)):(b.percent-a.percent||a.remaining-b.remaining||a.name.localeCompare(b.name)));
}
export interface CompanyModifiers { confirmed: boolean; company?:string; rating?:number; points?:number; grocery:boolean; dvd:boolean; reduction:number; specialGain:number; specialCost?:number; }
export function companyModifiers(job:unknown, points:unknown, catalogue:unknown):CompanyModifiers {
  const j=rec(rec(job)?.job), rows=rec(catalogue)?.companies;
  const rating=num(j?.rating), typeId=num(j?.type_id);
  const base={confirmed:false,grocery:false,dvd:false,reduction:0,specialGain:0};
  if(!j || j.type!=="company" || rating===undefined || typeId===undefined || !Array.isArray(rows))return base;
  const company=rows.map(rec).find(x=>x?.id===typeId);
  if(!company || typeof company.name!=="string")return base;
  const p=rec(rec(points)?.jobpoints)?.companies;
  const available=Array.isArray(p)?num(p.map(rec).find(x=>rec(x?.company)?.id===typeId)?.points):undefined;
  const name=company.name.toLowerCase();
  const special=Array.isArray(company.specials)?company.specials.map(rec).filter(x=>x&&typeof x.name==="string"&&(num(x.rating)??Infinity)<=rating):[];
  const has=(name:string)=>special.some(x=>String(x?.name).toLowerCase()===name.toLowerCase());
  const gluttony=special.find(x=>String(x?.name).toLowerCase()==="gluttony");
  const voracious=special.find(x=>String(x?.name).toLowerCase()==="voracious");
  return {confirmed:true,company:company.name,rating,points:available,
    grocery:name==="grocery store"&&rating>=7&&has("Absorption"),
    dvd:name==="adult novelties"&&rating>=10&&has("Indecent"),
    reduction:name==="grocery store"&&rating>=3&&has("Fast Metabolism") ? 0.1:name==="restaurant"&&rating>=10&&has("Professional Metabolism") ? 0.25 : 0,
    specialGain: name==="sweet shop"&&voracious?4500:name==="sweet shop"&&gluttony?1000:0,
    specialCost:name==="sweet shop"?num(voracious?.cost)??num(gluttony?.cost):undefined};
}
export interface Advice {id:string; title:string; detail:string; value?:number; valueLabel?:string; note:string; url:string; priority:number;}
const torn="https://www.torn.com/";
export function moneyAdvice(core:Sections, extra:Sections, now=Date.now()): Advice[] {
  const out:Advice[]=[];
  const m=core.money, bankroll=summarizeFinance(body(m),body(extra.networth),now);
  const bank=rec(rec(rec(body(m))?.money)?.city_bank);
  const bankUntil=num(bank?.until), profit=num(bank?.profit), amount=num(bank?.amount);
  if(fresh(m,now,10*60_000)&&bankUntil!==undefined&&profit!==undefined&&amount!==undefined) {
    const hours=Math.max(0,(bankUntil*1000-now)/3600000);
    out.push({id:"bank",title:hours?"Review current bank investment":"Collect matured investment",detail:hours?Math.ceil(hours)+"h until maturity":"Matured according to last observation",value:profit,valueLabel:"Profit",note:(m.stale?"Stale account data. ":"")+"Projected profit on existing locked funds; not a new yield estimate.",url:torn+"bank.php",priority:hours>24?15:hours?45:100});
  }
  if(m?.ok&&bank===undefined&&rec(rec(body(m))?.money)?.city_bank===null) {
    const rates=rec(body(extra.bankRates))?.bank;
    if(Array.isArray(rates)) for(const raw of rates.map(rec)) {
      const days=num(raw?.days), rate=num(raw?.rate);
      if(days&&rate!==undefined&&bankroll.wallet!==undefined&&m.ok&&!m.stale&&extra.bankRates?.ok&&!extra.bankRates.stale) {
        const capital=Math.min(bankroll.wallet,2_000_000_000);
        if(capital>0)out.push({id:"bank:"+days,title:days+"-day bank term",detail:"Published APR "+rate+"% · $"+capital.toLocaleString()+" illustrative deposit",value:Math.floor(capital*rate/100*days/365),valueLabel:"Base est. profit",note:"Simple base APR estimate, no personalized merit or stock bonuses. Funds locked for term; confirm effective rate and investable amount.",url:torn+"bank.php",priority:40+Math.min(10,rate/10)});
      }
    }
  }
  const stock=extra.stocks,market=extra.stockCatalogue;
  const sym=summarizeSymStock(body(stock),body(market));
  if(sym&&sym.estimatedNextBlockCost!==undefined) {
    const cost=sym.estimatedNextBlockCost;
    const pack=Array.isArray(rec(body(extra.itemCatalogue))?.items)?(rec(body(extra.itemCatalogue))!.items as unknown[]).map(rec).find(i=>i?.name==="Drug Pack"):undefined;
    const q=pack?body(extra["quote:"+pack.id]) as MarketPriceSummary|undefined:undefined;
    const gross=q?.lowestListingPrice;const priceAge=q?.cacheTimestamp!==undefined?now-q.cacheTimestamp*1000:Infinity;
    out.push({id:"sym",title:"Next SYM benefit block",detail:sym.sharesRemaining.toLocaleString()+" shares · "+(bankroll.wallet===undefined?"wallet unknown":bankroll.wallet>=cost?"within wallet (before fees)":"wallet shortfall $"+Math.ceil(cost-bankroll.wallet).toLocaleString()),value:Math.ceil(cost),valueLabel:"Capital needed",note:(stock?.ok&&stock.stale||market?.ok&&market.stale?"Stale data. ":"")+"Capital remains exposed to share-price swings. "+(gross!==undefined&&priceAge>=0&&priceAge<75*60_000?"One additional Drug Pack per payout cycle: estimated $"+Math.floor(gross*.95).toLocaleString()+" after standard 5% item-market tax"+(sym.frequencyDays&&cost>0?" · "+(gross*.95/cost*365/sym.frequencyDays*100).toFixed(2)+"% annualized incremental income (before stock exit fee and price changes).":".")+" Dividend must be claimed; not guaranteed sale.":"Payout quote unavailable or stale."),url:torn+"page.php?sid=stocks",priority:fresh(m,now,10*60_000)&&fresh(stock,now,15*60_000)&&fresh(market,now,15*60_000)&&bankroll.wallet!==undefined&&bankroll.wallet>=cost?55:10});
  }
  for(const h of summarizeStockPortfolio(body(stock),body(market)).slice(0,3)) if(h.marketValue!==undefined)out.push({id:"stock:"+h.id,title:h.name,detail:h.shares.toLocaleString()+" shares held",value:Math.floor(h.marketValue*.999),valueLabel:"Est. sale proceeds",note:"After 0.1% stock sale fee; before any share-price change. Excludes unrealized gain/loss. Trading is restricted while abroad, jailed or hospitalized.",url:torn+"page.php?sid=stocks",priority:25});
  const travel=rec(rec(body(core.travel))?.travel), dest=travel?.destination;
  const items=rec(body(extra.itemCatalogue))?.items;
  const capacity=rec(rec(rec(body(extra.travelinventory))?.travelinventory)?.capacity), slots=rec(rec(body(extra.travelinventory))?.travelinventory)?.inventory;
  const free=typeof capacity?.base==="number"&&typeof capacity?.special==="number"&&Array.isArray(slots)?Math.max(0,capacity.base+capacity.special-slots.filter(s=>rec(s)?.item!=null).length):undefined;
  if(typeof dest==="string")out.push({id:"travel",title:dest==="Torn"?"Explore overseas trading":"Travel: "+dest,detail:free===undefined?"Carry capacity unavailable":free+" observed free inventory slots",note:"Foreign shop availability is not exposed by these reads. No assumed stock or flight cost.",url:torn+"travelagency.php",priority:35});
  // Wiki reference standard flight times and prices as of 2027-01-01; use the
  // last observed flight method only as a conditional scenario, never as eligibility.
  const refs:Record<string,[number,number,number,number]>={"Mexico":[24,17,12,6500],"Cayman Islands":[33,23,17,10000],"Canada":[39,27,19,9000],"Hawaii":[127,89,63,11000],"United Kingdom":[151,106,75,18000],"Argentina":[158,111,79,21000],"Switzerland":[166,116,83,27000],"Japan":[213,149,107,32000],"China":[229,160,114,35000],"UAE":[257,180,128,32000]};
  const method=String(travel?.method??"").toLowerCase();
  if(Array.isArray(items)) for(const raw of items.map(rec)) {
    const id=num(raw?.id),name=raw?.name,val=rec(raw?.value);
    if(!id||typeof name!=="string"||!Array.isArray(val?.shops))continue;
    const quoteSection=extra["quote:"+id],q=body(quoteSection) as MarketPriceSummary|undefined;
    if(!q?.lowestListingPrice||!quoteSection?.ok||quoteSection.stale||q.cacheTimestamp===undefined||now-q.cacheTimestamp*1000>75*60_000||now<q.cacheTimestamp*1000||!m?.ok||m.stale)continue;
    for(const shop of val.shops.map(rec)) {
      const buy=num(shop?.buy_price),country=shop?.country;
      if(buy===undefined||buy<=0||typeof country!=="string"||bankroll.wallet===undefined||bankroll.wallet<buy||typeof dest!=="string"||(dest!=="Torn"&&country!==dest))continue;
      const perUnit=q.lowestListingPrice*.95-buy;if(perUnit<=0)continue;
      if(country==="Torn"){
        out.push({id:"spread:"+id+":"+country,title:name+" · local shop",detail:"Shop $"+buy.toLocaleString()+" / listing $"+q.lowestListingPrice.toLocaleString(),value:Math.floor(perUnit),valueLabel:"Net / unit",note:"After 5% item-market sale tax. Store stock and sell-through unknown; time and liquidity not estimated.",url:torn+"city.php",priority:35});continue;
      }
      const ref=refs[country], alreadyAbroad=dest===country;
      if(!ref||free===undefined||free<=0)continue;
      const airstrip=method.includes("airstrip"), privateFlight=method.includes("private")||method.includes("wlt");
      const minutes=privateFlight?ref[2]:airstrip?ref[1]:ref[0];
      // Standard ticket cost conservatively counted per leg; other methods use
      // observed method from last flight only as a conditional scenario.
      const flightFee=alreadyAbroad||airstrip||privateFlight?0:ref[3]*2;
      const quantity=Math.min(free,Math.floor((bankroll.wallet-flightFee)/buy));
      if(quantity<=0)continue;
      const profit=perUnit*quantity-flightFee,hours=minutes*(alreadyAbroad?1:2)/60;
      if(profit<=0)continue;
      out.push({id:"spread:"+id+":"+country,title:name+" · "+country,detail:quantity+" units · "+Math.round(hours*60)+"m estimated travel · $"+Math.floor(profit/hours).toLocaleString()+"/flight hour",value:Math.floor(profit),valueLabel:"Scenario net",note:"5% market sale tax and "+(flightFee?"$"+flightFee.toLocaleString()+" conservative ticket cost":"conditional free/return travel")+" included. Last observed flight method scenario, actual capacity, stock and sale price may change; waiting/sale time excluded.",url:torn+"travelagency.php",priority:45});
    }
  }
  return out.sort((a,b)=>b.priority-a.priority);
}
