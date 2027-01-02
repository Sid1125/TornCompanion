import React,{useState} from "react";
import {crimeProgress,trainingPath,type CrimeObservation} from "../../api/progress-path";
import type {TrainingSnapshot,SkillObservation} from "../../shared/history-client";
import type {Sections} from "../../api/account-sync";
import type {GoalProfile} from "../../api/goal-profile";
const fmt=(x:number|undefined,dec=0)=>x===undefined?"Unavailable":x.toLocaleString(undefined,{maximumFractionDigits:dec});
const signed=(x:number|undefined,dec=0)=>x===undefined?"No comparable interval":(x>0?"+":"")+fmt(x,dec);
export function CrimeProgressPanel({extra,history,skills,now}:{extra:Sections;history:CrimeObservation[];skills:SkillObservation[];now:number}){
 const [days,setDays]=useState<1|7>(7),p=crimeProgress(extra,history,skills,days,now),total=p.rows.find(r=>r.key==="total");
 return <section className="tc-intel-card"><div className="tc-intel-heading"><strong>Crime progress</strong><span>{p.at?new Date(p.at).toLocaleString():"Recent record unavailable"}</span></div>
 <div className="tc-segmented" aria-label="Crime progress interval"><button aria-pressed={days===1} className={days===1?"tc-tab-active":""} onClick={()=>setDays(1)}>Approx. 24h</button><button aria-pressed={days===7} className={days===7?"tc-tab-active":""} onClick={()=>setDays(7)}>Approx. 7 days</button></div>
 <div className="tc-mini-grid"><div><small>Lifetime recorded crimes</small><strong>{fmt(total?.current)}</strong></div><div><small>Counter change</small><strong>{signed(total?.change?.change)}</strong>{total?.change&&<small>{total.change.hours.toFixed(1)}h actual interval</small>}</div></div>
 <details className="tc-advanced"><summary>Category counters &amp; skill changes</summary>{p.rows.filter(r=>r.key!=="total").map(r=><div className="tc-health-row" key={r.key}><span>{r.key.replaceAll("_"," ")}</span><strong>{fmt(r.current)} · {signed(r.change?.change)}{r.change?" / "+r.change.hours.toFixed(1)+"h":""}</strong></div>)}
 {p.skills.map(r=><div className="tc-health-row" key={r.slug}><span>{r.name} skill</span><strong>{fmt(r.current,2)} · {signed(r.change?.change,2)}{r.change?" / "+r.change.hours.toFixed(1)+"h":""}</strong></div>)}</details>
 <small>Observed Crimes 2.0 record counters and skill changes only. Missing baseline, reset and unavailable fields are not zero. No success probability, nerve efficiency or earnings inferred.</small><a href="https://www.torn.com/page.php?sid=crimes" target="_blank" rel="noreferrer">Review crimes ↗</a></section>;
}
export function TrainingPathPanel({extra,profile,history,now,enabled}:{extra:Sections;profile:GoalProfile;history:TrainingSnapshot[];now:number;enabled:boolean}){
 const p=trainingPath(extra,profile,history,now,enabled);
 return <section className="tc-intel-card"><div className="tc-intel-heading"><strong>Training progress path</strong><span>Observed change, not gain prediction</span></div>
 {p.target!==undefined&&<div className="tc-goal-row"><strong>{fmt(p.remaining)} stats remaining</strong><small>Current {fmt(p.current)} / target {fmt(p.target)}{p.remaining===0?" · goal reached":""}</small>{p.eta&&p.remaining!>0?<strong>At recent pace: {p.eta.min===p.eta.max?p.eta.min:p.eta.min+"–"+p.eta.max} days</strong>:p.remaining!==0&&<small>{enabled?"Goal-duration estimate needs positive recent 7- and 30-day comparable API counters.":"Historical progress reads disabled."}</small>}</div>}
 {p.paces.map(x=><div className="tc-health-row" key={x.days}><span>Approx. {x.days}d observed pace ({x.actualDays.toFixed(1)}d)<small>{new Date(x.baselineAt).toISOString().slice(0,10)} → {new Date(x.latestAt).toISOString().slice(0,10)} TCT</small></span><strong>{fmt(x.perDay,1)} stats/day</strong></div>)}
 <details className="tc-advanced"><summary>Per-stat change (approx. 7 days)</summary>{p.observed.map(x=><div className="tc-health-row" key={x.stat}><span>{x.stat}</span><strong>{fmt(x.current)} · {signed(x.change?.change)}{x.change?" / "+x.change.hours.toFixed(1)+"h":""}</strong></div>)}</details>
 <small>Conditional extrapolation from observed total-stat changes across two windows; training patterns, happiness and modifiers can change. No calculated gains per energy or guaranteed completion date.</small></section>;
}
