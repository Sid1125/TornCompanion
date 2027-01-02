import { buildItemMarketUrl, buildNextInventoryUrl, buildTornSelectionUrl, buildUserInventoryUrl, buildUserSelectionUrl, HONOR_CATEGORIES, MEDAL_CATEGORIES } from "./torn-endpoints";
import { hasInventoryRowsSchema, summarizeInventory } from "./inventory";
import { summarizeMarketPrice } from "./market";
import { summarizeItemCatalogue } from "./item-catalogue";
import { VERIFIED_HAPPY_ITEMS, GUIDED_JUMP_CATEGORIES, GUIDED_JUMP_QUOTE_NAMES } from "./happy-items";
import { ApiFailure, RequestGovernor, failureFrom, type ReadResult } from "./request-governor";
import { activityPage, normalizeStats, PROGRESS_NAMES, DETAIL_NAMES, selectLogTypes, summarizeActivity, utcStart, utcDay, type PrivateEvent } from "./activity";
import {projectTravelInventory} from "./travel-planning";
import {projectOwnChain} from "./personal-evidence";
import {projectRaces,projectRacingRecords} from "./racing-evidence";
import {crimeCatalogue,parseCrimeStats,subcrimeCatalogue} from "./crime-stats";
import { crimeScope,crimePage,summarizeCrime } from "./crime-evidence";
import { liquidationQuoteCandidates, stockPayoutQuoteCandidates } from "./portfolio-intelligence";
export type Sections = Record<string, ReadResult>;
export const HAPPY_CATEGORIES = ["Candy", "Booster", "Drug", "Special"] as const;
export const rec = (v: unknown): Record<string, unknown> | undefined => v && typeof v === "object" && !Array.isArray(v) ? v as Record<string,unknown> : undefined;
export const num = (v: unknown): number | undefined => typeof v === "number" && Number.isFinite(v) ? v : undefined;
const min = 60_000;
const hours = 60*min;
const ttl: Record<string, number> = { basic:5*min,bars:30_000,cooldowns:30_000,travel:min,money:5*min,networth:30*min,stocks:5*min,job:30*min,jobpoints:15*min,perks:30*min,refills:5*min,battlestats:15*min,gym:15*min,honors:60*min,merits:30*min,travelinventory:5*min,education:5*min,missions:5*min,organizedcrime:5*min,virus:5*min,skills:15*min,criminalrecord:15*min,property:30*min,workstats:30*min,medals:60*min,races:60*min,racingrecords:60*min };
const publicTtl: Record<string, number> = { stocks:5*min,bank:30*min,items:24*hours,companies:24*hours,honors:24*hours,merits:24*hours,education:24*hours,museum:24*hours,gyms:24*hours,calendar:24*hours,medals:24*hours,logtypes:24*hours,crimes:24*hours };
export function body(s: ReadResult | undefined): unknown { return s?.ok ? s.data : undefined; }
/** Preserve a previous observation only for transient/unknown read failures.
 * Permissions and key changes must never revive earlier private data. */
export function mergeObserved(previous:Sections,next:Sections):Sections{
 const merged:Sections=Object.fromEntries(Object.entries(previous).filter(([k])=>!k.startsWith("sync:group:")));
 for(const [key,value] of Object.entries(next)){
  const prior=previous[key],failure=failureFrom(value);
  if(!value.ok&&prior?.ok&&failure?.kind!=="key"&&failure?.kind!=="permission"&&failure?.kind!=="paused"){
   merged[key]={...prior,stale:true,warning:value.error,failure};
  }else merged[key]=value;
 }
 return merged;
}
export function staleObservations<T extends Sections>(previous:T):T{
 return Object.fromEntries(Object.entries(previous).map(([k,v])=>[k,v.ok?{...v,stale:true,warning:"Worker response unavailable.",failure:{kind:"internal"}}:v])) as T;
}
export async function safeRead(read:()=>Promise<ReadResult>):Promise<ReadResult>{
 try{return await read();}catch(e){
  return e instanceof ApiFailure?{ok:false,error:e.message,errorCode:e.code,failure:e.info}:{ok:false,error:"Selection could not be processed safely; other sections continue.",failure:{kind:"internal"}};
 }
}
export class AccountSync {
  private groupStart=0;
  private groupCursors=new Map<string,string>();
  private previousExtras:Sections={};
  constructor(private governor: RequestGovernor, private key: string, private now=Date.now) {}
  restoreSchedule(raw:unknown){
    const r=rec(raw),start=num(r?.groupStart);
    if(start===undefined||!Number.isInteger(start)||start<0||start>4)return;
    this.groupStart=start;
    this.groupCursors=new Map(Object.entries(rec(r?.cursors)??{}).filter(([k,v])=>["base","quotes","insights","awards","crimeStats"].includes(k)&&typeof v==="string"&&v.length<=100) as Array<[string,string]>);
  }
  scheduleState(){return {groupStart:this.groupStart,cursors:Object.fromEntries(this.groupCursors)};}
  async historicalProgress(days:0|7|30,reserve=5,detail=false):Promise<ReadResult>{
    const permission=await this.permissions();if(!permission.ok)return permission;
    const user=rec(rec(rec(permission.data)?.info)?.selections)?.user;
    if(Array.isArray(user)&&!user.includes("personalstats"))return {ok:false,error:"Personal statistics not included in this API key.",errorCode:16};
    const date=utcStart(this.now())-days*86400_000;
    const u=new URL("https://api.torn.com/v2/user/personalstats");const names=detail?DETAIL_NAMES:PROGRESS_NAMES;u.searchParams.set("stat",names.join(","));
    if(days)u.searchParams.set("timestamp",String(Math.floor(date/1000)));
    return this.governor.read((detail?"progress:detail:":"progress:")+(days?"historic:"+days+":"+utcDay(date):"current"),days?12*hours:30*min,async get=>{
      const payload=await get(u.href);
      if(!Array.isArray(rec(payload)?.personalstats))throw new ApiFailure("Historic statistics schema unavailable.");
      return {personalstats:normalizeStats(payload,[...names])};
    },reserve);
  }
  async journal(dayOffset:0|1,reserve=5,enabled=()=>true):Promise<ReadResult>{
    if(!enabled())return {ok:false,error:"Activity journal is paused."};
    const permission=await this.permissions();if(!permission.ok)return permission;
    const info=rec(rec(permission.data)?.info);
    const users=rec(info?.selections)?.user;
    if(!Array.isArray(users)||!users.includes("log")||typeof rec(rec(info?.access)?.log)?.custom_permissions!=="boolean")
      return {ok:false,error:"Selected activity logs require a compatible Full or Custom key.",errorCode:16};
    if(!enabled())return {ok:false,error:"Activity journal is paused."};
    const catalogue=await this.public("logtypes",reserve);if(!catalogue.ok)return catalogue;
    if(catalogue.stale)return {ok:false,error:"Activity log catalogue is stale."};
    const scope=selectLogTypes(catalogue.data,permission.data);
    if(!scope.types.length)return {ok:false,error:scope.reason??"Activity log scope unavailable.",errorCode:16};
    const now=this.now(),start=utcStart(now)-dayOffset*86400_000, end=Math.min(start+86400_000-1000,Math.floor(now/1000)*1000);
    const ids=scope.types.map(t=>t.id).sort((a,b)=>a-b);
    return this.governor.read("activity:day:"+utcDay(start)+":"+ids.join(","),dayOffset?60*min:5*min,async get=>{
      const events:PrivateEvent[]=[];const seen=new Set<string>();let cursor:string|undefined,complete=false,pages=0,valid=true;
      for(let i=0;i<3;i++){
        if(!enabled())throw new ApiFailure("Activity journal is paused.");
        const u=new URL("https://api.torn.com/v2/user/log");
        u.searchParams.set("log",ids.join(","));u.searchParams.set("from",String(start/1000));u.searchParams.set("limit","100");
        if(cursor)u.searchParams.set("nanostamp",cursor);else u.searchParams.set("to",String(end/1000));
        const page=activityPage(await get(u.href),scope.types,start/1000,end/1000);
        if(!enabled())throw new ApiFailure("Activity journal is paused.");
        pages++;valid=valid&&page.valid;events.push(...page.events);
        if(!page.more){complete=valid;break;}
        if(!page.cursor||seen.has(page.cursor))break;
        seen.add(page.cursor);cursor=page.cursor;
      }
      return summarizeActivity(events,scope.coverage,start,end,complete,pages);
    },reserve);
  }
  /** Independently bounded, explicitly selected crime log evidence. A failed
   * or partial scan cannot displace the gym journal or make readiness claims. */
  async crimeJournal(dayOffset:0|1,reserve=5,enabled=()=>true):Promise<ReadResult>{
    if(!enabled())return {ok:false,error:"Crime evidence is paused.",failure:{kind:"paused"}};
    const permission=await this.permissions();if(!permission.ok)return permission;
    const catalogue=await this.public("logtypes",reserve);if(!catalogue.ok)return catalogue;
    if(catalogue.stale)return {ok:false,error:"Recent log type catalogue required."};
    const scope=crimeScope(catalogue.data,permission.data);
    if(!scope.types.length)return {ok:false,error:"No supported crime outcome log types permitted by this key.",errorCode:16};
    const now=this.now(),start=utcStart(now)-dayOffset*86400_000,end=Math.min(start+86400_000-1000,Math.floor(now/1000)*1000);
    const ids=scope.types.map(t=>t.id).sort((a,b)=>a-b);
    return this.governor.read("crime:day:"+utcDay(start)+":"+ids.join(","),dayOffset?120*min:10*min,async get=>{
      const events:ReturnType<typeof crimePage>["events"]=[],seen=new Set<string>();let cursor:string|undefined,complete=false,pages=0,invalid=0;
      for(let i=0;i<3;i++){
        if(!enabled())throw new ApiFailure("Crime evidence is paused.");
        const u=new URL("https://api.torn.com/v2/user/log");
        u.searchParams.set("log",ids.join(","));u.searchParams.set("from",String(start/1000));u.searchParams.set("limit","100");
        if(cursor)u.searchParams.set("nanostamp",cursor);else u.searchParams.set("to",String(end/1000));
        const page=crimePage(await get(u.href),scope.types,start/1000,end/1000);
        if(!enabled())throw new ApiFailure("Crime evidence is paused.");
        pages++;invalid+=page.invalid;events.push(...page.events);
        if(!page.more){complete=true;break;}if(!page.cursor||seen.has(page.cursor))break;seen.add(page.cursor);cursor=page.cursor;
      }
      return summarizeCrime(events,start,end,complete,scope.permitted,scope.expected,invalid,pages);
    },reserve);
  }
  /** Only IDs returned in a fresh official crime catalogue; no player IDs. */
  async crimeStats(crimeId:number,defs:ReturnType<typeof crimeCatalogue>,isSubcrime=false,enabled=()=>true):Promise<ReadResult>{
    if(!enabled())return {ok:false,error:"Crime progress reads are paused.",failure:{kind:"paused"}};
    if(!defs?.some(d=>d.id===crimeId))return {ok:false,error:"Crime catalogue identity unavailable.",failure:{kind:"schema"}};
    const info=await this.permissions();if(!info.ok)return info;
    const scopes=rec(rec(rec(info.data)?.info)?.selections)?.user;
    if(info.stale||!Array.isArray(scopes)||!scopes.includes("crimes"))return {ok:false,error:"Personal crime statistics permission unavailable.",errorCode:16};
    return this.governor.read((isSubcrime?"torn:subcrime:":"user:crime-stat:")+crimeId,isSubcrime?24*hours:60*min,async get=>{
      if(!enabled())throw new ApiFailure("Crime progress reads are paused.");
      const raw=await get("https://api.torn.com/v2/"+(isSubcrime?"torn/"+crimeId+"/subcrimes":"user/"+crimeId+"/crimes"));
      if(!enabled())throw new ApiFailure("Crime progress reads are paused.");
      if(isSubcrime){if(!subcrimeCatalogue(raw))throw new ApiFailure("Unrecognized subcrime catalogue schema.");return raw;}
      const p=parseCrimeStats(raw,defs.find(d=>d.id===crimeId));if(!p)throw new ApiFailure("Unrecognized personal crime statistics schema.");
      // Keep aggregate counters, never raw unique IDs/rewards or miscellaneous fields.
      return {summary:p};
    },5);
  }
  async factionContribution(enabled=()=>true):Promise<ReadResult>{
    if(!enabled())return {ok:false,error:"Faction contribution paused.",failure:{kind:"paused"}};
    const permission=await this.permissions();if(!permission.ok)return permission;
    const info=rec(rec(permission.data)?.info),owner=rec(info?.user),scopes=rec(info?.selections)?.faction;
    if(permission.stale||!Array.isArray(scopes)||!scopes.includes("chainreport")||!Number.isSafeInteger(owner?.id))return {ok:false,error:"Own chain report permission unavailable.",errorCode:16};
    if(owner?.faction_id===null)return {ok:true,data:{contribution:null},updatedAt:this.now(),stale:false};
    const faction=num(owner?.faction_id),id=num(owner?.id);
    if(!faction||!id||!Number.isSafeInteger(faction)||!Number.isSafeInteger(id))return {ok:false,error:"Verified own faction unavailable.",failure:{kind:"schema"}};
    return this.governor.read("faction:own-chain:"+faction,30*min,async get=>{
      if(!enabled())throw new ApiFailure("Faction contribution paused.",undefined,{kind:"paused"});
      const raw=await get("https://api.torn.com/v2/faction/chainreport");
      if(!enabled())throw new ApiFailure("Faction contribution paused.",undefined,{kind:"paused"});
      const contribution=projectOwnChain(raw,id,faction,this.now());
      if(!contribution)throw new ApiFailure("Own chain report could not be reconciled.");
      return {contribution};
    },5);
  }
  async permissions() { return this.governor.read("key:info", 30*min, get => get("https://api.torn.com/v2/key/info")); }
  async user(selection: string, category?: string, reserve=0): Promise<ReadResult> {
    const url = buildUserSelectionUrl(selection, this.key,category);
    const permissions = await this.permissions();
    if(!permissions.ok){
      const f=failureFrom(permissions);
      if(f?.kind!=="permission"&&f?.kind!=="key"){
        const cached=await this.governor.peek("user:"+selection+(category?":"+category.toLowerCase():""),ttl[selection]??15*min);
        if(cached?.ok)return {...cached,stale:true,warning:permissions.error,failure:f};
      }
      return permissions;
    }
    const available = rec(rec(rec(permissions.data)?.info)?.selections)?.user;
    if (Array.isArray(available) && !available.includes(selection)) return { ok:false,error:"Not included in this API key.",errorCode:16 };
    return this.governor.read("user:"+selection+(category?":"+category.toLowerCase():""),ttl[selection]??15*min, async get=>{
      const payload=await get(url);
      // A syntactically valid JSON object is not necessarily a usable core
      // response. Retain last known observation on schema drift with stale flag.
      const expected:Record<string,string>={basic:"profile",bars:"bars",cooldowns:"cooldowns",travel:"travel",money:"money"};
      if(expected[selection]&&!rec(rec(payload)?.[expected[selection]]))throw new ApiFailure("Unrecognized "+selection+" response schema.");
      if(selection==="races"){
        const owner=num(rec(rec(rec(permissions.data)?.info)?.user)?.id);
        const p=owner!==undefined?projectRaces(payload,owner):undefined;if(!p)throw new ApiFailure("Unrecognized personal racing history.");return p;
      }
      if(selection==="racingrecords"){
        const tracks=projectRacingRecords(payload);if(!tracks)throw new ApiFailure("Unrecognized personal racing records.");return {tracks};
      }
      if(selection==="travelinventory"){
        const result=projectTravelInventory(payload);if(!result)throw new ApiFailure("Unrecognized travel inventory slot schema.");return result;
      }
      if(selection==="organizedcrime"){
        const root=rec(payload),crime=rec(root?.organizedCrime);
        if(root?.organizedCrime===null)return {organizedCrime:null};
        if(!crime)throw new ApiFailure("Unrecognized personal organized crime schema.");
        const owner=num(rec(rec(rec(permissions.data)?.info)?.user)?.id);
        // Private data from other slots never leaves the worker. Preserve only
        // own position and requirement used by readiness and protection.
        const own=Array.isArray(crime.slots)&&owner!==undefined?crime.slots.filter(raw=>num(rec(rec(raw)?.user)?.id)===owner):[];
        const slots=own.length===1?own.map(raw=>{const s=rec(raw),need=rec(s?.item_requirement);return {position:s?.position,item_requirement:need?{id:need.id,is_available:need.is_available,is_reusable:need.is_reusable}:null,user:{id:owner}};}):[];
        return {organizedCrime:{id:crime.id,name:crime.name,status:crime.status,ready_at:crime.ready_at,expired_at:crime.expired_at,difficulty:crime.difficulty,slots}};
      }
      return payload;
    },reserve);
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
    const basic=await safeRead(()=>this.user("basic"));
    if(!basic.ok && basic.errorCode===2) return { basic,bars:basic,cooldowns:basic };
    const [bars,cooldowns,travel,money]=await Promise.all(["bars","cooldowns","travel","money"].map(s=>safeRead(()=>this.user(s))));
    return { basic,bars,cooldowns,travel,money };
  }
  /** Narrow, rate-governed reads for the off-page Happy Jump watcher. */
  async jumpInputs():Promise<Sections>{
    const out:Sections={};
    const jobs=[...GUIDED_JUMP_CATEGORIES.map(c=>["inventory:"+c,()=>this.inventory(c,8)] as const),
      ["itemCatalogue",()=>this.public("items",8)] as const,["job",()=>this.user("job",undefined,8)] as const,["companies",()=>this.public("companies",8)] as const];
    for(const [k,read] of jobs)out[k]=await safeRead(read);
    const catalogue=summarizeItemCatalogue(body(out.itemCatalogue));
    const owned=GUIDED_JUMP_CATEGORIES.flatMap(c=>summarizeInventory(body(out["inventory:"+c])));
    const names=GUIDED_JUMP_QUOTE_NAMES;
    const ids=[...new Set(names.flatMap(name=>{const id=catalogue.find(x=>x.name===name)?.id??owned.find(x=>x.name===name)?.id;return id?[id]:[];}))];
    for(const id of ids)out["quote:"+id]=await safeRead(()=>this.quote(id,8));
    return out;
  }
  async extras(includeHonors: boolean, travel?: unknown, options:{activityLogs?:boolean;crimeEvidence?:boolean;crimeEnabled?:()=>boolean;progressSync?:boolean;activityEnabled?:()=>boolean;progressEnabled?:()=>boolean;watchIds?:readonly number[];keepIds?:readonly number[]}={}): Promise<Sections> {
    const out: Sections={};
    const pairs = [
      ...["networth","stocks","job","jobpoints","perks","refills","battlestats","gym","travelinventory","merits"].map(s=>[s,()=>this.user(s,undefined,5)] as const),
      ...[["stockCatalogue","stocks"],["bankRates","bank"],["itemCatalogue","items"],["companies","companies"]].map(([k,s])=>[k,()=>this.public(s,5)] as const),
      ...HAPPY_CATEGORIES.map(c=>["inventory:"+c,()=>this.inventory(c,5)] as const),
      ...["education","missions","organizedcrime","virus","skills","criminalrecord","property","workstats"].map(s=>[s,()=>this.user(s,undefined,5)] as const),
      ...[["educationCatalogue","education"],["museumCatalogue","museum"],["gymCatalogue","gyms"],["calendarCatalogue","calendar"]].map(([k,s])=>[k,()=>this.public(s,5)] as const),
      ...["Collectible","Flower","Plushie","Artifact","Medical","Alcohol","Energy Drink","Supply Pack","Other","Enhancer","Tool"].map(c=>["inventory:"+c,()=>this.inventory(c,5)] as const)
    ];
    // Fair rotation avoids permanently starving low-priority reads at small budgets.
    // All sections are returned every pass; cache hits are free, and unfinished
    // groups resume at the first deferred key. Core reads retain reserved slots.
    let deferred=false;
    const run=async(group:string,jobs:ReadonlyArray<readonly [string,()=>Promise<ReadResult>]>)=>{
      if(!jobs.length)return;
      const index=jobs.findIndex(([key])=>key===this.groupCursors.get(group)),start=Math.max(0,index);
      let resume:string|undefined;
      for(const [key,read] of [...jobs.slice(start),...jobs.slice(0,start)]){
        const result=await safeRead(read);out[key]=result;
        if(!resume&&(!result.ok&&result.errorCode===5||result.ok&&result.stale&&/budget|deferred|cooling down/i.test(result.warning??""))){resume=key;deferred=true;}
      }
      if(resume)this.groupCursors.set(group,resume);else this.groupCursors.delete(group);
    };
    const quoteJobs=async()=>{
      const observed={...this.previousExtras,...out};
      // Worker can be recreated between foreground minute ticks. Rebuild
      // candidate context from cache without spending the rotating request slots.
      const hydrate=async(key:string,id:string,ttlMs:number)=>{
        if(observed[key]?.ok||["key","permission"].includes(failureFrom(observed[key])?.kind??""))return;
        const cached=await this.governor.peek(id,ttlMs);
        if(cached)observed[key]=cached;
      };
      await hydrate("itemCatalogue","torn:items",publicTtl.items);
      await hydrate("museumCatalogue","torn:museum",publicTtl.museum);
      await hydrate("stockCatalogue","torn:stocks",publicTtl.stocks);
      await hydrate("stocks","user:stocks",ttl.stocks);
      for(const category of [...HAPPY_CATEGORIES,"Flower","Plushie","Artifact","Collectible","Other","Supply Pack"])
        await hydrate("inventory:"+category,"inventory:"+category.toLowerCase(),15*min);
      const catalog=summarizeItemCatalogue(body(observed.itemCatalogue));
      const owned=HAPPY_CATEGORIES.flatMap(c=>summarizeInventory(body(observed["inventory:"+c])));
      const preferred=["Xanax","Ecstasy","Erotic DVD","Feathery Hotel Coupon","Big Box of Chocolate Bars","Bag of Chocolate Truffles","Bag of Humbugs","Birthday Cupcake","Drug Pack","Bag of Candy Kisses","Bag of Sherbet","Jawbreaker","Pixie Sticks"];
      const recognized=new Set(VERIFIED_HAPPY_ITEMS.map(x=>x.name.toLowerCase()));
      const names=[...new Set([...preferred,...owned.filter(i=>recognized.has(i.name.toLowerCase())).map(i=>i.name)])].slice(0,16);
      const rows=rec(body(observed.itemCatalogue))?.items;
      const destination=rec(rec(travel)?.travel)?.destination;
      if(Array.isArray(rows)){
        const candidates=rows.map(rec).flatMap(item=>{
          const value=rec(item?.value),price=num(value?.market_price);
          if(typeof item?.name!=="string"||price===undefined||!Array.isArray(value?.shops)||!["Plushie","Flower","Candy","Other"].includes(String(item.type)))return [];
          return value.shops.map(rec).flatMap(shop=>{
            const buy=num(shop?.buy_price),country=shop?.country;
            return buy!==undefined&&buy>0&&typeof country==="string"&&(destination==="Torn"||country===destination||country==="Torn")&&price*.95>buy?[{name:item.name as string,spread:price*.95-buy,country}]:[];
          });
        }).sort((a,b)=>b.spread-a.spread);
        const local=candidates.filter(x=>x.country==="Torn").slice(0,2),abroad=candidates.filter(x=>x.country!=="Torn").slice(0,3);
        names.push(...new Set([...local,...abroad].map(x=>x.name).filter(x=>!names.includes(x))));
      }
      const ids=[...new Set([...names.flatMap(name=>{
        const id=catalog.find(i=>i.name.toLowerCase()===name.toLowerCase())?.id??owned.find(i=>i.name.toLowerCase()===name.toLowerCase())?.id;
        return id?[id]:[];
      }),...liquidationQuoteCandidates(observed,this.now(),options.keepIds),...stockPayoutQuoteCandidates(observed,this.now()),...(observed.itemCatalogue?.ok&&!observed.itemCatalogue.stale?(options.watchIds??[]).slice(0,8).filter(id=>catalog.some(i=>i.id===id)):[])])];
      await run("quotes",ids.map(id=>["quote:"+id,()=>this.quote(id,5)] as const));
    };
    const awards: Array<readonly [string,()=>Promise<ReadResult>]>=[];
    if(includeHonors){
      awards.push(["honors",()=>this.user("honors",undefined,5)],["medals",()=>this.user("medals",undefined,5)],["meritCatalogue",()=>this.public("merits",5)]);
      for(let i=0;i<Math.max(HONOR_CATEGORIES.length,MEDAL_CATEGORIES.length);i++){
        if(i<MEDAL_CATEGORIES.length){const c=MEDAL_CATEGORIES[i];awards.push(["medal:"+c,()=>this.user("medals",c,5)]);}
        if(i<HONOR_CATEGORIES.length){const c=HONOR_CATEGORIES[i];awards.push(["honor:"+c,()=>this.user("honors",c,5)]);}
      }
    }
    const insights:Array<readonly [string,()=>Promise<ReadResult>]>=[];
    if(options.progressSync!==false)for(const days of [0,7,30] as const)insights.push([days?"progress"+days:"progressCurrent",()=>options.progressEnabled?.()===false?Promise.resolve({ok:false,error:"Historical progress paused."}):this.historicalProgress(days)]);
    if(options.activityLogs!==false)insights.push(["activityToday",()=>this.journal(0,5,options.activityEnabled)],["activityYesterday",()=>this.journal(1,5,options.activityEnabled)]);
    if(options.activityLogs!==false&&options.crimeEvidence===true)insights.push(["crimeToday",()=>this.crimeJournal(0,5,options.crimeEnabled)],["crimeYesterday",()=>this.crimeJournal(1,5,options.crimeEnabled)]);
    if(options.progressSync!==false)insights.push(["racing",()=>options.progressEnabled?.()===false?Promise.resolve({ok:false,error:"Personal racing insight paused."}):this.user("races",undefined,5)],["racingrecords",()=>options.progressEnabled?.()===false?Promise.resolve({ok:false,error:"Personal racing insight paused."}):this.user("racingrecords",undefined,5)]);
    if(options.progressSync!==false){for(const days of [0,7,30] as const)insights.push([days?"progressDetail"+days:"progressDetailCurrent",()=>options.progressEnabled?.()===false?Promise.resolve({ok:false,error:"Historical progress paused.",failure:{kind:"paused"}}):this.historicalProgress(days,5,true)]);insights.push(["ownChain",()=>this.factionContribution(options.progressEnabled)]);}
    const crimeJobs=async()=>{
      if(options.progressSync===false||options.progressEnabled?.()===false)return;
      const info=await this.permissions(),scope=rec(rec(rec(body(info))?.info)?.selections)?.user;
      if(!info.ok||info.stale||!Array.isArray(scope)||!scope.includes("crimes")){out.crimeCatalogue={ok:false,error:"Personal crime statistics permission unavailable.",errorCode:16};return;}
      const cat=out.crimeCatalogue=await safeRead(()=>this.governor.read("torn:crimes",24*hours,async get=>{
        const data=await get("https://api.torn.com/v2/torn/crimes");if(!crimeCatalogue(data))throw new ApiFailure("Unrecognized crimes catalogue.");return data;
      },5));
      const defs=cat.ok&&!cat.stale?crimeCatalogue(cat.data):undefined;if(!defs)return;
      const enabled=()=>options.progressEnabled?.()!==false;
      await run("crimeStats",defs.flatMap(d=>[["crimeStat:"+d.id,()=>this.crimeStats(d.id,defs,false,enabled)],["subcrime:"+d.id,()=>this.crimeStats(d.id,defs,true,enabled)]] as const));
    };
    const groups=[()=>run("base",pairs),quoteJobs,()=>run("insights",insights),()=>run("awards",awards)];
    // Do not alter the existing fairness schedule for keys without this scope.
    if(options.progressSync!==false&&options.progressEnabled?.()!==false){
      const info=await this.permissions(),scope=rec(rec(rec(body(info))?.info)?.selections)?.user;
      if(info.ok&&!info.stale&&Array.isArray(scope)&&scope.includes("crimes"))groups.push(crimeJobs);
      else out.crimeCatalogue={ok:false,error:"Personal crime statistics permission unavailable.",errorCode:16};
    }
    for(let i=0;i<groups.length;i++){
      const index=(i+this.groupStart)%groups.length;
      try{await groups[index]();}catch{out["sync:group:"+index]={ok:false,error:"Optional sync group could not be processed; remaining groups continue.",failure:{kind:"internal"}};deferred=true;}
    }
    if(deferred)this.groupStart=(this.groupStart+1)%groups.length;else this.groupStart=0;
    this.previousExtras=out;
    return out;
  }
}
