/** Contextual UI routing and read-only projections. No DOM content is inspected here. */
import {raceSummary,raceRecords} from "./racing-evidence";
import {chainStatus} from "./chain-status";
import {crimeStatRows} from "./crime-stats";
import {observedFlight,lastFlight,travelEntitlement,travelCapacity} from "./travel-planning";
import {capitalPlan,stockBudget} from "./capital-plan";
import {DEFAULT_PROFILE,type GoalProfile} from "./goal-profile";
import type {InlineModule} from "./account-settings";
import { body, num, rec, type Sections } from "./account-sync";
import { buildDashboardSnapshot, formatDuration } from "./dashboard";
import { educationPlan, fresh, gymOptions, museumSets, skillRows, stockBenefits } from "./life-planner";
import { ownedInventoryValues,reservedInventoryIds } from "./portfolio-intelligence";
import { detailedHonors, detailedMedals, rankTrackedHonors, companyModifiers } from "./recommendations";
import { summarizeFinance } from "./finance";
import { summarizeSymStock } from "./stocks";
import { summarizeTraining } from "./training";
import { summarizeItemCatalogue } from "./item-catalogue";
import type { CompanionAction } from "./action-queue";
import type { JumpGuide } from "./jump-guide";
import type { MarketPriceSummary } from "./market";
const MIN=60_000,HOUR=60*MIN,T="https://www.torn.com/";
export type PageKind=InlineModule;
export type ContextView="home"|"jump"|"training"|"inventory"|"finance"|"merits"|"planner"|"settings";
/** Canonical menu links observed on Torn (legacy routes remain accepted). */
export const PAGE_PATHS:Record<PageKind,string>={home:"index.php",gym:"gym.php",items:"item.php",market:"page.php?sid=ItemMarket",bank:"bank.php",stocks:"page.php?sid=stocks",awards:"page.php?sid=awards",education:"page.php?sid=education",crimes:"page.php?sid=crimes",missions:"page.php?sid=missions",faction:"factions.php?step=your&type=1",travel:"page.php?sid=travel",museum:"museum.php",points:"page.php?sid=points",company:"jobs.php",racing:"page.php?sid=racing",hospital:"hospitalview.php",jail:"jailview.php"};
const paths:Record<string,PageKind>={"/index.php":"home","/gym.php":"gym","/item.php":"items","/bank.php":"bank","/awards.php":"awards","/education.php":"education","/mission.php":"missions","/travelagency.php":"travel","/museum.php":"museum","/points.php":"points","/job.php":"company","/jobs.php":"company","/companies.php":"company","/joblist.php":"company","/hospitalview.php":"hospital","/jailview.php":"jail"};
const modern:Record<string,PageKind>={gym:"gym",racing:"racing",itemmarket:"market",stocks:"stocks",crimes:"crimes",awards:"awards",education:"education",missions:"missions",travel:"travel",points:"points"};
export function pageKind(url:string):PageKind|undefined{
 try{
  const u=new URL(url);if(u.origin!=="https://www.torn.com")return;
  const p=u.pathname.toLowerCase(),sid=u.searchParams.get("sid")?.toLowerCase();
  if(p==="/page.php")return sid&&u.searchParams.getAll("sid").length===1&&Object.hasOwn(modern,sid)?modern[sid]:undefined;
  if(p==="/loader.php")return u.searchParams.getAll("sid").length===1&&(sid==="gym"||sid==="racing")?sid:undefined;
  if(p==="/factions.php")return u.searchParams.getAll("step").length===1&&u.searchParams.get("step")==="your"?"faction":undefined;
  return Object.hasOwn(paths,p)?paths[p]:undefined;
 }catch{return;}
}
/** Public, manually navigated Item Market URL. Only ID is consumed; name,
 * category, and prices in the fragment are never trusted as account data. */
export function marketItemId(url:string):number|undefined{
 if(pageKind(url)!=="market")return;
 const hash=new URL(url).hash; if(!hash.startsWith("#/market/"))return;
 const params=new URLSearchParams(hash.slice("#/market/".length));
 const raw=params.get("itemID");if(params.get("view")!=="search"||!raw||!/^\d+$/.test(raw)||params.getAll("itemID").length!==1)return;
 const id=Number(raw);return Number.isSafeInteger(id)&&id>0?id:undefined;
}
export function marketItemUrl(id:number):string|undefined{
 return Number.isSafeInteger(id)&&id>0?T+"page.php?sid=ItemMarket#/market/view=search&itemID="+id:undefined;
}
export const PAGE_LABELS:Record<PageKind,string>={home:"Account priorities",gym:"Training companion",items:"Inventory companion",market:"Market companion",bank:"Investment companion",stocks:"Stock companion",awards:"Merit companion",education:"Education companion",crimes:"Crime companion",missions:"Mission companion",faction:"Faction companion",travel:"Travel companion",museum:"Collection companion",points:"Refill companion",company:"Employment companion",racing:"Racing companion",hospital:"Hospital companion",jail:"Jail companion"};
export interface ContextMetric { label:string; value:string; detail?:string; percent?:number }
export interface ContextRow {id:string;label:string;detail?:string;value?:string;percent?:number;url?:string;linkLabel?:string;view?:ContextView}
export interface ContextModel { title:string; notice?:string; tone?:"good"|"warn"|"neutral"; metrics:ContextMetric[]; rows:ContextRow[]; detail?:string; view:ContextView; action?:{label:string;url?:string;view?:ContextView}; observedAt?:number }
const n=(x:number|undefined)=>x===undefined||!Number.isFinite(x)?"Unavailable":x.toLocaleString("en-US",{maximumFractionDigits:2});
const cash=(x:number|undefined)=>x===undefined||!Number.isFinite(x)?"Unavailable":"$"+Math.round(x).toLocaleString("en-US");
const time=(at:number|undefined,now:number)=>at===undefined?"Unavailable":at<=now?"Expected due · verify":formatDuration((at-now)/1000);
const metric=(label:string,value:string,detail?:string,percent?:number):ContextMetric=>({label,value,detail,percent});
const taskRow=(a:CompanionAction,now:number):ContextRow=>({id:a.id,label:a.title,detail:a.reason,value:a.when===undefined?a.phase:time(a.when,now),url:a.url,view:a.view});
export function contextualQuote(section:Sections[string]|undefined,now:number){
 if(!fresh(section,now,30*MIN))return undefined;
 const q=body(section) as MarketPriceSummary|undefined,at=q?.cacheTimestamp===undefined?undefined:q.cacheTimestamp*1000;
 if(!q||!at||at>now+5000||now-at>75*MIN||!(q.lowestListingPrice!>0)||!(q.lowestListingQuantity!>0))return undefined;
 return {price:q.lowestListingPrice!,quantity:q.lowestListingQuantity!,at,average:q.averagePrice};
}
export function contextualAwards(extra:Sections,now:number){
 const filtered=Object.fromEntries(Object.entries(extra).filter(([k,v])=>!k.startsWith("honor:")&&!k.startsWith("medal:")||fresh(v,now,48*HOUR)));
 return rankTrackedHonors([...detailedHonors(filtered),...detailedMedals(filtered)],{},now,"effort");
}
export function contextualGyms(extra:Sections,now:number){
 return fresh(extra.gym,now,30*MIN)&&fresh(extra.gymCatalogue,now,48*HOUR)?gymOptions(body(extra.gym),body(extra.gymCatalogue)):[];
}
export function contextModel(kind:PageKind,core:Sections,extra:Sections,jump:JumpGuide,queue:CompanionAction[],now:number,profile:GoalProfile=DEFAULT_PROFILE):ContextModel {
 const m:ContextModel={title:PAGE_LABELS[kind],metrics:[],rows:[],view:"planner",tone:"neutral"};
 const data=(key:string,age=30*MIN)=>fresh(extra[key],now,age)?body(extra[key]):undefined;
 const coreData=(key:string,age=6*MIN)=>fresh(core[key],now,age)?body(core[key]):undefined;
 const wallet=num(rec(rec(coreData("money"))?.money)?.wallet);
 const bars=buildDashboardSnapshot(undefined,coreData("bars",95_000),coreData("cooldowns",95_000)).bars;
 const track=(s:Sections[string]|undefined)=>{if(s?.ok&&!s.stale)m.observedAt=s.updatedAt;};
 const tasks=(prefixes:string[])=>queue.filter(a=>prefixes.some(p=>a.id===p||a.id.startsWith(p+":"))&&a.phase!=="completed").slice(0,4).map(a=>taskRow(a,now));
 const jumpAction={label:"Open guided jump",view:"jump" as const};
 switch(kind){
  case "home":{
   m.view="home";const next=queue.find(a=>a.id==="jump"&&jump.energy!==undefined&&jump.energy>=jump.energyTarget&&a.phase!=="completed")??queue.find(a=>a.phase==="now")??queue.find(a=>a.phase==="next");
   m.notice=next?.title??"No verified immediate action";m.detail=next?.reason??"Account data may still be loading. Open the companion for details.";m.rows=queue.filter(a=>a.id!==next?.id&&(a.phase==="now"||a.phase==="next")).slice(0,2).map(a=>taskRow(a,now));if(next)m.action={label:"Review next action",view:next.view};break;
  }
  case "gym":{
   m.view="training";m.action=jumpAction;
   const e=bars.energy,h=bars.happy,stats=summarizeTraining(data("battlestats",15*MIN),data("gym",30*MIN));
   m.metrics=[metric("Energy",e?n(e.current)+" / "+n(e.maximum):"Unavailable",e&&e.current>e.maximum?"Stacked · protect your energy":undefined,e?.percent),metric("Happiness",h?n(h.current):"Unavailable",h?n(h.maximum)+" natural cap":undefined)];
   m.notice=jump.stage==="train"?jump.title:e&&e.current>e.maximum?"Stacked energy — "+jump.title:jump.stage==="paused"?"Happy Jump paused":jump.title;
   m.detail=jump.stage==="paused"&&e&&e.current>e.maximum?"Stacked energy is still reserved. Decide manually before training.":jump.detail;
   m.tone=jump.stage==="train"&&jump.ready?"good":e&&e.current>e.maximum||jump.stage==="blocked"?"warn":"neutral";
   const energyAction=queue.find(a=>a.id==="energy"&&a.phase==="now");
   if(jump.stage==="paused"&&energyAction&&e&&e.current<=e.maximum){m.notice=energyAction.title;m.detail=energyAction.reason;m.action={label:"Training details",view:"training"};}
   const keys=["strength","defense","speed","dexterity"] as const;
   const total=keys.every(k=>typeof stats[k]==="number"&&stats[k]!>=0)?keys.reduce((s,k)=>s+stats[k]!,0):undefined;
   if(total!==undefined&&total>0)m.rows=keys.map(k=>({id:k,label:k[0].toUpperCase()+k.slice(1),value:n(stats[k]),detail:(stats[k]!/total*100).toFixed(1)+"% of battle stats",percent:stats[k]!/total*100}));
   else m.rows=[{id:"unknown",label:"Stat balance unavailable",detail:"Requires all four recent API battle stats."}];
   const gyms=contextualGyms(extra,now),current=gyms.find(g=>g.current);
   if(current)m.metrics.push(metric("Current gym",current.name,current.energyCost!==undefined?n(current.energyCost)+" E per train":undefined));
   if(current&&keys.some(k=>current.stats[k]!==undefined))m.rows.push({id:"gym",label:"Current gym modifiers",detail:keys.filter(k=>current.stats[k]!==undefined).map(k=>k.slice(0,3).toUpperCase()+" "+n(current.stats[k])).join(" · ")+" · API catalogue, not predicted gains"});
   track(core.bars);break;
  }
  case "items":case "market":{
   m.view="inventory";const inv=ownedInventoryValues(extra,now,profile.keepIds,reservedInventoryIds(core,extra)),supplies=jump.supplies;
   m.metrics=[metric("Wallet",cash(wallet)),metric("Inventory coverage",n(Object.entries(extra).filter(([k,r])=>k.startsWith("inventory:")&&fresh(r,now,30*MIN)&&rec(r.data)?.schemaRecognised===true&&rec(r.data)?.truncated!==true).length)+" categories","Synced categories only")];
   m.notice=jump.title;m.detail=jump.detail;m.tone=jump.stage==="blocked"?"warn":jump.ready?"good":"neutral";m.action=jumpAction;
   m.rows=supplies.filter(s=>s.needed>0).slice(0,4).map(s=>({id:"jump:"+s.name,label:s.name,value:n(s.owned)+" owned / "+n(s.needed)+" needed",detail:s.buy>0?n(s.buy)+" to acquire · "+(s.price!==undefined?cash(s.price)+" quoted each":"No verified quote"):"Supply covered",url:s.buy>0&&s.id!==undefined?marketItemUrl(s.id):undefined,linkLabel:"Market ↗"}));
   if(!m.rows.length)m.rows=inv.filter(x=>!x.protected).slice(0,3).map(x=>({id:String(x.id),label:x.name+" × "+n(x.quantity),value:cash(x.shopNet??x.quotedNet),detail:x.shopNet!==undefined?"Shop estimate":x.quotedNet!==undefined?"Listing proxy after assumed 5% fee":"No executable price"}));
   track(core.money);break;
  }
  case "bank":{
   m.view="finance";const f=summarizeFinance(coreData("money"),undefined,now),until=num(rec(rec(rec(coreData("money"))?.money)?.city_bank)?.until);
   m.metrics=[metric("Wallet",cash(wallet)),metric("Bank investment",cash(f.cityBank),"Locked until maturity"),metric("Maturity",until&&until>0?time(until*1000,now):"Unavailable")];
   m.notice=until&&until>0?"Existing investment":"Bank status not established";
   m.detail=until&&until*1000<=now?"Expected mature — check and collect manually in Torn.":until&&until>0?"Capital is not available cash before maturity.":"No confirmed maturity time; review the native bank screen.";
   if(f.cityBankProjectedProfit!==undefined)m.rows.push({id:"profit",label:"Projected investment profit",value:cash(f.cityBankProjectedProfit),detail:"API amount less known principal"});
   track(core.money);break;
  }
  case "stocks":{
   m.view="finance";const user=data("stocks",15*MIN),catalogue=data("stockCatalogue",15*MIN),sym=summarizeSymStock(user,catalogue);
   m.metrics=[metric("Wallet",cash(wallet))];if(sym){
    const gap=wallet!==undefined&&sym.estimatedNextBlockCost!==undefined?Math.max(0,Math.ceil(sym.estimatedNextBlockCost-wallet)):undefined;
    m.metrics.push(metric("SYM shares",n(sym.sharesOwned)+" / "+n(sym.nextTargetShares),n(sym.sharesRemaining)+" remaining",Math.min(100,sym.sharesOwned/sym.nextTargetShares*100)),metric("Extra capital",cash(sym.estimatedNextBlockCost),gap===undefined?"Wallet gap unknown":cash(gap)+" wallet shortfall"));
    const plan=capitalPlan(core,extra,jump,profile,now),available=sym.stockId!==undefined?stockBudget(plan,sym.stockId):plan.discretionary.available;
    m.notice=gap!==undefined&&gap>0?"Next SYM block is not affordable from your wallet":"SYM next-block estimate";m.detail="Price snapshot only; market value is not cash or a guaranteed execution price. "+(available===undefined?"Cash after goal reserves unavailable.":"Cash for this block after reserves: "+cash(available)+".");m.tone=gap!==undefined&&gap>0?"warn":"neutral";
   }else m.notice="Stock holdings or prices unavailable";
   m.rows=stockBenefits(user,catalogue).filter(s=>s.available&&s.passive===false).slice(0,4).map(s=>({id:String(s.id),label:s.name,value:"Benefit available",detail:s.description??"Review manually in Torn"}));track(extra.stockCatalogue);break;
  }
  case "awards":{
   m.view="merits";const rank=contextualAwards(extra,now);
   m.notice=rank.length?"Closest verified awards":"No verified award progress available";m.detail="Incomplete awards never round to 100%. Effort is only shown when the requirement establishes it.";
   m.rows=rank.slice(0,4).map(r=>({id:(r.kind??"honor")+r.id,label:r.name,value:n(r.remaining)+" remaining",detail:r.progressLabel+" · "+r.percent+"% · "+r.effort,percent:r.percent}));
   break;
  }
  case "education":{
   const ep=educationPlan(data("education"),data("educationCatalogue",48*HOUR));
   m.metrics=[metric("Completed courses",n(ep?.completed)),metric("Wallet",cash(wallet)),metric("Current course",ep?.currentName??(ep?.idle?"Idle":"Unavailable"),ep?.currentUntil?time(ep.currentUntil,now):undefined)];
   m.notice=ep?.idle?"Education slot idle":ep?.currentName??"Education status unavailable";
   if(ep?.idle){const budget=capitalPlan(core,extra,jump,profile,now).discretionary.available;m.rows=ep.eligible.slice(0,4).map(c=>({id:String(c.id),label:c.name,detail:c.subject+" · "+(c.duration!==undefined?formatDuration(c.duration)+" base duration":"Duration unavailable"),value:cash(c.cost)+(budget===undefined?" · reserve budget unknown":budget<c.cost?" · funding shortfall":" · within reserve budget")}));m.detail="Prerequisites verified; confirm actual enrollment cost and duration in Torn.";}
   else m.rows=tasks(["education"]);track(extra.education);break;
  }
  case "crimes":{
   m.metrics=[metric("Nerve",bars.nerve?n(bars.nerve.current)+" / "+n(bars.nerve.maximum):"Unavailable",undefined,bars.nerve?.percent)];
   m.notice=queue.find(a=>a.id==="nerve")?.title??"Crime progress";
   m.detail="Choose the crime manually. Skill levels aren't success probabilities.";
   // Do not infer that every user/skills entry (e.g. racing) is a crime.
   const crimeSkills=new Set(["search_for_cash","bootlegging","graffiti","shoplifting","pickpocketing","card_skimming","burglary","hustling","disposal","cracking","forgery","scamming"]);
   m.rows=skillRows(data("skills",60*MIN)).filter(s=>crimeSkills.has(s.slug)).slice(0,4).map(s=>({id:s.slug,label:s.name,value:n(s.level),detail:"API skill level"}));
   const personal=crimeStatRows(extra,now,bars.nerve?.current).filter(r=>r.stats);
   if(personal.length)m.rows=personal.slice(0,4).map(r=>({id:"crime:"+r.id,label:r.name,value:n(r.stats!.total)+" attempts",detail:n(r.stats!.success)+" successes · "+n(r.stats!.nerve)+" nerve spent · "+n(r.uniquesRemaining)+" uniques remaining"}));
   const total=num(rec(rec(data("criminalrecord",60*MIN))?.criminalrecord)?.total);
   if(total!==undefined)m.metrics.push(metric("Recorded crimes",n(total),"Lifetime API counter"));
   track(extra.skills);break;
  }
  case "missions":case "faction":{
   m.rows=tasks([kind==="missions"?"mission":"organized"]);m.notice=m.rows.length?"Current "+(kind==="missions"?"mission":"organized crime")+" priorities":"No verified active tasks";
   if(kind==="faction"){const chain=chainStatus(core,now);m.metrics.push(metric("Chain",chain.state==="active"?n(chain.current)+" / "+n(chain.max):chain.state==="cooldown"?"Cooldown":chain.state==="none"?"No active chain observed":chain.state==="verify"?"Verify status":"Unavailable",chain.state==="active"?"Observed timer: "+time(chain.until,now):chain.state==="cooldown"?time(chain.until,now):undefined));}
   m.detail="Deadlines and requirements are API observations; complete actions in the native Torn controls.";track(extra[kind==="missions"?"missions":"organizedcrime"]);break;
  }
  case "travel":{
   const t=rec(rec(coreData("travel",2*MIN))?.travel),carry=rec(rec(data("travelinventory",15*MIN))?.travelinventory),arrival=num(t?.arrival_at);
   m.metrics=[metric("Destination",typeof t?.destination==="string"?t.destination:"Unavailable"),metric("Arrival",t?.time_left===0?"At destination":arrival&&arrival>0?time(arrival*1000,now):"Unavailable"),metric("Wallet",cash(wallet))];
   const capacity=travelCapacity(extra,now);
   if(capacity.free!==undefined)m.metrics.push(metric("Free carry slots",n(capacity.free),n(capacity.total)+" observed slots"));
   else if(capacity.total!==undefined)m.metrics.push(metric("Reported capacity",n(capacity.total),"Free slots unknown"));
   const flight=observedFlight(core,now),last=lastFlight(core,now),entitlement=travelEntitlement(extra,now);
   if(flight)m.metrics.push(metric("Observed flight",flight.method,formatDuration(flight.minutes*60)+" scheduled one-way · API timestamps"));
   else if(last)m.metrics.push(metric("Last reported method",last.method,formatDuration(last.minutes*60)+" scheduled one-way; fee not reported"));
   m.metrics.push(metric("Next flight comparison",entitlement.method,entitlement.reason));
   m.notice="Travel status";m.detail="No foreign shop availability or flight profitability is assumed."+(carry?" Travel inventory is synced.":" Travel inventory unavailable.");track(core.travel);break;
  }
  case "museum":{
   const sets=data("museumCatalogue",48*HOUR)&&data("itemCatalogue",48*HOUR)?museumSets(extra,now):[];
   m.notice=sets.some(s=>(s.completeSets??0)>0)?"Complete collection sets observed":"Collection readiness";
   m.rows=sets.slice(0,4).map(s=>({id:s.name,label:s.name,value:s.completeSets===undefined?"Coverage incomplete":n(s.completeSets)+" sets",detail:s.missing===undefined?"Some item quantities unavailable":n(s.missing)+" missing for one set · "+n(s.points)+" points each"}));m.detail="Collection items are protected by inventory recommendations.";break;
  }
  case "points":{
   m.metrics=[metric("Points",n(num(rec(rec(coreData("money"))?.money)?.points))),metric("Energy",bars.energy?n(bars.energy.current)+" / "+n(bars.energy.maximum):"Unavailable"),metric("Nerve",bars.nerve?n(bars.nerve.current)+" / "+n(bars.nerve.maximum):"Unavailable")];
   m.notice=bars.energy&&bars.energy.current>=bars.energy.maximum?"Energy refill not recommended":"Refill status";
   m.rows=[...tasks(["refill"]),...queue.filter(a=>a.id.startsWith("used:")).map(a=>taskRow(a,now))];m.detail="Only eligible refills are recommended; do not spend points on full or stacked bars.";track(core.bars);break;
  }
  case "racing":{
   const skill=skillRows(data("skills",60*MIN)).find(s=>s.slug==="racing");
   m.notice="Personal racing progression";m.metrics=[metric("Racing skill",n(skill?.level),"API skill, not class or predicted race result")];
   const r=raceSummary(extra,now),tracks=raceRecords(extra,now);
   if(r){m.metrics.push(metric("Own finished races in sample",n(r.sample.length),r.returned+" recent entries · "+r.unknown+" unknown"));m.metrics.push(metric("Observed skill gain",n(r.skillGain),r.skillSamples+" records with gain"));m.metrics.push(metric("Recorded wins / crashes",(r.placementSamples?n(r.wins):"Unavailable")+" / "+(r.crashSamples?n(r.crashes):"Unavailable"),"Known placements: "+r.placementSamples+" · known crash status: "+r.crashSamples));}
   if(tracks)m.rows=tracks.filter(x=>x.bestCar).slice(0,4).map(x=>({id:"track:"+x.id,label:x.name,value:x.bestCar,detail:x.cars+" cars with personal records; timing unit unverified"}));
   m.detail="Recent sampled personal results only, not full race history. Car class in a record does not establish current driver class or upgrades.";track(extra.skills);break;
  }
  case "hospital":case "jail":{
   const status=rec(rec(rec(coreData("basic"))?.profile)?.status),until=num(status?.until);
   m.metrics=[metric("Personal status",typeof status?.state==="string"?status.state:"Unavailable"),metric("Expected release",until&&until>0?time(until*1000,now):"Unavailable")];
   const cd=buildDashboardSnapshot(undefined,undefined,coreData("cooldowns",95_000)).cooldowns.medical;
   if(kind==="hospital")m.metrics.push(metric("Medical cooldown",cd?formatDuration(cd.seconds):"Unavailable","Last API observation"));
   m.notice="Personal status only";m.detail="Confirm eligibility before using any resource. No medication, bail or other action is automated.";m.rows=tasks(["status"]);track(core.basic);break;
  }
  case "company":{
   const c=companyModifiers(data("job",35*MIN),data("jobpoints",20*MIN),data("companies",26*HOUR));
   m.metrics=[metric("Company",c.company??"Unavailable"),metric("Rating",n(c.rating)),metric("Job points",n(c.points))];m.notice=c.confirmed?"Verified passive company perks":"Company perk evidence unavailable";
   m.rows=c.confirmed?[{id:"candy",label:"Candy bonus",value:c.grocery?"Confirmed":"Not established"},{id:"dvd",label:"DVD bonus",value:c.dvd?"Confirmed":"Not established"}]:[];
   m.detail="The guided jump only uses confirmed passive perks; job points are never spent automatically.";track(extra.job);break;
  }
 }
 return m;
}
export function marketCatalogue(extra:Sections,now:number){return fresh(extra.itemCatalogue,now,48*HOUR)?summarizeItemCatalogue(body(extra.itemCatalogue)):[];}
