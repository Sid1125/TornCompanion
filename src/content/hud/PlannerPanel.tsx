import React from "react";
import { body, rec, num, type Sections } from "../../api/account-sync";
import { derivePlannerTasks, educationPlan, gymOptions, museumSets, skillRows, stockBenefits, fresh, type PlannerTask } from "../../api/life-planner";
import { formatDuration } from "../../api/dashboard";
import { summarizeItemCatalogue } from "../../api/item-catalogue";
import type { QuoteObservation, SkillObservation } from "../../shared/history-client";
import type { ReminderRecord } from "../../api/reminders";
import type { CompanionSettings } from "../../api/account-settings";
import {sectionTTL} from "../../api/sync-snapshot";
import {FAILURE_LABELS,type FailureInfo,type FailureKind} from "../../api/request-governor";
import type { MarketPriceSummary } from "../../api/market";
export interface Health {queued?:number;permissions?:number;nextEligibleAt?:number;blockedBy?:FailureKind;metrics?:Array<{endpoint:string;ttl:number;hits:number;misses:number;requests:number;lastFetch?:number;lastAttempt?:number;reason?:string;failure?:FailureInfo}>;auxiliaryWarning?:string;used:number;budget:number;blockedUntil:number;core:Record<string,{ok:boolean;updatedAt?:number;stale?:boolean;errorCode?:number;failure?:FailureInfo}>;extras:Record<string,{ok:boolean;updatedAt?:number;stale?:boolean;errorCode?:number;failure?:FailureInfo}>}
const money=(n:number|undefined)=>n===undefined?"Unavailable":"$"+Math.round(n).toLocaleString();
const due=(t:number|undefined,now:number)=>t===undefined?"Review":t<=now?"Due / verify":formatDuration(Math.ceil((t-now)/1000));
const observed=(n:number|undefined)=>n===undefined?"Not observed":new Date(n).toLocaleString();
function Link({url,label="Open Torn"}:{url:string;label?:string}){return <a className="tc-text-link" href={url} target="_blank" rel="noreferrer">{label} ↗</a>}
function Task({task,now}:{task:PlannerTask;now:number}){
 return <div className="tc-task"><div className="tc-task-main"><strong>{task.title}</strong><small>{task.detail}</small><small>{task.category} · {observed(task.observedAt)}</small></div><div className="tc-task-side"><span className={task.priority>=90?"tc-time tc-time-urgent":"tc-time"}>{due(task.dueAt,now)}</span><Link url={task.url} label="Review"/></div></div>;
}
export function HealthPanel({health,now}:{health?:Health;now:number}){
 if(!health)return <p className="tc-muted">Sync health appears after a connection is checked.</p>;
 const records=[...Object.entries(health.core),...Object.entries(health.extras)],ok=records.filter(([,v])=>v.ok&&!v.stale).length,stale=records.filter(([,v])=>v.ok&&v.stale).length,unavailable=records.length-ok-stale;
 return <section className="tc-intel-card">
  <div className="tc-intel-heading"><strong>Sync health</strong><span>{health.used}/{health.budget} calls · rolling minute</span></div>
  <div className="tc-progress-track"><div style={{width:Math.min(100,health.used/Math.max(1,health.budget)*100)+"%"}}/></div>
  <div className="tc-mini-grid"><div><small>Fresh sections</small><strong>{ok}</strong></div><div><small>Cached stale</small><strong>{stale}</strong></div><div><small>Deferred / unavailable</small><strong>{unavailable}</strong></div></div>
  {health.auxiliaryWarning&&<p className="tc-section-warning">{health.auxiliaryWarning} · API data is retained.</p>}
  {health.blockedUntil>now&&<p className="tc-section-warning">{health.blockedBy==="rate-limit"?"Torn throttling":health.blockedBy==="offline"?"Offline backoff":"API backoff"} · retry after {formatDuration((health.blockedUntil-now)/1000)}</p>}
  {!!health.queued&&<p className="tc-muted">Optional queue: {health.queued} · {health.nextEligibleAt?"next eligible check ~"+formatDuration(Math.max(0,(health.nextEligibleAt-now)/1000)):"waiting for budget"} (not completion time)</p>}
  {!!health.permissions&&<p className="tc-muted">Permission unavailable: {health.permissions} · scope review only if needed</p>}
  <details className="tc-advanced"><summary>Endpoint observations</summary>{records.map(([k,v])=><div className="tc-health-row" key={k}><span>{k.replace(/^(quote|crimeStat|subcrime):\d+$/,"$1")} · TTL {formatDuration(sectionTTL(k)/1000)}</span><small>{v.ok?(v.stale?"Cached · ":"Observed · ")+observed(v.updatedAt)+(v.failure?" · "+FAILURE_LABELS[v.failure.kind]:""):v.failure?FAILURE_LABELS[v.failure.kind]:v.errorCode===16?"Permission unavailable":v.errorCode===5?"Rate limit (unclassified)":"Unavailable"}</small></div>)}</details>
  {health.metrics?.length?<details className="tc-advanced"><summary>Request counters & retry</summary>{health.metrics.map((m,i)=><div className="tc-health-row" key={i}><span>{m.endpoint} · {m.requests} fetches · {m.hits} hits / {m.misses} misses</span><small>TTL {formatDuration(m.ttl/1000)} · {m.lastFetch?observed(m.lastFetch):"No successful fetch"} · {m.reason??"—"}{m.failure?" · "+FAILURE_LABELS[m.failure.kind]+(m.failure.retryAt?" · retry "+observed(m.failure.retryAt):""):""}</small></div>)}</details>:null}
 </section>
}
export function AlertPanel({reminders,settings,now,onAction,onJump}:{reminders:Record<string,ReminderRecord>;settings:CompanionSettings;now:number;onAction:(id:string,action:"snooze"|"dismiss"|"resume",minutes?:number)=>void;onJump?:()=>void}){
 const all=Object.values(reminders).sort((a,b)=>(a.snoozeUntil??a.dueAt)-(b.snoozeUntil??b.dueAt));
 const [filter,setFilter]=React.useState(0);
 const groups=[
  {name:"Upcoming",rows:all.filter(r=>!r.delivered&&(!r.snoozeUntil||r.snoozeUntil<=now))},
  {name:"Snoozed",rows:all.filter(r=>!r.delivered&&!!r.snoozeUntil&&r.snoozeUntil>now)},
  {name:"History",rows:all.filter(r=>r.delivered)}
 ];
 const row=(r:ReminderRecord)=><div className="tc-task tc-inbox-row" key={r.id}><div className="tc-task-main"><strong>{r.label}</strong><small title={observed(r.snoozeUntil??r.dueAt)}>{r.dismissed?"Dismissed":r.delivered?"Delivered":due(r.snoozeUntil??r.dueAt,now)}</small>{r.id==="jump"&&onJump?<button className="tc-link-button" onClick={onJump}>View guided jump</button>:<Link url={r.url} label="Review in Torn"/>}</div><div className="tc-task-side">{r.delivered?<button className="tc-secondary" disabled={!settings.notifications} onClick={()=>onAction(r.id,"resume")}>Resume</button>:<><button className="tc-secondary" disabled={!settings.notifications} onClick={()=>onAction(r.id,"snooze",15)}>Snooze 15m</button><button className="tc-secondary" onClick={()=>onAction(r.id,"dismiss")}>Dismiss</button></>}</div></div>;
 return <section className="tc-intel-card"><div className="tc-intel-heading"><strong>Notification inbox</strong><span>{settings.notifications?"":"Paused"}</span></div>
 <nav className="tc-filter-row" aria-label="Notification filters">{groups.map((g,i)=><button key={g.name} className="tc-secondary" aria-pressed={filter===i} onClick={()=>setFilter(i)}>{g.name} ({g.rows.length})</button>)}</nav>
 {groups[filter].rows.length?groups[filter].rows.map(row):<p className="tc-muted">{filter===0?"No upcoming reminders.":filter===1?"No snoozed reminders.":"No delivered reminders."}</p>}
 </section>;
}
export function MarketWatch({extra,history,now}:{extra:Sections;history:QuoteObservation[];now:number}){
 const [showAll,setShowAll]=React.useState(false);
 const names=new Map(summarizeItemCatalogue(body(extra.itemCatalogue)).map(i=>[i.id,i.name]));
 const rows=Object.entries(extra).filter(([k,r])=>k.startsWith("quote:")&&r.ok).flatMap(([k,r])=>{
  const id=Number(k.slice(6)),q=body(r) as MarketPriceSummary|undefined;if(!q?.lowestListingPrice)return [];
  const at=q.cacheTimestamp===undefined?undefined:q.cacheTimestamp*1000,stale=at===undefined||now-at>75*60_000||at>now||!fresh(r,now,15*60_000);
  const past=history.filter(h=>h.itemId===id).sort((a,b)=>a.capturedAt-b.capturedAt),previous=at===undefined?undefined:past.filter(p=>p.capturedAt<at).at(-1);
  const delta=previous&&previous.price>0?(q.lowestListingPrice/previous.price-1)*100:undefined;
  return [{id,q,at,stale,delta,past,name:names.get(id)??"Item #"+id}];
 });
 return <section className="tc-intel-card tc-order-market"><div className="tc-intel-heading"><strong>Market watch</strong><span>Hourly cache · {rows.length} tracked</span></div>
  {!rows.length&&<p className="tc-muted">Prices will appear as the account sync loads relevant supplies and shop candidates.</p>}
  {rows.sort((a,b)=>Number(a.stale)-Number(b.stale)||a.name.localeCompare(b.name)).slice(0,showAll?18:6).map(x=><div className="tc-task" key={x.id}><div className="tc-task-main"><strong>{x.name}</strong><small>{x.q.lowestListingQuantity??"?"} at lowest listing · {x.stale?"Stale / unknown":"Recent cached listing"} · {x.at?new Date(x.at).toLocaleTimeString():"Timestamp unavailable"}</small>{x.past.length>=2&&<div className="tc-price-bars" aria-label="Historical observations">{x.past.slice(-12).map(p=><div key={p.id} title={money(p.price)+" · "+observed(p.capturedAt)} style={{height:Math.max(4,p.price/Math.max(...x.past.slice(-12).map(v=>v.price))*100)+"%"}}/>)}</div>}</div><div className="tc-task-side"><strong>{money(x.q.lowestListingPrice)}</strong>{x.delta!==undefined&&<small className={x.delta<0?"tc-negative":"tc-positive"}>{x.delta>0?"+":""}{x.delta.toFixed(1)}% vs prior cache</small>}</div></div>)}
  {rows.length>6&&<button className="tc-secondary" onClick={()=>setShowAll(v=>!v)}>{showAll?"Show top 6":"Show all tracked prices"}</button>}
  <p className="tc-muted">Actual previous Torn cache observations, not a live order book. No guaranteed execution or timed trade alert.</p>
 </section>;
}
export function PlannerPanel({core,extra,now,quotes,skills,reminders,settings,health,onAlert,available,section}:{core:Sections;extra:Sections;now:number;quotes:QuoteObservation[];skills:SkillObservation[];reminders:Record<string,ReminderRecord>;settings:CompanionSettings;health?:Health;onAlert:(id:string,action:"snooze"|"dismiss"|"resume",minutes?:number)=>void;available?:number;section?:"education"|"other"}){
 const tasks=derivePlannerTasks(core,extra,now);
 const ep=educationPlan(body(extra.education),body(extra.educationCatalogue)), eduFresh=fresh(extra.education,now), wallet=num(rec(rec(body(core.money))?.money)?.wallet);
 const [filter,setFilter]=React.useState("all");
 const [showAll,setShowAll]=React.useState(false);
 const filteredTasks=tasks.filter(t=>filter==="all"||t.category===filter);
 const stock=stockBenefits(body(extra.stocks),body(extra.stockCatalogue));
 const museum=museumSets(extra,now), skill=skillRows(body(extra.skills)), previous=skills.find(s=>s.capturedAt<now-24*3600_000);
 const property=rec(rec(body(extra.property))?.property), work=rec(rec(body(extra.workstats))?.workstats), crime=rec(rec(body(extra.criminalrecord))?.criminalrecord);
 const gyms=gymOptions(body(extra.gym),body(extra.gymCatalogue));
 const categories=Array.from(new Set(tasks.map(t=>t.category)));
 return <div className="tc-module tc-planner"><div className="tc-intel-heading"><strong>Account planner</strong><span>Verified API observations</span></div>
 <div className="tc-planner-grid">
  <div className="tc-planner-col">
  <section hidden={section==="other"} className="tc-intel-card tc-order-education"><div className="tc-intel-heading"><strong>Education planner</strong><Link url="https://www.torn.com/page.php?sid=education" label="Education"/></div>
   {!ep?<p className="tc-muted">Education data unavailable.</p>:<><div className="tc-mini-grid"><div><small>Completed</small><strong>{ep.completed}</strong></div><div><small>Eligible courses</small><strong>{ep.courses.length?ep.eligible.length:"Unavailable"}</strong></div><div><small>Status</small><strong>{!eduFresh?"Cached":ep.idle?"Idle":ep.currentName??"In progress"}</strong></div></div>
   {ep.currentUntil!==undefined&&<p className="tc-muted">Completion: {due(ep.currentUntil,now)} · {observed(ep.currentUntil)}</p>}
   <details open={ep.idle&&eduFresh} className="tc-advanced"><summary>Eligible courses · prerequisites met</summary>{ep.eligible.slice(0,12).map(c=><div className="tc-task" key={c.id}><div className="tc-task-main"><strong>{c.name}</strong><small>{c.subject} · {c.effect??"See course in Torn"}</small></div><div className="tc-task-side"><strong>{money(c.cost)}</strong><small>{available===undefined?"Reserve budget unknown":c.cost>available?"Funding shortfall":"Within reserve budget"}</small></div></div>)}<p className="tc-muted">Sorted by published base duration then cost. Personal speed modifiers and final eligibility must be checked in Torn.</p></details></>}
  </section>
  <section hidden={section==="education"} className="tc-intel-card tc-order-museum"><div className="tc-intel-heading"><strong>Museum collections</strong><Link url="https://www.torn.com/museum.php" label="Museum"/></div>
   {!museum.length&&<p className="tc-muted">Collection catalogue not loaded.</p>}{museum.slice(0,8).map(s=><details key={s.name} className="tc-advanced"><summary>{s.name} · {s.completeSets===undefined?"Coverage incomplete":s.completeSets+" complete · "+s.missing+" missing"} · {s.points} pts/set</summary>{s.items.map((i,n)=><div className="tc-health-row" key={i.id+":"+n}><span>{i.name}</span><small>{i.quantity===undefined?"Unknown":"×"+i.quantity}</small></div>)}</details>)}
   <p className="tc-muted">Items counted only from complete, fresh personal inventory categories; museum access is not assumed.</p>
  </section>

  </div>
  <div className="tc-planner-col">

  <section hidden={section==="education"} className="tc-intel-card tc-order-skill"><div className="tc-intel-heading"><strong>Skill & training intelligence</strong><span>{fresh(extra.skills,now)?"Observed":"Awaiting fresh data"}</span></div>
   {crime&&<p className="tc-muted">Criminal record · {String(crime.version??"")} · {num(crime.total)?.toLocaleString()??"Unavailable"} total</p>}
   {skill.slice(0,17).map(s=><div key={s.slug} className="tc-skill-row"><div className="tc-health-row"><span>{s.name}</span><strong>{s.level.toFixed(2)}{previous?.skills[s.slug]!==undefined&&<small> · {s.level-previous.skills[s.slug]>=0?"+":""}{(s.level-previous.skills[s.slug]).toFixed(2)}</small>}</strong></div><div className="tc-progress-track"><div style={{width:Math.min(100,Math.max(0,s.level))+"%"}}/></div></div>)}
   {gyms.length>0&&<details className="tc-advanced"><summary>Available gym modifiers</summary>{gyms.map(g=><div key={g.id} className="tc-history-row"><strong>{g.name}{g.current?" · Current":""}</strong><small>{Object.entries(g.stats).map(([k,v])=>k.slice(0,3).toUpperCase()+" "+v).join(" · ")}{g.energyCost!==undefined?" · "+g.energyCost+" E":""}</small></div>)}<p className="tc-muted">Published modifiers are not exact gains.</p></details>}
   {work&&<div className="tc-mini-grid">{["manual_labor","intelligence","endurance"].map(k=><div key={k}><small>{k.replace("_"," ")}</small><strong>{num(work[k])?.toLocaleString()??"—"}</strong></div>)}</div>}
   {property&&<details className="tc-advanced"><summary>Property · {String(rec(property.property)?.name??"Current")}</summary><div className="tc-mini-grid"><div><small>Happy</small><strong>{num(property.happy)?.toLocaleString()??"—"}</strong></div><div><small>Property upkeep</small><strong>{money(num(rec(property.upkeep)?.property))}</strong></div><div><small>Staff upkeep</small><strong>{money(num(rec(property.upkeep)?.staff))}</strong></div></div><p className="tc-muted">Published property details; check actual balance and payment terms.</p></details>}
  </section>

  </div>
 </div></div>;
}
