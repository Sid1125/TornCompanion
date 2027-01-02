import React,{useState} from "react";
import type {CompanionAction,Phase} from "../../api/action-queue";
import type {ReminderRecord} from "../../api/reminders";
import {formatDuration} from "../../api/dashboard";
const phases:Phase[]=["now","next","upcoming","blocked","completed"];
const labels:Record<Phase,string>={now:"Act now",next:"Next",upcoming:"Upcoming",blocked:"Blocked",completed:"Completed"};
export function ActionCard({action,open}:{action:CompanionAction;open:()=>void}){
 return <article className={"tc-next-card tc-phase-"+action.phase}>
  <div className="tc-action-title"><strong>{action.title}</strong><span className="tc-action-caption">{labels[action.phase]}</span></div>
  <p>{action.reason}</p>
  <div className="tc-action-buttons">{action.url&&action.id!=="jump"&&<a className="tc-jg-action" href={action.url} target="_blank" rel="noreferrer">Open Torn</a>}<button className={action.url&&action.id!=="jump"?"tc-link-button":"tc-primary"} onClick={open}>View details</button></div>
 </article>;
}
/** No game actions are executed; the queue is a readable schedule, not a card gallery. */
export function ActionQueue({queue,open,now,title="Action queue",initialPhase="now"}:{queue:CompanionAction[];open:(a:CompanionAction)=>void;now:number;title?:string;initialPhase?:Phase|"all"}){
 const [phase,setPhase]=useState<Phase|"all">(initialPhase);
 const rows=queue.filter(a=>phase==="all"||a.phase===phase);
 const tabs=initialPhase==="all"?["all",...phases] as const:phases;
 return <section className="tc-intel-card tc-action-ledger"><h3>{title}</h3>
  <div className="tc-phase-nav" aria-label="Action timing">{tabs.map(p=><button key={p} className={p===phase?"tc-tab-active":""} aria-pressed={p===phase} onClick={()=>setPhase(p)}>{p==="all"?"All":p[0].toUpperCase()+p.slice(1)} <span className="tc-tab-count">{p==="all"?queue.length:queue.filter(a=>a.phase===p).length}</span></button>)}</div>
  {rows.length?<div className="tc-ledger" role="list" aria-label={title}><div className="tc-ledger-head" aria-hidden="true"><span>Action</span><span>Review</span></div>
  {rows.map(a=><div className="tc-task tc-ledger-row" key={a.id} role="listitem"><div className="tc-task-main"><strong>{a.title}</strong><small>{a.reason}</small>{a.when!==undefined&&<small>{a.when>now?"In "+formatDuration((a.when-now)/1000):"Due · verify in Torn"}</small>}{phase==="all"&&<small className={"tc-row-phase tc-row-phase-"+a.phase}>{labels[a.phase]}</small>}</div><div className="tc-task-side"><button className="tc-link-button" onClick={()=>open(a)}>Details</button>{a.url&&<a href={a.url} target="_blank" rel="noreferrer">Review in Torn</a>}</div></div>)}
  </div>:<p className="tc-muted">No verified {phase==="all"?"financial":phase} actions.</p>}
 </section>;
}
export function nearAlerts(reminders:Record<string,ReminderRecord>,now:number){
 return Object.values(reminders).filter(r=>!r.delivered&&(r.snoozeUntil??r.dueAt)<=now+3600_000&&(!r.snoozeUntil||r.snoozeUntil<=now)).sort((a,b)=>Number(b.id==="jump")-Number(a.id==="jump")||(a.snoozeUntil??a.dueAt)-(b.snoozeUntil??b.dueAt));
}
