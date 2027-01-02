import React from "react";
import type {DashboardSnapshot} from "../../api/dashboard";
import {formatDuration,remainingCooldownSeconds} from "../../api/dashboard";
import type {JumpGuide} from "../../api/jump-guide";
import type {CompanionAction} from "../../api/action-queue";
import type {ReminderRecord} from "../../api/reminders";
import type {InventoryValue} from "../../api/portfolio-intelligence";
import {PAGE_PATHS,type PageKind} from "../../api/page-context";
const money=(n?:number)=>n===undefined?"—":"$"+Math.round(n).toLocaleString();
const glyphs:Record<string,React.ReactNode>={
 energy:<path d="m13 2-8 12h6l-1 8 9-13h-6z"/>,
 nerve:<><path d="M7 3h10l-3 5 5 5-7 8-7-8 5-5z"/><path d="m9 13 3 3 3-3"/></>,
 happy:<><circle cx="12" cy="12" r="9"/><path d="M8 14c2 3 6 3 8 0M9 9h.1m6 0h.1"/></>,
 life:<path d="M12 21 4 13a5 5 0 1 1 8-6 5 5 0 1 1 8 6z"/>,
 drug:<><path d="M7 20a5 5 0 0 1-3-9l7-7a5 5 0 0 1 7 7l-7 7a5 5 0 0 1-4 2zM8 8l8 8"/></>,
 booster:<><path d="M8 3h8v4l3 4v10H5V11l3-4zM5 12h14m-10 3h6"/></>,
 medical:<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>,
 cash:<><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 9h1m10 6h1"/></>,
 points:<path d="m12 2 9 7-9 13L3 9zM3 9h18"/>,
 merits:<><circle cx="12" cy="9" r="6"/><path d="m8 14-2 8 6-3 6 3-2-8"/></>,
 gym:<path d="M3 9v6m3-9v12m12-12v12m3-9v6M6 12h12"/>,
 items:<><path d="m3 7 9-4 9 4v13H3zM3 7l9 4 9-4m-9 4v9"/></>,
 market:<><path d="M3 9h18l-3-6H6zM5 9v12h14V9M9 21v-7h6v7"/></>,
 travel:<path d="m3 12 8-2 4-8 3 1-2 7 5 3-1 2-6-1-4 7-2-1 2-7z"/>,
 racing:<><path d="M4 21V3m0 1c7-5 9 5 16 0v10c-7 5-9-5-16 0"/><path d="M10 4v10m5-7v10"/></>,
 bell:<><path d="M5 17h14l-2-4V8a5 5 0 0 0-10 0v5zM10 21h4"/></>,
 pin:<><path d="m9 3 6 0-1 5 3 4v2H7v-2l3-4zM12 14v7"/></>,
 lock:<><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4"/></>,
 open:<><path d="M13 4h7v7m0-7-9 9M20 14v6H4V4h6"/></>,
 strength:<path d="m3 14 5-5 4 3 3-8 5 2-1 10-7 5-9-3z"/>,
 defense:<path d="m12 3 8 3v6c0 5-5 8-8 10-3-2-8-5-8-10V6z"/>,
 speed:<path d="M3 6h14m-10 6h14M3 18h14"/>,
 dexterity:<><circle cx="12" cy="12" r="8"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5"/></>
};
export function GameIcon({name}:{name:string}){return <svg className="tc-game-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{glyphs[name]??glyphs.items}</svg>}
export function ResourceRegister({snapshot,barAt,cooldownAt,barFresh,cooldownFresh,wallet,walletFresh,now}:{snapshot?:DashboardSnapshot;barAt?:number;cooldownAt?:number;barFresh:boolean;cooldownFresh:boolean;wallet?:number;walletFresh:boolean;now:number}){
 return <section className="tc-glance-register" aria-label="Account resources">
  <div className="tc-glance-bars">{(["energy","nerve","happy","life"] as const).map(k=>{const r=snapshot?.bars[k]; const label=k==="happy"?"Happiness":k[0].toUpperCase()+k.slice(1);const stacked=!!r&&r.current>r.maximum;return <div key={k} className={"tc-glance-bar tc-glance-"+k} title={label+(barFresh?" · observed":" · cached/unavailable")+(stacked?" · above natural cap":"")}>
   <div><GameIcon name={k}/><span>{label}</span><b>{r?r.current.toLocaleString()+" / "+r.maximum.toLocaleString():"—"}</b></div>
   <div className="tc-glance-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={r?.percent}><i style={{width:(r?.percent??0)+"%"}}/></div>{stacked&&<small>{k==="energy"?"Stacked · preserve":"Over cap"}</small>}</div>})}</div>
  <div className="tc-glance-timers">{(["drug","booster","medical"] as const).map(k=>{const v=snapshot?.cooldowns[k];return <div key={k} title={k+" · countdown estimated from last API observation"}><GameIcon name={k}/><span>{k[0].toUpperCase()+k.slice(1)}</span><b className={v&&cooldownFresh&&remainingCooldownSeconds(v.seconds,cooldownAt??now,now)===0?"tc-positive":""}>{!v?"—":!cooldownFresh?"Cached":v.seconds===0?"Clear":formatDuration(remainingCooldownSeconds(v.seconds,cooldownAt??now,now))}</b></div>})}
   <div title={walletFresh?"Observed wallet":"Cached / unavailable wallet"}><GameIcon name="cash"/><span>Wallet</span><b>{money(wallet)}{wallet!==undefined&&!walletFresh?"*":""}</b></div>
  </div>
  {(!barFresh||!cooldownFresh||!walletFresh)&&<small className="tc-glance-evidence">Cached readings · verify before acting{barAt?" · "+new Date(barAt).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}):""}</small>}
 </section>;
}
export function jumpHeadline(g:JumpGuide){
 const missing=g.blocker?.missing.filter(x=>x.buy>0)??[];
 if(g.blocker?.kind==="capacity")return {title:g.title,detail:g.blocker.requiredHappy!==undefined&&g.blocker.verifiedGain!==undefined?"Need "+g.blocker.requiredHappy.toLocaleString()+" additional happy · "+g.blocker.verifiedGain.toLocaleString()+" verified within booster limit":undefined};
 if(missing.length){const x=missing[0];return {title:x.buy+" "+x.name+" missing"+(missing.length>1?" +"+(missing.length-1):""),detail:g.blocker?.shortfall!==undefined?money(g.blocker.shortfall)+" shortfall":x.price===undefined?"Price / quantity unverified":money(x.price*x.buy)+" observed estimate"};}
 if(g.blocker?.kind==="funding"&&g.blocker.shortfall!==undefined)return {title:"Jump budget short",detail:money(g.blocker.shortfall)+" shortfall"};
 if(g.blocker?.kind==="data")return {title:g.title,detail:g.blocker.categories?.join(", ")??"Account observations needed"};
 return {title:g.title,detail:g.ready&&g.resetAt?"Complete the manual step before reset":g.stage==="wait"&&g.drugSeconds!==undefined?"Drug cooldown · "+formatDuration(g.drugSeconds):undefined};
}
export function JumpNext({guide,now,open,full=false}:{guide:JumpGuide;now:number;open?:()=>void;full?:boolean}){
 const h=jumpHeadline(guide),block=guide.stage==="blocked",missing=guide.blocker?.missing.find(s=>s.buy>0);
 const label=guide.stage==="train"?"Open gym":guide.stage==="stack"?"Open items · Xanax":guide.stage==="ecstasy"?"Open items · Ecstasy":guide.stage==="prepare"?"Open items":guide.stage==="buy"?"Open item market":block?"Review in Torn":"Review jump";
 return <div className={"tc-glance-decision "+(guide.ready?"is-ready":block?"is-blocked":"")}>
  <div><span className="tc-glance-kicker"><GameIcon name="gym"/>Happy Jump · {guide.ready?"Ready":block?"Blocked":guide.stage==="syncing"?"Checking":guide.stage==="paused"?"Paused":"Next step"}</span><h3>{h.title}</h3>
   {h.detail&&<small>{h.detail}</small>}{guide.ready&&guide.resetAt&&<small>{formatDuration(Math.max(0,(guide.resetAt-now)/1000))} est. to reset</small>}
   {guide.blocker?.quotedTotal!==undefined&&<small>Quoted {money(guide.blocker.quotedTotal)} · wallet {money(guide.wallet)}</small>}
   {full&&missing?.price===undefined&&missing&&<small>Check a current listing first.</small>}
  </div>
  {guide.url&&(!block||full)?<a className="tc-primary" href={guide.url} target="_blank" rel="noopener noreferrer">{label} ↗</a>:open?<button className="tc-primary" onClick={open}>View guided jump →</button>:null}
  {!full&&guide.url&&open&&(!block&&guide.stage!=="paused")&&<button className="tc-link-button" onClick={open}>Details</button>}
 </div>;
}
export function CompactAction({action,open,primary=false,now}:{action:CompanionAction;open:()=>void;primary?:boolean;now:number}){
 return <div className={"tc-glance-action"+(primary?" tc-glance-decision":"")}>
  <GameIcon name={action.view==="training"||action.view==="jump"?"gym":action.view==="finance"||action.view==="inventory"?"cash":action.view==="merits"?"merits":"bell"}/>
  <div><strong>{action.title}</strong>{primary?<small>{action.reason}</small>:action.when!==undefined?<small>{action.when>now?formatDuration((action.when-now)/1000):"Due · verify"}</small>:null}</div>
  {action.url?<a className={primary?"tc-primary":"tc-link-button"} href={action.url} target="_blank" rel="noopener noreferrer" title={action.reason}>Open Torn ↗</a>:<button className="tc-link-button" onClick={open}>Details</button>}
  {action.url&&primary&&<button className="tc-link-button" onClick={open}>Details</button>}
 </div>;
}
export function CompactLinks({pins}:{pins?:readonly string[]}){return <nav className="tc-glance-links" aria-label="Pinned Torn links">{(pins??["gym","items","market"]).filter(k=>k in PAGE_PATHS).slice(0,6).map(k=><a key={k} href={"https://www.torn.com/"+PAGE_PATHS[k as PageKind]} target="_blank" rel="noopener noreferrer" title={"Open "+k}><GameIcon name={k}/><span>{k[0].toUpperCase()+k.slice(1)}</span></a>)}</nav>}
export function ReminderRows({rows,now,open}:{rows:ReminderRecord[];now:number;open:()=>void}){return rows.length?<section className="tc-glance-alerts" aria-label="Upcoming alerts"><div>{rows.slice(0,3).map(r=><button key={r.id} className="tc-glance-alert" onClick={open}><GameIcon name="bell"/><span>{r.label}</span><small>{r.dueAt<=now?"Due":formatDuration((r.dueAt-now)/1000)}</small></button>)}</div></section>:null;}
export function InventoryTable({rows,now,kept,needed,canKeep,toggle,limit,sort,desc,onSort}:{rows:InventoryValue[];now:number;kept:readonly number[];needed:Set<number|undefined>;canKeep:(id:number)=>boolean;toggle:(id:number)=>void;limit?:number;sort:"name"|"quantity"|"value";desc:boolean;onSort:(k:"name"|"quantity"|"value",desc:boolean)=>void}){
 const list=[...rows].sort((a,b)=>(desc?-1:1)*(sort==="name"?a.name.localeCompare(b.name):sort==="quantity"?a.quantity-b.quantity:(a.quotedNet??a.shopNet??-1)-(b.quotedNet??b.shopNet??-1)));
 const change=(k:typeof sort)=>onSort(k,k===sort?!desc:k!=="name");
 return <div className="tc-inventory-table-wrap"><table className="tc-inventory-table"><thead><tr><th scope="col" aria-sort={sort==="name"?(desc?"descending":"ascending"):"none"}><button onClick={()=>change("name")}>Item {sort==="name"?(desc?"↓":"↑"):""}</button></th><th scope="col" aria-sort={sort==="quantity"?(desc?"descending":"ascending"):"none"}><button onClick={()=>change("quantity")}>Qty {sort==="quantity"?(desc?"↓":"↑"):""}</button></th><th scope="col">Quote age</th><th scope="col" aria-sort={sort==="value"?(desc?"descending":"ascending"):"none"}><button onClick={()=>change("value")}>Est. net {sort==="value"?(desc?"↓":"↑"):""}</button></th><th scope="col">Keep</th></tr></thead><tbody>{list.slice(0,limit).map(x=><tr key={x.id}>
 <td><div className="tc-inv-item"><GameIcon name={x.category==="Drug"?"drug":["Candy","Booster"].includes(x.category)?"booster":x.category==="Medical"?"medical":"items"}/><span><strong>{x.name}</strong><small>{x.category}{needed.has(x.id)?" · needed":x.protected?" · protected":""}</small></span></div></td>
 <td>{x.quantity.toLocaleString()}</td><td>{x.quoteTime!==undefined?Math.max(0,Math.floor((now-x.quoteTime)/60000))+"m":"—"}</td><td title={x.quotedNet!==undefined?"Listing proxy after estimated fees; not guaranteed sale":x.shopNet!==undefined?"Catalogue shop payout":"No verified sale value"}>{money(x.quotedNet??x.shopNet)}<small>{x.quotedNet!==undefined?"listing":x.shopNet!==undefined?"shop":"unknown"}{x.quoteTime!==undefined&&<span className="tc-inv-age-narrow"> · {Math.max(0,Math.floor((now-x.quoteTime)/60000))}m</span>}</small></td><td><button className="tc-icon-button" aria-label={(kept.includes(x.id)?"Remove keep: ":"Keep item: ")+x.name} aria-pressed={kept.includes(x.id)} disabled={!canKeep(x.id)} onClick={()=>{if(!kept.includes(x.id)||window.confirm("Remove your keep preference for "+x.name+"? Other protection rules still apply."))toggle(x.id);}} title={x.reason}><GameIcon name={kept.includes(x.id)?"lock":"pin"}/></button></td>
 </tr>)}</tbody></table></div>;
}
