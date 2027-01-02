import {jumpHeadline} from "./hud/Glance";
import {toggleKeep,toggleWatch,MAX_KEEP,MAX_WATCH,type GoalProfile} from "../api/goal-profile";
import {TradeReview} from "./hud/TradeReview";
import {trainingDirection} from "../api/goal-intelligence";
import React,{useEffect,useMemo,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {pageKind,marketItemId,marketItemUrl,contextModel,contextualQuote,contextualAwards,contextualGyms,marketCatalogue,type PageKind,type ContextView,type ContextRow} from "../api/page-context";
import {capitalPlan,stockBudget} from "../api/capital-plan";
import {travelScenarios,TRAVEL_REFERENCE} from "../api/travel-planning";
import {formatDuration} from "../api/dashboard";
import type {Sections} from "../api/account-sync";
import {ownedInventoryValues,reservedInventoryIds,stockPayoutCandidates} from "../api/portfolio-intelligence";
import type {JumpGuide} from "../api/jump-guide";
import type {CompanionAction} from "../api/action-queue";
import {nativeBadgeModel} from "../api/native-badges";
import {mountNativeBadges,type BadgeStatus} from "./native-badges";
import {nativePlacement,activePage,type MountDiagnostic,type Placement} from "./native-layout";
import {INLINE_MODULES} from "../api/account-settings";
import {contextFreshness,coverageSummary,type NativeDiagnostic} from "../api/native-health";
import css from "./contextual.css?inline";
import {Mark} from "./hud/Design";
import type {CompanionTheme} from "../api/account-settings";

const HOST_ID="torn-companion-inline";
type Mount={kind:PageKind;root:HTMLElement;host:HTMLElement;placement:Placement;itemId?:number};
/** Mount lifecycle and diagnostics are tab-local; no DOM-derived information
 * is stored, sent to the worker or used for account requests. */
export function useContextMount(enabled:boolean,modules?:Partial<Record<PageKind,boolean>>){
 const [mount,setMount]=useState<Mount>(),[status,setStatus]=useState<MountDiagnostic>({reason:"waiting-shell"});
 const mask=INLINE_MODULES.map(k=>modules?.[k]!==false?"1":"0").join("");
 useEffect(()=>{
  let current:Mount|undefined,last:{kind:PageKind;anchor:HTMLElement}|undefined,timer:number|undefined,stopped=false;
  function report(next:MountDiagnostic){setStatus(prev=>prev.kind===next.kind&&prev.reason===next.reason&&prev.adapter===next.adapter?prev:next);}
  function remove(){if(current){current.host.remove();current=undefined;setMount(undefined);}}
  function update(){
   timer=undefined;if(stopped)return;
   const kind=pageKind(location.href);
   if(!enabled){remove();report({kind,reason:"disabled"});return;}
   if(!kind){remove();report({reason:"unsupported-route"});return;}
   if(mask[INLINE_MODULES.indexOf(kind)]==="0"){remove();report({kind,reason:"module-disabled"});return;}
   if(!activePage()){remove();report({kind,reason:"inactive"});return;}
   const {placement,reason}=nativePlacement(kind),itemId=marketItemId(location.href);
   if(!placement){remove();report({kind,reason});return;}
   const {anchor,position,scope,adapter}=placement;
   // pushState may precede a framework render: do not reuse the previous
   // module's still-visible heading as evidence of the new page.
   if(last&&last.kind!==kind&&last.anchor===anchor){remove();report({kind,reason:"waiting-anchor"});return;}
   if(current?.kind===kind&&current.placement.anchor===anchor&&current.placement.scope===scope&&current.placement.position===position&&current.host.isConnected&&current.host.parentElement===anchor.parentElement&&!!(anchor.compareDocumentPosition(current.host)&(position==="afterend"?Node.DOCUMENT_POSITION_FOLLOWING:Node.DOCUMENT_POSITION_PRECEDING))){
    if(current.itemId!==itemId){current={...current,itemId};setMount(current);}
    report({kind,reason:"mounted",adapter});return;
   }
   remove();
   // Do not touch foreign/orphan hosts; expose the reason rather than double
   // injecting. A full tab refresh clears an orphan from an extension reload.
   if(document.getElementById(HOST_ID)){report({kind,reason:"duplicate-host"});return;}
   const host=document.createElement("div");host.id=HOST_ID;
   host.style.cssText="display:block;min-width:0;max-width:100%;box-sizing:border-box;margin:2px 0 4px;position:relative;";
   const shadow=host.attachShadow({mode:"closed"}),style=document.createElement("style"),root=document.createElement("div");
   style.textContent=css;shadow.append(style,root);
   // The host is a sibling of the verified title or app root.
   anchor.insertAdjacentElement(position,host);
   if(!host.isConnected){host.remove();report({kind,reason:"waiting-anchor"});return;}
   current={kind,host,root,placement,itemId};last={kind,anchor};setMount(current);report({kind,reason:"mounted",adapter});
  }
  function schedule(){if(timer===undefined&&!stopped)timer=window.setTimeout(update,120);}
  function pause(){if(timer!==undefined){clearTimeout(timer);timer=undefined;}if(!activePage()){const kind=pageKind(location.href);remove();report({kind,reason:!enabled?"disabled":!kind?"unsupported-route":mask[INLINE_MODULES.indexOf(kind)]==="0"?"module-disabled":"inactive"});}else schedule();}
  const observer=new MutationObserver(records=>{
    if(activePage()&&records.some(record=>[...record.addedNodes,...record.removedNodes].some(node=>!(node instanceof Element&&node.hasAttribute("data-tc-native-badge")))))schedule();
  });
  // Structural reads only on the foreground page. The poll observes the local
  // URL and allows pushState/delayed rendering without replacing Torn history.
  if(enabled)observer.observe(document.documentElement,{childList:true,subtree:true});
  const tick=window.setInterval(()=>{if(activePage())schedule();},1000);
  window.addEventListener("popstate",schedule);window.addEventListener("hashchange",schedule);window.addEventListener("focus",schedule);window.addEventListener("blur",pause);
  document.addEventListener("visibilitychange",pause);schedule();
  return ()=>{stopped=true;if(timer!==undefined)clearTimeout(timer);clearInterval(tick);observer.disconnect();window.removeEventListener("popstate",schedule);window.removeEventListener("hashchange",schedule);window.removeEventListener("focus",schedule);window.removeEventListener("blur",pause);document.removeEventListener("visibilitychange",pause);remove();};
 },[enabled,mask]);
 return {mount,status};
}
interface Props{
 enabled:boolean;onDiagnostic?:(status:NativeDiagnostic)=>void;theme?:CompanionTheme;nativeBadges?:boolean;compact?:boolean;modules?:Partial<Record<PageKind,boolean>>;connected:boolean;loading:boolean;core:Sections;extra:Sections;jump:JumpGuide;queue:CompanionAction[];now:number;
 profile:GoalProfile;profileReady:boolean;profileBusy:boolean;saveProfile:(p:GoalProfile)=>Promise<boolean>;
 open:(view:ContextView)=>void;quote:(id:number,automatic?:boolean)=>Promise<boolean>;quoteLoading?:number;autoSync:boolean;
}
function Row({row,open}:{row:ContextRow;open:Props["open"]}){
 return <div className="tcx-row"><div><strong>{row.label}</strong>{row.detail&&<small>{row.detail}</small>}</div><div className="tcx-row-end">{row.value&&<b>{row.value}</b>}{row.url&&<a href={row.url} target="_blank" rel="noopener noreferrer">{row.linkLabel??"Review ↗"}</a>}{!row.url&&row.view&&<button type="button" onClick={()=>open(row.view!)}>Review</button>}</div>{row.percent!==undefined&&<div className="tcx-meter" role="progressbar" aria-label={row.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(row.percent*10)/10}><i style={{width:Math.max(0,Math.min(100,row.percent))+"%"}}/></div>}</div>;
}
const dollars=(x:number|undefined)=>x===undefined?"Unavailable":"$"+Math.round(x).toLocaleString("en-US");
function ItemLookup({kind,extra,core,now,jump,quote,quoteLoading,routeItemId,autoSync,profile,profileReady,profileBusy,saveProfile}:{kind:"items"|"market";extra:Sections;core:Sections;now:number;jump:JumpGuide;quote:Props["quote"];quoteLoading?:number;routeItemId?:number;autoSync:boolean;profile:GoalProfile;profileReady:boolean;profileBusy:boolean;saveProfile:Props["saveProfile"]}){
 const [search,setSearch]=useState(""),[chosen,setChosen]=useState<number|undefined>(routeItemId),[message,setMessage]=useState("");
 useEffect(()=>{setChosen(routeItemId);setSearch("");setMessage("");},[routeItemId]);
 const minute=Math.floor(now/60_000);
 const inv=useMemo(()=>ownedInventoryValues(extra,now,profile.keepIds,reservedInventoryIds(core,extra)),[core,extra,minute,profile.keepIds]);
 const catalogue=useMemo(()=>marketCatalogue(extra,now),[extra,minute]);
 const needed=useMemo(()=>new Set(jump.supplies.filter(s=>s.needed>0&&s.id!==undefined).map(s=>s.id!)),[jump.supplies]);
 const [filter,setFilter]=useState<"all"|"needed"|"review"|"protected">("all");
 const ownedMatches=inv.filter(i=>(filter==="all"||filter==="needed"&&needed.has(i.id)||filter==="review"&&!i.protected||filter==="protected"&&i.protected)&&i.name.toLowerCase().includes(search.toLowerCase().trim()));
 const matches=kind==="items"?ownedMatches:catalogue.filter(i=>search.trim().length>0&&i.name.toLowerCase().includes(search.toLowerCase().trim()));
 const item=chosen===undefined?undefined:catalogue.find(i=>i.id===chosen)??inv.find(i=>i.id===chosen);
 const owned=inv.find(i=>i.id===chosen),q=contextualQuote(chosen===undefined?undefined:extra["quote:"+chosen],now);
 // One governed automatic quote attempt for the item the user opened.
 // Catalogue validation prevents arbitrary IDs. No background navigation.
 const routeItem=catalogue.find(i=>i.id===routeItemId);

 const featured=jump.supplies.filter(s=>s.id!==undefined).slice(0,4).map(s=>({id:s.id!,name:s.name}));
 const defaults=[...featured,...inv.filter(i=>!i.protected).slice(0,4)].filter((item,index,all)=>all.findIndex(i=>i.id===item.id)===index).slice(0,5);
 const options=kind==="market"&&!search.trim()?defaults:matches.slice(0,8);
 async function fetchQuote(id:number){setMessage("");const ok=await quote(id);if(!ok)setMessage("Quote unavailable. Check the sync status or try again later.");}
 const spending=capitalPlan(core,extra,jump,profile,now).discretionary;
 const result=item&&<div className="tcx-item-result">
    <div className="tcx-lookup-head"><strong>{item.name}</strong>{kind==="items"&&<a href={marketItemUrl(item.id)} target="_blank" rel="noopener noreferrer">Open market ↗</a>}<button type="button" disabled={quoteLoading!==undefined} onClick={()=>void fetchQuote(item.id)}>{quoteLoading===item.id?"Checking…":"Check API price"}</button></div>
    <small>{owned?owned.quantity.toLocaleString()+" owned · "+(owned.protected?"Protected: "+owned.reason:"Reviewable · "+owned.reason):"Owned quantity not verified"}</small>
    {q?<><div className="tcx-price"><b>{dollars(q.price)} each</b><span>{q.quantity.toLocaleString()} at lowest price · {Math.max(0,Math.floor((now-q.at)/60_000))}m old</span></div><small>Listing snapshot, not guaranteed execution or resale. {owned?.shopNet!==undefined?"Shop estimate "+dollars(owned.shopNet)+". ":""}{owned?.quotedNet!==undefined?"Net listing proxy "+dollars(owned.quotedNet)+" for owned quantity (5% fee assumption).":""}</small></>:<small>No recent, quantity-verified listing. Catalogue values are not buy prices.</small>}
    {q&&kind==="market"&&<small>{spending.available===undefined?spending.reason:("Cash after goal reserves "+dollars(spending.available)+" · at most "+Math.min(q.quantity,Math.floor(spending.available/q.price)).toLocaleString()+" at observed lowest price. "+spending.reason)}</small>}
    <div className="tcx-filters">
      <button type="button" disabled={!profileReady||profileBusy||(!profile.watch.some(w=>w.id===item.id)&&profile.watch.length>=MAX_WATCH)} aria-pressed={profile.watch.some(w=>w.id===item.id)} onClick={()=>void saveProfile(toggleWatch(profile,item.id))}>{profile.watch.some(w=>w.id===item.id)?"Watching · remove":"Watch price"}</button>
      {owned&&<button type="button" disabled={!profileReady||profileBusy||(!profile.keepIds.includes(item.id)&&profile.keepIds.length>=MAX_KEEP)} aria-pressed={profile.keepIds.includes(item.id)} onClick={()=>void saveProfile(toggleKeep(profile,item.id))}>{profile.keepIds.includes(item.id)?"Kept · remove":"Keep item"}</button>}
    </div>{kind==="market"&&<TradeReview key={item.id} itemId={item.id} core={core} extra={extra} jump={jump} profile={profile} now={now} inline/>}{message&&<small role="status">{message}</small>}
   </div>;
 const controls=<>
   <label className="tcx-search"><span>Search {kind==="items"?"owned inventory":"item catalogue"}</span><input type="search" value={search} onChange={e=>{setSearch(e.target.value);setChosen(undefined);setMessage("");}} placeholder={kind==="items"?"Item name…":"e.g. Xanax"} /></label>
   {kind==="items"&&<div className="tcx-filters" aria-label="Inventory filter">{(["all","needed","review","protected"] as const).map(f=><button type="button" key={f} aria-pressed={f===filter} onClick={()=>{setFilter(f);setChosen(undefined);}}>{f==="all"?"All":f==="needed"?"Jump supplies":f==="review"?"Reviewable":"Protected"}</button>)}</div>}
   <div className="tcx-options">{options.map(i=><button type="button" key={i.id} aria-pressed={i.id===chosen} onClick={()=>{setChosen(i.id);setMessage("");}}>{i.name}{"quantity" in i?" × "+i.quantity:""}</button>)}</div>
   {!options.length&&<small>{kind==="market"&&!search.trim()?"Search a name to look up a verified catalogue item.":kind==="items"?"No matching items in synced categories.":"No matching catalogue items."}</small>}
   {matches.length>8&&<small>First 8 matches. Refine the search to narrow results.</small>}
 </>;
 return <div className="tcx-lookup"><div className="tcx-lookup-head"><strong>{kind==="items"?"Owned item lookup":routeItem?"Current market item":"Find an item quote"}</strong><small>{kind==="items"?"Synced personal stock only":"API catalogue"}</small></div>
   {kind==="market"&&routeItemId!==undefined&&!routeItem&&<small>Opened item ID is not in the recent API catalogue; no automatic quote requested.</small>}
   {routeItem&&kind==="market"?<><small>Opened in Torn: {routeItem.name} · {autoSync?"automatic API quote":"automatic quote paused"}</small>{result}<details className="tcx-details"><summary>Look up another item</summary>{controls}</details></>:<>{controls}{result}</>}

 </div>;
}
function GymComparison({extra,now,profile}:{extra:Sections;now:number;profile:GoalProfile}){
 const direction=trainingDirection(extra,profile,now);
 const [stat,setStat]=useState<"strength"|"defense"|"speed"|"dexterity">(direction?.stat??"strength");
 const gyms=contextualGyms(extra,now).filter(g=>g.stats[stat]!==undefined).sort((a,b)=>b.stats[stat]-a.stats[stat]||a.name.localeCompare(b.name));
 return <details className="tcx-details"><summary>Compare unlocked gym modifiers</summary>{direction&&<small>Personal direction: {direction.stat} · {direction.reason}</small>}
 <label className="tcx-search"><span>Stat to compare</span><select value={stat} onChange={e=>setStat(e.target.value as typeof stat)}>{(["strength","defense","speed","dexterity"] as const).map(s=><option key={s} value={s}>{s[0].toUpperCase()+s.slice(1)}</option>)}</select></label>
 {gyms.length?gyms.slice(0,5).map(g=><div key={g.id} className="tcx-row"><strong>{g.name}{g.current?" · Current":""}</strong><div className="tcx-row-end"><b>{g.stats[stat]} modifier</b><small>{g.energyCost===undefined?"Energy cost unknown":g.energyCost+" E per train"}</small></div></div>):<small>Recent gym unlocks and catalogue modifiers are required.</small>}
 <small>Modifier comparison only; actual gains depend on happiness and other factors. Switch gyms manually if desired.</small></details>;
}
function AwardSearch({extra,now,open}:{extra:Sections;now:number;open:Props["open"]}){
 const [query,setQuery]=useState("");
 const found=contextualAwards(extra,now).filter(a=>a.name.toLowerCase().includes(query.trim().toLowerCase())||a.description?.toLowerCase().includes(query.trim().toLowerCase()));
 return <details className="tcx-details"><summary>Search verified remaining awards</summary><label className="tcx-search"><span>Award name or requirement</span><input type="search" placeholder="e.g. Soldier" value={query} onChange={e=>setQuery(e.target.value)}/></label>
 {found.slice(0,6).map(a=><Row key={(a.kind??"honor")+a.id} row={{id:String(a.id),label:a.name,value:a.remaining.toLocaleString()+" remaining",detail:a.progressLabel+" · "+a.percent+"% · "+a.effort,percent:a.percent}} open={open}/>)}
 {!found.length&&<small>No matching verified incomplete progress. Unknown and earned awards are in the workspace.</small>}
 {found.length>6&&<small>Showing 6 of {found.length}. Refine your search.</small>}</details>;
}
function StockComparison({props}:{props:Props}){
 const capital=capitalPlan(props.core,props.extra,props.jump,props.profile,props.now),spending=capital.discretionary;
 const [longTerm,setLongTerm]=useState(false);
 const rows=useMemo(()=>stockPayoutCandidates(props.extra,props.core,props.now),[props.extra,props.core,Math.floor(props.now/60000)]);
 const funded=rows.filter(r=>stockBudget(capital,r.id)!>=r.capital);
 const other=rows.filter(r=>!funded.includes(r)).sort((a,b)=>a.capital-b.capital);
 return <details className="tcx-details"><summary>Compare next benefit blocks</summary>
 <small>{spending.available!==undefined?"Available for other purchases: "+dollars(spending.available)+". ":""}{spending.reason}</small>
 {!funded.length&&<small>No verified affordable next blocks after goal reservations.</small>}
 <label className="tcx-search"><span>Include longer-term goals</span><input type="checkbox" checked={longTerm} onChange={e=>setLongTerm(e.target.checked)}/></label>
 {[...funded,...(longTerm?other:[])].slice(0,6).map(r=><div className="tcx-row" key={r.id}><div><strong>{r.name} · {r.benefit}</strong><small>{r.ownedShares.toLocaleString()} held · {r.totalTargetShares.toLocaleString()} total target · {r.remainingShares.toLocaleString()} remaining</small><small>{r.incrementShares.toLocaleString()} shares in next block · {r.days}d cycle · price observed {new Date(r.priceAt).toLocaleTimeString()}</small></div><div className="tcx-row-end"><b>{dollars(r.capital)}</b><small>{stockBudget(capital,r.id)===undefined?"Spendable cash unknown":r.capital>stockBudget(capital,r.id)!?dollars(r.capital-stockBudget(capital,r.id)!)+" shortfall":"Within reserved budget"}</small><small>{r.annualYield!==undefined?r.annualYield.toFixed(2)+"% est. annual payout on full block":"Payout estimate unknown"}</small></div></div>)}
 <small>Observed prices and item-listing proxies; execution, resale and returns are not guaranteed. Share-price changes and sale fees can reduce returns.</small>
 </details>;
}
function TravelComparison({props}:{props:Props}){
 const plan=useMemo(()=>travelScenarios(props.core,props.extra,props.jump,props.queue,props.now,props.profile.cashFloor,capitalPlan(props.core,props.extra,props.jump,props.profile,props.now).discretionary),[props.core,props.extra,props.jump,props.queue,props.profile,Math.floor(props.now/60000)]);
 return <details className="tcx-details"><summary>Compare conditional travel trades</summary>
 <small>{plan.reason} {plan.capacity!==undefined?"· "+plan.capacity+" observed free slots.":""}</small>
 {plan.rows.map(r=><div key={r.destination+":"+r.itemId} className="tcx-row"><div><strong>{r.destination} · {r.name} × {r.quantity}</strong><small>{formatDuration(r.roundTripMinutes*60)} {r.method} flight time (round trip) · {dollars(r.cost)} total cost incl. {dollars(r.flightAllowance)} published flight allowance · {dollars(r.buyPrice)} catalogue buy / {dollars(r.listingPrice)} listing proxy each</small><small>{r.methodEvidence}</small><small>Quote observed {new Date(r.quoteAt).toLocaleTimeString()} · assumed 5% selling fee · {r.quoteQuantity.toLocaleString()} quantity at lowest listing (supply, not demand) · foreign stock unverified</small>{r.warnings.map(w=><small key={w}>⚠ {w}</small>)}</div><div className="tcx-row-end"><b>{dollars(r.net)} proxy net</b><small>{dollars(r.perHour)}/flight hour</small><small>Break-even {dollars(r.breakEven)}/item · if resale price falls 10%: {dollars(r.stressNet)} net ({dollars(r.stressPerHour)}/flight hour)</small></div></div>)}
 <small>Do not assume items will be available or sell. Personal travel method, perks, waiting time and current charges may differ. <a href={TRAVEL_REFERENCE} target="_blank" rel="noopener noreferrer">Published travel reference ↗</a></small></details>;
}
function Panel({kind,props,routeItemId}:{kind:PageKind;props:Props;routeItemId?:number}){
 const [collapsed,setCollapsed]=useState(true);
 useEffect(()=>{let live=true;void chrome.storage.local.get("tc:inline-expanded").then(v=>{if(live&&!props.compact)setCollapsed(v["tc:inline-expanded"]?.[kind]!==true);}).catch(()=>undefined);return()=>{live=false;};},[kind,props.compact]);
 const toggle=()=>{const next=!collapsed;setCollapsed(next);void chrome.storage.local.get("tc:inline-expanded").then(v=>chrome.storage.local.set({"tc:inline-expanded":{...v["tc:inline-expanded"],[kind]:!next}})).catch(()=>undefined);};
 const model=useMemo(()=>contextModel(kind,props.core,props.extra,props.jump,props.queue,props.now,props.profile),[kind,props.core,props.extra,props.jump,props.queue,props.profile,Math.floor(props.now/5000)]);
 const selectedMarket=kind==="market"&&routeItemId!==undefined;
 const coverage=contextFreshness(kind,props.core,props.extra,props.now);
 const visibleRows=kind==="gym"?model.rows.filter(r=>r.id!=="gym"):selectedMarket?[]:model.rows.slice(0,2);
 const remaining=kind==="gym"||selectedMarket?[]:model.rows.slice(2);
 const lookup=<ItemLookup kind={kind==="items"?"items":"market"} extra={props.extra} core={props.core} now={props.now} jump={props.jump} quote={props.quote} quoteLoading={props.quoteLoading} routeItemId={routeItemId} autoSync={props.autoSync} profile={props.profile} profileReady={props.profileReady} profileBusy={props.profileBusy} saveProfile={props.saveProfile}/>;
 const value=(label:string)=>model.metrics.find(m=>m.label===label)?.value;
 const row=model.rows[0];
 const condensed=kind==="gym"?(props.jump.energy!==undefined&&props.jump.energy>=props.jump.energyTarget?"Stacked · ":"")+jumpHeadline(props.jump).title
  :kind==="market"?selectedMarket?"Selected item · review quote":"Owned quantities & price review"
  :kind==="awards"&&row?row.label+" · "+(row.value??"review")
  :kind==="bank"&&value("Maturity")&&value("Maturity")!=="Unavailable"?"Bank maturity · "+value("Maturity")
  :kind==="travel"&&value("Destination")&&value("Destination")!=="Unavailable"?value("Destination")+" · "+value("Arrival")
  :kind==="racing"&&row?row.label+" · personal record"
  :kind==="education"&&value("Current course")&&value("Current course")!=="Unavailable"?value("Current course")+" · "+(model.metrics.find(m=>m.label==="Current course")?.detail??"check course")
  :kind==="company"&&value("Job points")&&value("Job points")!=="Unavailable"?value("Job points")+" job points · review perks"
  :kind==="points"?model.notice??"Review refills"
  :kind==="missions"||kind==="faction"?row?row.label+(row.value?" · "+row.value:""):model.notice??model.title
  :kind==="hospital"||kind==="jail"?value("Personal status")+" · "+value("Expected release")
  :model.notice??row?.label??model.title;
 return <section className={"tcx-panel"+(collapsed?" tcx-inline-only":"")} data-kind={kind} data-theme={props.theme??"dark"} aria-label={model.title}>
   <header className="tcx-header"><div><Mark/><strong title={collapsed?condensed:model.title}>{collapsed?(props.connected?condensed:"Connect Companion"):model.title}</strong>{!collapsed&&<span className="tcx-source">Companion · API</span>}</div><div>{collapsed&&kind==="gym"&&props.jump.url&&<a className="tcx-inline-action" href={props.jump.url} target="_blank" rel="noopener noreferrer">Review ↗</a>}<button type="button" onClick={()=>props.open(props.connected?model.view:"settings")} title="Open workspace">Details ↗</button><button type="button" aria-expanded={!collapsed} aria-controls="tcx-body" onClick={toggle}>{collapsed?"Expand":"Collapse"}</button></div></header>
   {!collapsed&&<div id="tcx-body" className="tcx-body">
    {!props.connected?<div className="tcx-notice"><div><strong>Connect your Torn account</strong><small>Read-only account guidance. Key entry stays in the extension workspace.</small></div><button type="button" className="tcx-primary" onClick={()=>props.open("settings")}>Connect securely</button></div>:<>
    {coverage.some(r=>r.state!=="fresh")&&<small role="status" className="tcx-coverage">{props.loading?"Syncing account. ":""}{coverageSummary(coverage)}. Unavailable observations are not assumed; check sync or open Details.</small>}
    {!selectedMarket&&<div className={"tcx-notice tcx-"+(model.tone??"neutral")}><div><strong>{model.notice??(props.loading?"Checking account…":"No verified observation yet")}</strong>{model.detail&&<small>{model.detail}</small>}</div>{model.action&&<button type="button" className="tcx-primary" onClick={()=>props.open(model.action!.view??model.view)}>{model.action.label} →</button>}</div>}
    {model.metrics.length>0&&<div className="tcx-metrics">{model.metrics.filter(m=>!selectedMarket||m.label==="Wallet").map(m=><div key={m.label} className="tcx-metric"><small>{m.label}</small><strong>{m.value}</strong>{m.detail&&<small>{m.detail}</small>}{m.percent!==undefined&&<div className="tcx-meter" role="progressbar" aria-label={m.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(m.percent)}><i style={{width:Math.max(0,Math.min(100,m.percent))+"%"}}/></div>}</div>)}</div>}
    {visibleRows.length>0&&<div className="tcx-rows">{visibleRows.map(row=><Row row={row} key={row.id} open={props.open}/>)}</div>}
    {remaining.length>0&&<details className="tcx-details"><summary>{remaining.length} more {kind==="items"||kind==="market"?"items":"observations"}</summary>{remaining.map(row=><Row row={row} key={row.id} open={props.open}/>)}</details>}
    {kind==="gym"&&<GymComparison extra={props.extra} now={props.now} profile={props.profile}/>}
    {kind==="awards"&&<AwardSearch extra={props.extra} now={props.now} open={props.open}/>}
    {kind==="travel"&&<TravelComparison props={props}/>}
    {kind==="stocks"&&<StockComparison props={props}/>}
    {kind==="market"&&lookup}{kind==="items"&&<details className="tcx-details"><summary>Search owned items &amp; prices</summary>{lookup}</details>}
    <footer>{props.loading?"Syncing account · ":model.observedAt?"Observed "+new Date(model.observedAt).toLocaleTimeString()+" · ":""}Read-only guidance; Torn controls remain manual.</footer></>}
   </div>}
 </section>;
}
export function ContextualCompanion(props:Props){
 const {mount,status}=useContextMount(props.enabled,props.modules);
 const current=useRef(props);current.current=props;
 const automaticAttempts=useRef(new Map<number,number>());
 const requestQuote=async(id:number,automatic?:boolean)=>{if(automatic){if(!current.current.autoSync||current.current.quoteLoading!==undefined||!activePage())return false;const at=automaticAttempts.current.get(id);if(at!==undefined&&Date.now()-at<10*60_000)return false;automaticAttempts.current.set(id,Date.now());if(automaticAttempts.current.size>100)automaticAttempts.current.delete(automaticAttempts.current.keys().next().value!);}return current.current.quote(id,automatic);};
 const projection=useRef<{input:unknown[];rows:ReturnType<typeof nativeBadgeModel>}|undefined>(undefined);
 const [badge,setBadge]=useState<{kind?:PageKind;state:BadgeStatus}>({state:"waiting-panel"});
 const kind=mount?.kind,scope=mount?.placement.scope;
 useEffect(()=>{
   if(kind!=="market"||!props.connected||!props.autoSync||props.quoteLoading!==undefined||!mount?.itemId||!activePage())return;
   const id=mount.itemId;if(!marketCatalogue(props.extra,props.now).some(i=>i.id===id)||contextualQuote(props.extra["quote:"+id],props.now))return;
   void requestQuote(id,true);
 },[kind,mount?.itemId,props.connected,props.autoSync,props.quoteLoading,props.extra,Math.floor(props.now/60000)]);

 useEffect(()=>{
   const publish=(state:BadgeStatus)=>setBadge(previous=>previous.kind===kind&&previous.state===state?previous:{kind,state});
   if(!kind||!scope){publish("waiting-panel");return;}
   if(props.nativeBadges===false){publish("disabled");return;}
   if(!props.connected){publish("disconnected");return;}
   return mountNativeBadges(kind,scope,()=>{const p=current.current;if(!p.connected)return [];const input=[kind,p.core,p.extra,p.profile,p.jump.title,p.jump.stage,p.jump.energy,p.jump.supplies.map(s=>s.id+":"+s.needed).join(","),Math.floor(p.now/60000),p.queue.map(a=>a.id+":"+a.phase+":"+a.title).join("|")];if(!projection.current||input.some((v,i)=>v!==projection.current!.input[i]))projection.current={input,rows:nativeBadgeModel(kind,p.core,p.extra,p.jump,p.queue,p.now,p.profile)};return projection.current.rows;},v=>current.current.open(v),()=>current.current.theme??"dark",publish);
 },[kind,scope,props.connected,props.nativeBadges]);
 useEffect(()=>{props.onDiagnostic?.({...status,badges:badge.kind===status.kind?badge.state:"waiting-panel"});},[status,badge,props.onDiagnostic]);
 return mount?createPortal(<Panel key={mount.kind} kind={mount.kind} props={{...props,quote:requestQuote}} routeItemId={mount.itemId}/>,mount.root):null;
}
