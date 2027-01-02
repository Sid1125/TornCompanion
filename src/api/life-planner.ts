import { body, num, rec, type Sections } from "./account-sync";
import { buildDashboardSnapshot } from "./dashboard";
import { summarizeInventory } from "./inventory";
import type { ReadResult } from "./request-governor";
export type PlannerCategory = "education"|"mission"|"organized"|"virus"|"stock"|"status"|"museum"|"calendar"|"refill";
export interface PlannerTask {id:string;category:PlannerCategory;title:string;detail:string;priority:number;dueAt?:number;url:string;event:string;observedAt:number}
const T="https://www.torn.com/";
export const array=(v:unknown):Record<string,unknown>[]=>Array.isArray(v)?v.flatMap(x=>{const r=rec(x);return r?[r]:[]}):[];
export const fresh=(r:ReadResult|undefined, now=Date.now(), maxAge=30*60_000):r is Extract<ReadResult,{ok:true}>=>!!r?.ok&&!r.stale&&now-r.updatedAt>=0&&now-r.updatedAt<=maxAge;
const text=(v:unknown)=>typeof v==="string"?v:undefined;
const stamp=(v:unknown)=>{const n=num(v);return n!==undefined&&n>0?n*1000:undefined;};
const dollars=(n:number)=>"$"+Math.round(n).toLocaleString();
export interface Course {id:number;name:string;subject:string;cost:number;duration?:number;effect?:string;prerequisites:number[];eligible:boolean;complete:boolean;active:boolean}
export function educationPlan(user:unknown, catalogue:unknown) {
  const state=rec(rec(user)?.education);
  if(!state||!Array.isArray(state.complete)||state.complete.some(x=>!Number.isSafeInteger(x)))return undefined;
  const done=new Set(state.complete as number[]), current=rec(state.current), currentId=num(current?.id);
  const courses=array(rec(catalogue)?.education).flatMap(subject=>array(subject.courses).flatMap(c=>{
    const id=num(c.id),name=text(c.name),p=rec(c.prerequisites),cost=num(p?.cost);
    if(id===undefined||!name||cost===undefined||cost<0||!Array.isArray(p?.courses)||p.courses.some(x=>!Number.isSafeInteger(x)))return [];
    const prerequisites=p.courses as number[];
    return [{id,name,subject:text(subject.name)??"Education",cost,duration:num(c.duration),effect:text(rec(c.rewards)?.effect),prerequisites,eligible:!done.has(id)&&id!==currentId&&prerequisites.every(x=>done.has(x)),complete:done.has(id),active:id===currentId}];
  }));
  return {completed:done.size,currentId,currentName:courses.find(c=>c.id===currentId)?.name,currentUntil:stamp(current?.until),idle:state.current===null,courses,eligible:courses.filter(c=>c.eligible).sort((a,b)=>(a.duration??Infinity)-(b.duration??Infinity)||a.cost-b.cost||a.name.localeCompare(b.name))};
}
export const MUSEUM_CATEGORIES=["Flower","Plushie","Artifact"] as const;
export interface MuseumSet {name:string;points:number;items:{id:number;name:string;quantity?:number}[];completeSets?:number;missing?:number}
export function museumSets(extra:Sections,now=Date.now()):MuseumSet[] {
  const cat=extra.itemCatalogue;
  if(!cat?.ok)return [];
  const definitions=new Map(array(rec(cat.data)?.items).flatMap(r=>{const id=num(r.id);return id===undefined?[]:[[id,r] as const]}));
  // Never treat an unseen category, truncated page or unavailable quantity as zero.
  const quantities=new Map<number,number>();
  const covered=new Set<string>();
  const inventoryKeys=Object.keys(extra).filter(k=>k.startsWith("inventory:"));
  for(const k of inventoryKeys){const r=extra[k];if(!fresh(r,now,30*60_000)||rec(r.data)?.schemaRecognised!==true||rec(r.data)?.truncated===true)continue;
    const rows=summarizeInventory(r.data);if(rows.some(i=>i.id===undefined||i.quantity===undefined||i.quantity<0))continue;
    covered.add(k.slice(10));for(const i of rows)quantities.set(i.id!,(quantities.get(i.id!)??0)+i.quantity!);
  }
  const mappedType=(v:unknown)=>v==="Armor"?"Defensive":v;
  return array(rec(body(extra.museumCatalogue))?.museum).flatMap(set=>{
    const name=text(set.name),points=num(set.points);if(!name||points===undefined||points<0||!Array.isArray(set.items)||!set.items.length||set.items.some(x=>!Number.isSafeInteger(x)))return [];
    const items=(set.items as number[]).map(id=>{const d=definitions.get(id);const cat=mappedType(d?.type);return {id,name:text(d?.name)??"Item #"+id,quantity:typeof cat==="string"&&covered.has(cat)?quantities.get(id)??0:undefined};});
    const known=items.every(i=>i.quantity!==undefined), requirement=new Map<number,number>();for(const i of items)requirement.set(i.id,(requirement.get(i.id)??0)+1);
    const completeSets=known?Math.min(...[...requirement].map(([id,n])=>Math.floor((quantities.get(id)??0)/n))):undefined;
    const missing=known?[...requirement].reduce((sum,[id,n])=>sum+Math.max(0,n-(quantities.get(id)??0)),0):undefined;
    return [{name,points,items,completeSets,missing}];
  }).sort((a,b)=>(b.completeSets??-1)-(a.completeSets??-1)||(a.missing??Infinity)-(b.missing??Infinity)||a.name.localeCompare(b.name));
}
export function stockBenefits(user:unknown,catalogue:unknown){
  const defs=new Map(array(rec(catalogue)?.stocks).flatMap(s=>{const id=num(s.id);return id===undefined?[]:[[id,s] as const]}));
  return array(rec(user)?.stocks).flatMap(s=>{const id=num(s.id),bonus=rec(s.bonus);if(id===undefined||!bonus||typeof bonus.available!=="boolean")return [];
    const def=defs.get(id),description=rec(def?.bonus),shares=num(s.shares);
    if(shares===undefined||shares<=0)return [];
    const price=num(rec(def?.market)?.price), tx=array(s.transactions);
    const known=Array.isArray(s.transactions)&&tx.length===s.transactions.length&&tx.length>0&&tx.every(t=>num(t.shares)!>0&&num(t.price)!>=0)&&tx.reduce((a,t)=>a+num(t.shares)!,0)===shares;
    const basis=known?tx.reduce((sum,t)=>sum+num(t.shares)!*num(t.price)!,0):undefined;
    const net=price!==undefined?shares*price*.999:undefined;
    return [{id,name:text(def?.name)??"Stock #"+id,description:text(description?.description),shares,available:bonus.available,increment:num(bonus.increment),progress:num(bonus.progress),frequency:num(bonus.frequency),passive:typeof description?.passive==="boolean"?description.passive:undefined,price,basis,net,unrealized:net!==undefined&&basis!==undefined?net-basis:undefined}];
  });
}
export function skillRows(payload:unknown) {
  return array(rec(payload)?.skills).flatMap(r=>{const name=text(r.name),slug=text(r.slug),level=num(r.level);return name&&slug&&level!==undefined&&level>=0?[{name,slug,level}]:[]}).sort((a,b)=>b.level-a.level);
}
export function gymOptions(user:unknown,catalogue:unknown) {
  const u=rec(rec(user)?.gym), current=num(u?.id);if(!u||!Array.isArray(u.unlocked_gyms))return [];
  const allowed=new Set(array(u.unlocked_gyms).filter(g=>g.available===true).map(g=>num(g.id)));
  return array(rec(catalogue)?.gyms).flatMap(g=>{const id=num(g.id),name=text(g.name),m=rec(g.modifiers);
    if(id===undefined||!name||!m||(!allowed.has(id)&&id!==current))return [];
    const stats=Object.fromEntries(["strength","speed","defense","dexterity"].flatMap(k=>{const n=num(m[k]);return n===undefined?[]:[[k,n]];}));
    return [{id,name,current:id===current,stats,energyCost:num(g.energy_cost),cost:num(g.cost)}];
  });
}
export function derivePlannerTasks(core:Sections,extra:Sections,now=Date.now()):PlannerTask[] {
  const out:PlannerTask[]=[];
  const add=(category:PlannerCategory,id:string,title:string,detail:string,priority:number,url:string,obs:number,dueAt?:number,event?:string)=>out.push({id:category+":"+id,category,title,detail,priority,url:T+url,observedAt:obs,dueAt,event:event??category+":"+id+":"+(dueAt??"current")});
  const b=core.basic, status=rec(rec(rec(body(b))?.profile)?.status);
  const statusState=text(status?.state), statusUntil=stamp(status?.until);
  const travel=rec(rec(body(core.travel))?.travel);
  const playable=fresh(b,now,6*60_000)&&statusState?.toLowerCase()==="okay"&&fresh(core.travel,now,2*60_000)&&travel?.destination==="Torn"&&travel.time_left===0;
  const restricted=statusState==="Hospital"||statusState==="Jail"||statusState==="Traveling"||statusState==="Abroad"||statusState==="Federal";
  if(fresh(b,now,10*60_000)&&statusUntil!==undefined&&(statusState==="Hospital"||statusState==="Jail")){
    add("status","release",statusState+" release",statusUntil<=now?"Check your current status":"Expected release time from Torn",98,statusState==="Hospital"?"hospitalview.php":"jailview.php",b.updatedAt,statusUntil,"status:"+statusState+":"+statusUntil);
  }
  const edu=extra.education, ep=educationPlan(body(edu),fresh(extra.educationCatalogue,now,48*3600_000)?body(extra.educationCatalogue):undefined);
  if(fresh(edu,now)&&ep){
    if(ep.currentUntil!==undefined) add("education","completion","Education: "+(ep.currentName??"Current course"),ep.currentUntil<=now?"Course expected complete — verify in Torn":"Current course completion",ep.currentUntil<=now?99:56,"page.php?sid=education",edu.updatedAt,ep.currentUntil,"edu:"+ep.currentId+":"+ep.currentUntil);
    else if(ep.idle&&!restricted){const wallet=fresh(core.money,now,6*60_000)?num(rec(rec(body(core.money))?.money)?.wallet):undefined, eligible=ep.eligible.filter(c=>wallet!==undefined&&c.cost<=wallet);
      const next=eligible[0];add("education","idle","Education slot idle",next?"Eligible: "+next.name+" · "+dollars(next.cost)+" base enrollment cost":ep.courses.length?"Check prerequisites and affordability":"Check available courses in Torn",next&&playable?84:25,"page.php?sid=education",edu.updatedAt,undefined,"edu:idle");}
  }
  const missions=extra.missions;
  if(fresh(missions,now)){
    const m=rec(rec(missions.data)?.missions);
    for(const giver of array(m?.givers))for(const c of array(giver.contracts)){
      const title=text(c.title), state=text(c.status),expiry=stamp(c.expires_at),created=num(c.created_at);
      if(!title||created===undefined||(state!=="Accepted"&&state!=="Available"))continue;
      const id=String(num(giver.id)??0)+":"+created+":"+title.slice(0,40), hours=expiry===undefined?Infinity:(expiry-now)/3600000;
      add("mission",id,title,state==="Accepted"?(hours<=0?"Deadline elapsed; verify status":"Accepted contract · "+(text(c.difficulty)??"difficulty unavailable")):"Available contract · "+(text(c.difficulty)??"difficulty unavailable"),state==="Accepted"?(hours<=2?94:74):34,"page.php?sid=missions",missions.updatedAt,state==="Accepted"?expiry:undefined,"mission:"+id+":"+state+":"+expiry);
    }
  }
  const oc=extra.organizedcrime, crime=rec(rec(body(oc))?.organizedCrime);
  if(fresh(oc,now)){
    if(rec(oc.data)?.organizedCrime===null&&!restricted&&rec(rec(body(b))?.profile)?.faction!==null)add("organized","join","Check faction organized crimes","No active organized crime reported. Review faction eligibility.",42,"factions.php?step=your&type=1",oc.updatedAt,undefined,"oc:none");
    const id=num(crime?.id),name=text(crime?.name),state=text(crime?.status),ready=stamp(crime?.ready_at);
    if(id!==undefined&&name&&["Recruiting","Planning"].includes(state??"")){
      const ownId=num(rec(rec(body(core.basic))?.profile)?.id),slots=array(crime?.slots),slot=ownId===undefined?undefined:slots.find(s=>num(rec(s.user)?.id)===ownId);
      const need=rec(slot?.item_requirement);
      if(need?.is_available===false){const itemId=num(need.id),def=array(rec(body(extra.itemCatalogue))?.items).find(i=>num(i.id)===itemId);add("organized","item:"+id,"Organized crime supply missing",(text(def?.name)??("Required item #"+(itemId??"?")))+" · "+name,92,"factions.php?step=your&type=1",oc.updatedAt,undefined,"oc:item:"+id+":"+itemId);}
      if(slot&&(!stamp(crime?.expired_at)||stamp(crime?.expired_at)!>now))add("organized","ready:"+id,name,state+" · "+(text(slot.position)??"assigned slot")+" · verify other prerequisites",ready!==undefined&&ready<=now?93:70,"factions.php?step=your&type=1",oc.updatedAt,ready,"oc:"+id+":"+state+":"+ready);
    }
  }
  const virus=extra.virus, v=rec(rec(body(virus))?.virus), until=stamp(v?.until);
  if(fresh(virus,now)&&until!==undefined)add("virus","completion",text(rec(v?.item)?.name)??"Virus programming",until<=now?"Expected complete — verify in Torn":"Programming completion",until<=now?81:45,"pc.php",virus.updatedAt,until,"virus:"+until);
  const stocks=extra.stocks;
  if(fresh(stocks,now,15*60_000)&&fresh(extra.stockCatalogue,now,15*60_000))for(const s of stockBenefits(stocks.data,body(extra.stockCatalogue)))if(s.available&&s.passive===false)add("stock",String(s.id),"Claim "+s.name+" benefit",s.description??"Torn reports that the benefit is available.",90,"page.php?sid=stocks",stocks.updatedAt,undefined,"stock:"+s.id+":available");
  const ref=extra.refills, refills=rec(rec(body(ref))?.refills);
  const snap=buildDashboardSnapshot(body(core.basic),body(core.bars),body(core.cooldowns));
  const points=fresh(core.money,now,6*60_000)?num(rec(rec(body(core.money))?.money)?.points):undefined;
  if(fresh(ref,now,15*60_000)&&refills&&playable&&fresh(core.bars,now,95_000)&&points!==undefined&&points>=30)
    for(const k of ["energy","nerve"] as const){const bar=snap.bars[k];if(refills[k]===false&&bar&&bar.current<bar.maximum&&bar.current<=bar.maximum*.25)
      add("refill",k,"Review "+k+" refill","Unused today · "+bar.current+"/"+bar.maximum+" · at least 30 points available; confirm current cost.",k==="energy"?58:44,"page.php?sid=points",ref.updatedAt,undefined,"refill:"+k+":"+new Date(now).toISOString().slice(0,10));}
  if(fresh(extra.museumCatalogue,now,48*3600_000)&&!restricted)for(const s of museumSets(extra,now))if(s.completeSets!==undefined&&s.completeSets>0)add("museum",s.name,"Complete "+s.name+" set",s.completeSets+" complete sets · "+(s.completeSets*s.points).toLocaleString()+" catalogue points (check museum eligibility)",65,"museum.php",now,undefined,"museum:"+s.name+":"+s.completeSets);
  const calendar=extra.calendarCatalogue;
  if(fresh(calendar,now,48*3600_000)){const c=rec(rec(calendar.data)?.calendar);for(const event of [...array(c?.events),...array(c?.competitions)]){
    const title=text(event.title),start=stamp(event.start),end=stamp(event.end);if(!title||start===undefined||end===undefined||end<now||event.fixed_start_time!==true)continue;
    if(start<=now+7*86400_000)add("calendar",title,title,start<=now?"Scheduled event underway":"Scheduled start",start<=now?49:35,"index.php",calendar.updatedAt,start,"event:"+title+":"+start);
  }}
  return out.sort((a,b)=>b.priority-a.priority||(a.dueAt??Infinity)-(b.dueAt??Infinity)||a.title.localeCompare(b.title));
}
