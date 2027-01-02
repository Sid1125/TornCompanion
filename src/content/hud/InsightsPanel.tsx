import {DEFAULT_PROFILE,type GoalProfile} from "../../api/goal-profile";
import {capitalPlan,stockBudget} from "../../api/capital-plan";
import type {JumpGuide} from "../../api/jump-guide";
import React,{useMemo,useState} from "react";
import { ACTIVITY_KINDS,ACTIVITY_LABELS,compareProgress,utcDay, type ActivityDay, type ProgressComparison } from "../../api/activity";
import type { Sections } from "../../api/account-sync";
import type { CompanionSettings } from "../../api/account-settings";
import type { ActivityObservation } from "../../shared/history-client";
import { ownedInventoryValues,reservedInventoryIds,stockPayoutCandidates } from "../../api/portfolio-intelligence";
import type { ReadResult } from "../../api/request-governor";

const number=(n:number|undefined)=>n===undefined?"—":Math.round(n).toLocaleString();
const money=(n:number|undefined)=>n===undefined?"—":"$"+Math.round(n).toLocaleString();
const signed=(n:number|undefined,format:"number"|"money"="number")=>n===undefined?"—":(n>0?"+":n<0?"−":"")+(format==="money"?"$":"")+Math.abs(Math.round(n)).toLocaleString();
const tct=(t:number)=>new Date(t).toISOString().slice(11,16)+" TCT";
const dayOf=(section:ReadResult|undefined)=>section?.ok?section.data as ActivityDay:undefined;
function stateLabel(section:ReadResult|undefined,enabled:boolean){
 if(!enabled)return "Paused in settings";
 if(!section)return "Waiting for sync";
 if(!section.ok)return section.errorCode===16?"Key scope unavailable":"Refresh deferred";
 return section.stale?"Cached observation":"Observed";
}
function Coverage({d}:{d:ActivityDay}){
 const missing=ACTIVITY_KINDS.filter(k=>!d.coverage.some(c=>c.kind===k&&c.available));
 return <div className="tc-observation-note"><span className={d.complete&&!missing.length?"tc-tag tc-tag-good":"tc-tag tc-tag-warn"}>{d.complete&&!missing.length?"Complete selected coverage":"Partial coverage"}</span><small>Through {tct(d.observedThrough)}{missing.length?" · scope incomplete: "+missing.map(k=>ACTIVITY_LABELS[k]).join(", "):" · selected types covered"}</small></div>
}
function DailyJournal({d,stale}:{d:ActivityDay;stale:boolean}){
 const known=d.coverage.some(c=>c.kind==="gym"&&c.available)&&d.complete&&!stale&&d.unknownGymEnergy===0;
 const count=(k:typeof ACTIVITY_KINDS[number])=>{const n=d.counts[k];return n===undefined?"—":(d.complete&&d.coverage.some(c=>c.kind===k&&c.available)?"":"≥ ")+number(n);};
 return <>
  <Coverage d={d}/>
  <div className="tc-mini-grid tc-insight-kpis">
    <div><small>Gym energy observed</small><strong>{d.gymEnergy>0||known?(known?"":"≥ ")+number(d.gymEnergy):"—"}</strong><small>{d.unknownGymEnergy?d.unknownGymEnergy+" training records lack energy":known?"All selected gym records":"Incomplete coverage"}</small></div>
    <div><small>Training records</small><strong>{count("gym")}</strong></div>
    <div><small>Energy refills</small><strong>{count("energyRefill")}</strong></div>
    <div><small>Nerve refills</small><strong>{count("nerveRefill")}</strong></div>
    <div><small>Xanax uses</small><strong>{count("xanax")}</strong></div>
    <div><small>Ecstasy uses</small><strong>{count("ecstasy")}</strong></div>
  </div>
  {d.gymByStat&&Object.keys(d.gymByStat).length>0&&<details className="tc-advanced"><summary>Gym energy by stat (observed)</summary>{Object.entries(d.gymByStat).map(([stat,s])=><div className="tc-health-row" key={stat}><span>{stat}</span><small>{number(s.knownEnergy)} E · {s.energySamples}/{s.records} records with energy</small></div>)}<small>Stat comes from the exact log title. This is not raw gain or cost attribution.</small></details>}
  {d.ecstasyGymSequences>0&&<p className="tc-insight-info">{d.ecstasyGymSequences} observed Ecstasy → gym sequence{d.ecstasyGymSequences!==1?"s":""} within 15 minutes. This is activity evidence, not a verified Happy Jump result.</p>}
  <details className="tc-advanced"><summary>Recent observed events · {d.events.length}</summary>{d.events.length?d.events.map((e,i)=><div className="tc-health-row" key={e.at+":"+e.kind+":"+i}><span>{ACTIVITY_LABELS[e.kind]}{e.energy!==undefined?" · "+number(e.energy)+" E":""}</span><small>{tct(e.at)}</small></div>):<p className="tc-muted">No records from the selected types returned in this scan.</p>}</details>
 </>
}
function ChangeRow({row}:{row:ProgressComparison}){
 return <div className="tc-task tc-insight-change"><div className="tc-task-main"><strong>{row.label}</strong><small>{row.current===undefined?"Unavailable":(row.format==="money"?money(row.current):number(row.current))+(row.days!==undefined?" · "+row.days.toFixed(1)+" day interval":" · no comparable baseline")}</small></div><div className="tc-task-side"><strong className={row.change===undefined?"":row.change>0?"tc-positive":row.change<0?"tc-negative":""}>{signed(row.change,row.format)}</strong><small>{row.percent!==undefined?(row.percent>0?"+":"")+row.percent.toFixed(1)+"%":"—"}</small></div></div>;
}
/** Personal reference target, not a gameplay prescription. Never extrapolate missing days. */
export function personalGymBaseline(history:ActivityObservation[],today:string){
 const rows=history.filter(d=>d.day<today&&d.dateStart>=Date.parse(today+"T00:00:00Z")-30*86400_000&&d.complete&&d.coverage.some(c=>c.kind==="gym"&&c.available)&&d.unknownGymEnergy===0&&d.counts.gym!==undefined&&Number.isFinite(d.gymEnergy)).slice(0,7);
 if(rows.length<3)return undefined;
 const values=rows.map(d=>d.gymEnergy).sort((a,b)=>a-b),mid=Math.floor(values.length/2);
 const target=values.length%2?values[mid]:Math.round((values[mid-1]+values[mid])/2);
 return {target,days:rows.length,rows:[...rows].reverse()};
}
export function InsightsPanel({extra,settings,history,now,mode="all"}:{extra:Sections;settings:CompanionSettings;history:ActivityObservation[];now:number;mode?:"all"|"training"|"progress"}){
 const [range,setRange]=useState<7|30>(7),[selected,setSelected]=useState<"today"|"yesterday">("today");
 const selectedSection=selected==="today"?extra.activityToday:extra.activityYesterday,day=dayOf(selectedSection);
 const today=dayOf(extra.activityToday),base=useMemo(()=>personalGymBaseline(history,utcDay(now)),[history,utcDay(now)]);
 const rows=compareProgress(extra,range,now),available=rows.filter(r=>r.change!==undefined).length;
 const section=selected==="today"?extra.activityToday:extra.activityYesterday;
 const progress=base&&today?.day===utcDay(now)&&today.gymEnergy>=0?Math.min(100,today.gymEnergy/Math.max(1,base.target)*100):undefined;
 return <div className="tc-module tc-insights"><div className="tc-intel-heading"><strong>Activity & insights</strong><span>Account-driven · UTC game days</span></div>
 <div className={mode==="all"?"tc-planner-grid":"tc-module"}>
 {mode!=="progress"&&<div className="tc-planner-col">
 <section className="tc-intel-card"><div className="tc-intel-heading"><strong>Automatic activity journal</strong><span>{stateLabel(section,settings.activityLogs)}</span></div>
 <div className="tc-segmented" aria-label="Journal date"><button className={selected==="today"?"tc-tab-active":""} onClick={()=>setSelected("today")}>Today</button><button className={selected==="yesterday"?"tc-tab-active":""} onClick={()=>setSelected("yesterday")}>Yesterday</button></div>
 {settings.activityLogs&&day&&day.day===utcDay(now-(selected==="yesterday"?86_400_000:0))?<DailyJournal d={day} stale={section?.ok?section.stale:true}/>:<p className="tc-muted">{!settings.activityLogs?"Activity reads are disabled.":section&&!section.ok?section.error:"Waiting for the current game's day to sync."} Log access is optional; account progress works without it.</p>}
 <p className="tc-muted">Only allowlisted gym, selected drug and refill event types. No private messages, interactions or raw log history collected.</p>
 </section>
 <section className="tc-intel-card"><div className="tc-intel-heading"><strong>Your training baseline</strong><span>Observed days only</span></div>
 {!settings.activityLogs?<p className="tc-muted">Journal disabled.</p>:base?<><div className="tc-mini-grid"><div><small>Typical observed day</small><strong>{number(base.target)} E</strong></div><div><small>Complete days</small><strong>{base.days} / 7</strong></div></div>
 {base.target>0&&progress!==undefined&&<><div className="tc-health-row"><span>Today's observed gym energy</span><small>{number(today?.gymEnergy)} / {number(base.target)} E</small></div><div className="tc-progress-track"><div style={{width:progress+"%"}}/></div></>}
 <figure className="tc-trend"><figcaption>Recent complete days · energy used at gym</figcaption><div className="tc-trend-bars">{base.rows.map(d=><div key={d.day} title={d.day+" · "+number(d.gymEnergy)+" E"} style={{height:Math.max(2,d.gymEnergy/Math.max(1,...base.rows.map(x=>x.gymEnergy))*100)+"%"}}/>)}</div><div className="tc-trend-labels"><small>{base.rows[0]?.day}</small><small>{base.rows.at(-1)?.day}</small></div></figure><p className="tc-muted">Median of up to seven complete observed days in the last 30 days, not a target you must meet. Missing days are excluded.</p></>:<p className="tc-muted">The personal reference appears after three fully observed past days with complete gym energy. No guessed target.</p>}
 </section>
 </div>}
 {mode!=="training"&&<div className="tc-planner-col">
 <section className="tc-intel-card"><div className="tc-intel-heading"><strong>Progress over time</strong><span>{settings.progressSync?available+" comparable counters":"Paused in settings"}</span></div>
 <div className="tc-segmented" aria-label="Historical comparison window"><button className={range===7?"tc-tab-active":""} onClick={()=>setRange(7)}>7 days</button><button className={range===30?"tc-tab-active":""} onClick={()=>setRange(30)}>30 days</button></div>
 {settings.progressSync?<>{rows.map(row=><ChangeRow row={row} key={row.name}/>)}<p className="tc-muted">{stateLabel(extra.progressCurrent,true)} · {stateLabel(extra["progress"+range],true)}. Actual server timestamps are used for each interval; unavailable values remain blank. Profit counters are Torn's cumulative stats and not reconciled cash flow.</p></>:<p className="tc-muted">Historical statistics can be disabled separately in Settings.</p>}
 </section>
 </div>}
 </div>
 </div>
}

export function PortfolioIntelligencePanel({core,extra,now,profile=DEFAULT_PROFILE,jump}:{core:Sections;extra:Sections;now:number;profile?:GoalProfile;jump?:JumpGuide}){
 const [showProtected,setShowProtected]=useState(false),[allStocks,setAllStocks]=useState(false);
 const items=useMemo(()=>ownedInventoryValues(extra,now,profile.keepIds,reservedInventoryIds(core,extra)),[core,extra,profile.keepIds,Math.floor(now/60_000)]),stocks=useMemo(()=>stockPayoutCandidates(extra,core,now),[extra,core,Math.floor(now/60_000)]);
 const eligible=items.filter(x=>!x.protected&&(x.quotedNet!==undefined||x.shopNet!==undefined)),visible=showProtected?items:eligible;
 const plan=jump?capitalPlan(core,extra,jump,profile,now):undefined;
 const gap=(cost:number,walletGap:number|undefined,id:number)=>{const cash=plan?stockBudget(plan,id):undefined;return plan?cash===undefined?undefined:Math.max(0,cost-cash):walletGap;};
 const affordable=stocks.filter(s=>gap(s.capital,s.walletGap,s.id)===0),longTerm=stocks.filter(s=>gap(s.capital,s.walletGap,s.id)!==0),shown=allStocks?[...affordable,...longTerm]:affordable.slice(0,6);
 const observedValue=items.reduce((s,x)=>s+(x.catalogueValue??0),0);
 return <div className="tc-portfolio tc-planner-grid">
 <div className="tc-planner-col"><section className="tc-intel-card"><div className="tc-intel-heading"><strong>Inventory value & sale review</strong><span>{eligible.length} reviewable items</span></div>
 <div className="tc-mini-grid"><div><small>Observed catalogue subtotal</small><strong>{items.some(x=>x.catalogueValue!==undefined)?money(observedValue):"—"}</strong></div><div><small>Protected item types</small><strong>{items.filter(x=>x.protected).length}</strong></div></div>
 <label className="tc-step"><input type="checkbox" checked={showProtected} onChange={e=>setShowProtected(e.target.checked)}/>Show protected items too</label>
 {visible.slice(0,8).map(x=><div key={x.id} className="tc-task"><div className="tc-task-main"><strong>{x.name} × {number(x.quantity)}</strong><small>{x.reason}{x.quoteTime?" · quoted "+new Date(x.quoteTime).toLocaleTimeString():""}</small><small>{x.shopNet!==undefined?"Torn shop payout "+money(x.shopNet):"No documented local shop payout"}</small></div><div className="tc-task-side"><strong>{money(x.quotedNet??x.catalogueValue??x.shopNet)}</strong><small>{x.quotedNet!==undefined?"Listing proxy net":x.catalogueValue!==undefined?"Catalogue value":"Shop payout"}</small></div></div>)}
 {!visible.length&&<p className="tc-muted">No fresh unprotected tradable personal items with verified category coverage yet.</p>}
 <p className="tc-muted">Subtotal covers only observed tradable items, not total inventory or cash available. Museum materials and consumables are protected from sale suggestions. Market estimate uses 5% sale tax; listing prices are not guaranteed sales.</p><a href="https://www.torn.com/item.php" target="_blank" rel="noreferrer">Review inventory in Torn ↗</a>
 </section></div>
 <div className="tc-planner-col"><section className="tc-intel-card"><div className="tc-intel-heading"><strong>Stock benefit opportunities</strong><span>{stocks.filter(x=>x.annualYield!==undefined).length} priced payouts</span></div>
 {shown.map(s=><div key={s.id} className="tc-task"><div className="tc-task-main"><strong>{s.name} · {s.benefit}</strong><small>Price observed {new Date(s.priceAt).toLocaleTimeString()} · {number(s.ownedShares)} held · {number(s.totalTargetShares)} total target · {number(s.remainingShares)} remaining · {s.days}d payout cycle</small><small>{gap(s.capital,s.walletGap,s.id)===undefined?"Spendable balance unavailable":gap(s.capital,s.walletGap,s.id)!>0?money(gap(s.capital,s.walletGap,s.id))+" shortfall after reserves":"Within observed cash after reserves"}</small></div><div className="tc-task-side"><strong>{money(s.capital)}</strong><small>{s.annualYield!==undefined?s.annualYield.toFixed(2)+"% est. annual payout / full block":"Payout value unverified"}</small>{s.cycleNet!==undefined&&<small>{money(s.cycleNet)} est./cycle</small>}</div></div>)}
 {!stocks.length&&<p className="tc-muted">Waiting for fresh holdings and public stock catalogue.</p>}
 {stocks.length>0&&!affordable.length&&<p className="tc-muted">No verified affordable stock blocks. Long-term goals are not immediate actions.</p>}{stocks.length>0&&<button className="tc-secondary" onClick={()=>setAllStocks(v=>!v)}>{allStocks?"Hide long-term goals":"Show long-term stock goals ("+longTerm.length+")"}</button>}
 <p className="tc-muted">Only clearly matched cash/item payouts are priced. Annual payout divided by the full additional block value, not just remaining cash; share price changes, trade fees, and payout timing may affect returns. Passive bonuses are not monetized.</p><a href="https://www.torn.com/page.php?sid=stocks" target="_blank" rel="noreferrer">Review stocks in Torn ↗</a>
 </section></div>
 </div>
}
