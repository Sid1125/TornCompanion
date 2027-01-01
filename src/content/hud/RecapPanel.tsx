import React,{useState,useMemo} from "react";
import {recap,type ObservedChange} from "../../api/observed-recap";
import type {ActivityObservation,SkillObservation,FinanceSnapshot,TrainingSnapshot} from "../../shared/history-client";
import type {CompanionSettings} from "../../api/account-settings";
const sign=(n:number,money=false)=>(n>0?"+":n<0?"−":"")+(money?"$":"")+Math.abs(Math.round(n)).toLocaleString();
function Result({label,change,money=false}:{label:string;change?:ObservedChange;money?:boolean}){
 return <div className="tc-goal-row"><div className="tc-items-heading"><strong>{label}</strong><b className={change&&change.change>0?"tc-positive":change&&change.change<0?"tc-negative":""}>{change?sign(change.change,money):"Unavailable"}</b></div><small>{change?new Date(change.baseline.at).toLocaleString()+" → "+new Date(change.latest.at).toLocaleString()+" · "+change.hours.toFixed(1)+"h between observations":"Need two comparable observations near this interval."}</small></div>
}
export function RecapPanel({training,finance,activity,skills,settings,now}:{training:TrainingSnapshot[];finance:FinanceSnapshot[];activity:ActivityObservation[];skills:SkillObservation[];settings:CompanionSettings;now:number}){
 const [days,setDays]=useState<1|7>(7),r=useMemo(()=>recap(training,finance,settings.activityLogs?activity:[],skills,days,now),[training,finance,activity,skills,settings.activityLogs,days,Math.floor(now/60000)]);
 return <section className="tc-intel-card"><div className="tc-intel-heading"><strong>Observed account recap</strong><span>Local observations</span></div><div className="tc-segmented" aria-label="Recap interval"><button aria-pressed={days===1} className={days===1?"tc-tab-active":""} onClick={()=>setDays(1)}>Approx. 24h</button><button aria-pressed={days===7} className={days===7?"tc-tab-active":""} onClick={()=>setDays(7)}>Approx. 7 days</button></div>
 <Result label="Battle stats change" change={r.stats}/><Result label="Net worth change" change={r.networth} money/><Result label="Wallet balance change" change={r.wallet} money/>
 <div className="tc-goal-row"><div className="tc-items-heading"><strong>Recorded gym energy</strong><b>{r.gym.total===undefined?"Unavailable":r.gym.total.toLocaleString()+" E"}</b></div><small>{settings.activityLogs?r.gym.days+" of "+days+" complete prior UTC game days observed. Missing days excluded.":"Selected activity journal paused."}</small></div>
 {r.skillChanges.length>0&&<details className="tc-advanced"><summary>Observed skill changes ({r.skillChanges.length})</summary>{r.skillChanges.map(s=><Result key={s.slug} label={s.slug.replaceAll("_"," ")} change={s}/>)}</details>}
 <p className="tc-muted">Balance changes include transfers, valuation changes and spending; not profit or income. No gains are attributed to a particular jump, crime or trip without supporting evidence. Intervals use actual captured timestamps; no missing days are estimated.</p></section>
}
