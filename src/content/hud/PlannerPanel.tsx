import React from "react";
import { body, rec, num, type Sections } from "../../api/account-sync";
import { derivePlannerTasks, educationPlan, gymOptions, museumSets, skillRows, stockBenefits, fresh, type PlannerTask } from "../../api/life-planner";
import { formatDuration } from "../../api/dashboard";
import { summarizeItemCatalogue } from "../../api/item-catalogue";
import type { QuoteObservation, SkillObservation } from "../../shared/history-client";
import type { ReminderRecord } from "../../api/reminders";
import type { CompanionSettings } from "../../api/account-settings";
import type { MarketPriceSummary } from "../../api/market";
export interface Health {used:number;budget:number;blockedUntil:number;core:Record<string,{ok:boolean;updatedAt?:number;stale?:boolean;errorCode?:number}>;extras:Record<string,{ok:boolean;updatedAt?:number;stale?:boolean;errorCode?:number}>}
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
  {health.blockedUntil>now&&<p className="tc-section-warning">API cooldown · retry after {formatDuration((health.blockedUntil-now)/1000)}</p>}
  <details className="tc-advanced"><summary>Endpoint observations</summary>{records.map(([k,v])=><div className="tc-health-row" key={k}><span>{k}</span><small>{v.ok?(v.stale?"Cached · ":"Observed · ")+observed(v.updatedAt):v.errorCode===16?"Permission unavailable":v.errorCode===5?"Deferred by budget":"Unavailable"}</small></div>)}</details>
 </section>
}
export function AlertPanel({reminders,settings,now,onAction}:{reminders:Record<string,ReminderRecord>;settings:CompanionSettings;now:number;onAction:(id:string,action:"snooze"|"dismiss"|"resume",minutes?:number)=>void}){
 const [showDelivered,setShowDelivered]=React.useState(false);
 const all=Object.values(reminders).sort((a,b)=>(a.snoozeUntil??a.dueAt)-(b.snoozeUntil??b.dueAt));
 const visible=all.filter(r=>showDelivered||!r.delivered);
 return <section className="tc-intel-card tc-order-alert"><div className="tc-intel-heading"><strong>Notification inbox</strong><span>{settings.notifications?all.filter(r=>!r.delivered).length+" pending":"Paused"}</span></div>
  {visible.length===0&&<p className="tc-muted">No pending reminders. New alerts appear as account observations change.</p>}
  {visible.slice(0,25).map(r=><div className="tc-task" key={r.id}><div className="tc-task-main"><strong>{r.label}</strong><small>{r.delivered?"Delivered / dismissed":r.snoozeUntil?"Snoozed until "+observed(r.snoozeUntil):"Scheduled "+observed(r.dueAt)} · {r.delivered?"":due(r.snoozeUntil??r.dueAt,now)}</small><Link url={r.url} label="Review"/></div>
    <div className="tc-task-side">{r.delivered?<button className="tc-secondary" disabled={!settings.notifications} onClick={()=>onAction(r.id,"resume")}>Resume</button>:<><button className="tc-secondary" disabled={!settings.notifications} onClick={()=>onAction(r.id,"snooze",15)}>Snooze 15m</button><button className="tc-secondary" onClick={()=>onAction(r.id,"dismiss")}>Dismiss</button></>}</div></div>)}
    {all.some(r=>r.delivered)&&<button className="tc-secondary" onClick={()=>setShowDelivered(x=>!x)}>{showDelivered?"Hide":"Show"} delivered</button>}
 </section>
}
export function MarketWatch({extra,history,now}:{extra:Sections;history:QuoteObservation[];now:number}){
 const [showAll,setShowAll]=React.useState(false);
 const names=new Map(summarizeItemCatalogue(body(extra.itemCatalogue)).map(i=>[i.id,i.name]));
 const rows=Object.entries(extra).filter(([k,r])=>k.startsWith("quote:")&&r.ok).flatMap(([k,r])=>{
  const id=Number(k.slice(6)),q=body(r) as MarketPriceSummary|undefined;if(!q?.lowestListingPrice)return [];
  const at=q.cacheTimestamp===undefined?undefined:q.cacheTimestamp*1000,stale=at===undefined||now-at>75*60_000||at>now||r.ok&&r.stale;
  const past=history.filter(h=>h.itemId===id).sort((a,b)=>a.capturedAt-b.capturedAt),previous=at===undefined?undefined:past.filter(p=>p.capturedAt<at).at(-1);
  const delta=previous&&previous.price>0?(q.lowestListingPrice/previous.price-1)*100:undefined;
  return [{id,q,at,stale,delta,past,name:names.get(id)??"Item #"+id}];
 });
 return <section className="tc-intel-card tc-order-market"><div className="tc-intel-heading"><strong>Market watch</strong><span>Hourly cache · {rows.length} tracked</span></div>
  {!rows.length&&<p className="tc-muted">Prices will appear as the account sync loads relevant supplies and shop candidates.</p>}
  {rows.sort((a,b)=>Number(a.stale)-Number(b.stale)||a.name.localeCompare(b.name)).slice(0,showAll?18:6).map(x=><div className="tc-task" key={x.id}><div className="tc-task-main"><strong>{x.name}</strong><small>{x.q.lowestListingQuantity??"?"} at lowest listing · {x.stale?"Stale / unknown":"Fresh observed"} · {x.at?new Date(x.at).toLocaleTimeString():"Timestamp unavailable"}</small>{x.past.length>=2&&<div className="tc-price-bars" aria-label="Historical observations">{x.past.slice(-12).map(p=><div key={p.id} title={money(p.price)+" · "+observed(p.capturedAt)} style={{height:Math.max(4,p.price/Math.max(...x.past.slice(-12).map(v=>v.price))*100)+"%"}}/>)}</div>}</div><div className="tc-task-side"><strong>{money(x.q.lowestListingPrice)}</strong>{x.delta!==undefined&&<small className={x.delta<0?"tc-negative":"tc-positive"}>{x.delta>0?"+":""}{x.delta.toFixed(1)}% vs prior cache</small>}</div></div>)}
  {rows.length>6&&<button className="tc-secondary" onClick={()=>setShowAll(v=>!v)}>{showAll?"Show top 6":"Show all tracked prices"}</button>}
  <p className="tc-muted">Actual previous Torn cache observations, not a live order book. No guaranteed execution or timed trade alert.</p>
 </section>;
}
export function PlannerPanel({core,extra,now,quotes,skills,reminders,settings,health,onAlert}:{core:Sections;extra:Sections;now:number;quotes:QuoteObservation[];skills:SkillObservation[];reminders:Record<string,ReminderRecord>;settings:CompanionSettings;health?:Health;onAlert:(id:string,action:"snooze"|"dismiss"|"resume",minutes?:number)=>void}){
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
  <section className="tc-intel-card tc-order-queue"><div className="tc-intel-heading"><strong>Action queue</strong><span>{tasks.length} account opportunities</span></div>
    <label className="tc-label">Filter<select className="tc-input" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All tasks</option>{categories.map(c=><option key={c} value={c}>{c[0].toUpperCase()+c.slice(1)}</option>)}</select></label>
    {filteredTasks.slice(0,showAll?20:5).map(t=><Task key={t.id} task={t} now={now}/>)}
    {filteredTasks.length>5&&<button className="tc-secondary" onClick={()=>setShowAll(v=>!v)}>{showAll?"Show top 5":"Show all "+filteredTasks.length+" tasks"}</button>}
    {!tasks.length&&<p className="tc-muted">No verified opportunities yet. Wait for account sync or check permissions in Sync health.</p>}
  </section>
  <section className="tc-intel-card tc-order-education"><div className="tc-intel-heading"><strong>Education planner</strong><Link url="https://www.torn.com/education.php" label="Education"/></div>
   {!ep?<p className="tc-muted">Education data unavailable.</p>:<><div className="tc-mini-grid"><div><small>Completed</small><strong>{ep.completed}</strong></div><div><small>Eligible courses</small><strong>{ep.courses.length?ep.eligible.length:"Unavailable"}</strong></div><div><small>Status</small><strong>{!eduFresh?"Cached":ep.idle?"Idle":ep.currentName??"In progress"}</strong></div></div>
   {ep.currentUntil!==undefined&&<p className="tc-muted">Completion: {due(ep.currentUntil,now)} · {observed(ep.currentUntil)}</p>}
   <details open={ep.idle&&eduFresh} className="tc-advanced"><summary>Eligible courses · prerequisites met</summary>{ep.eligible.slice(0,12).map(c=><div className="tc-task" key={c.id}><div className="tc-task-main"><strong>{c.name}</strong><small>{c.subject} · {c.effect??"See course in Torn"}</small></div><div className="tc-task-side"><strong>{money(c.cost)}</strong><small>{wallet!==undefined&&c.cost>wallet?"Wallet shortfall":"Base enrollment"}</small></div></div>)}<p className="tc-muted">Sorted by published base duration then cost. Personal speed modifiers and final eligibility must be checked in Torn.</p></details></>}
  </section>
  <section className="tc-intel-card tc-order-museum"><div className="tc-intel-heading"><strong>Museum collections</strong><Link url="https://www.torn.com/museum.php" label="Museum"/></div>
   {!museum.length&&<p className="tc-muted">Collection catalogue not loaded.</p>}{museum.slice(0,8).map(s=><details key={s.name} className="tc-advanced"><summary>{s.name} · {s.completeSets===undefined?"Coverage incomplete":s.completeSets+" complete · "+s.missing+" missing"} · {s.points} pts/set</summary>{s.items.map((i,n)=><div className="tc-health-row" key={i.id+":"+n}><span>{i.name}</span><small>{i.quantity===undefined?"Unknown":"×"+i.quantity}</small></div>)}</details>)}
   <p className="tc-muted">Items counted only from complete, fresh personal inventory categories; museum access is not assumed.</p>
  </section>
  <MarketWatch extra={extra} history={quotes} now={now}/>
  </div>
  <div className="tc-planner-col">
  <AlertPanel reminders={reminders} settings={settings} now={now} onAction={onAlert}/>
  <section className="tc-intel-card tc-order-stock"><div className="tc-intel-heading"><strong>Stock benefits & holdings</strong><Link url="https://www.torn.com/page.php?sid=stocks" label="Stocks"/></div>
   {!stock.length&&<p className="tc-muted">No verified holdings loaded.</p>}
   {stock.slice(0,12).map(s=><div className="tc-task" key={s.id}><div className="tc-task-main"><strong>{s.name}</strong><small>{s.shares.toLocaleString()} shares · {s.description??"Benefit details unavailable"}</small><small>{fresh(extra.stocks,now,15*60_000)?s.passive?"Passive benefit":s.available?"Claim available":"Not currently claimable":"Cached holding"}</small></div><div className="tc-task-side"><strong>{money(s.net)}</strong><small>{s.unrealized===undefined?"Cost basis unverified":money(s.unrealized)+" est. net gain/loss"}</small></div></div>)}
   <p className="tc-muted">Sale estimate after 0.1% fee; gain/loss only when transaction shares reconcile exactly. Stock prices are catalogue observations, not executable quotes.</p>
  </section>
  <section className="tc-intel-card tc-order-skill"><div className="tc-intel-heading"><strong>Skill & training intelligence</strong><span>{fresh(extra.skills,now)?"Observed":"Awaiting fresh data"}</span></div>
   {crime&&<p className="tc-muted">Criminal record · {String(crime.version??"")} · {num(crime.total)?.toLocaleString()??"Unavailable"} total</p>}
   {skill.slice(0,17).map(s=><div key={s.slug} className="tc-skill-row"><div className="tc-health-row"><span>{s.name}</span><strong>{s.level.toFixed(2)}{previous?.skills[s.slug]!==undefined&&<small> · {s.level-previous.skills[s.slug]>=0?"+":""}{(s.level-previous.skills[s.slug]).toFixed(2)}</small>}</strong></div><div className="tc-progress-track"><div style={{width:Math.min(100,Math.max(0,s.level))+"%"}}/></div></div>)}
   {gyms.length>0&&<details className="tc-advanced"><summary>Available gym modifiers</summary>{gyms.map(g=><div key={g.id} className="tc-history-row"><strong>{g.name}{g.current?" · Current":""}</strong><small>{Object.entries(g.stats).map(([k,v])=>k.slice(0,3).toUpperCase()+" "+v).join(" · ")}{g.energyCost!==undefined?" · "+g.energyCost+" E":""}</small></div>)}<p className="tc-muted">Published modifiers are not exact gains.</p></details>}
   {work&&<div className="tc-mini-grid">{["manual_labor","intelligence","endurance"].map(k=><div key={k}><small>{k.replace("_"," ")}</small><strong>{num(work[k])?.toLocaleString()??"—"}</strong></div>)}</div>}
   {property&&<details className="tc-advanced"><summary>Property · {String(rec(property.property)?.name??"Current")}</summary><div className="tc-mini-grid"><div><small>Happy</small><strong>{num(property.happy)?.toLocaleString()??"—"}</strong></div><div><small>Property upkeep</small><strong>{money(num(rec(property.upkeep)?.property))}</strong></div><div><small>Staff upkeep</small><strong>{money(num(rec(property.upkeep)?.staff))}</strong></div></div><p className="tc-muted">Published property details; check actual balance and payment terms.</p></details>}
  </section>
  <HealthPanel health={health} now={now}/>
  </div>
 </div></div>;
}
