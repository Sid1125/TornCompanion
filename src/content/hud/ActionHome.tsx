import React,{useState} from "react";
import type {CompanionAction,Phase} from "../../api/action-queue";
import type {ReminderRecord} from "../../api/reminders";
import {formatDuration} from "../../api/dashboard";
const phases:Phase[]=["now","next","upcoming","blocked","completed"];
export function ActionCard({action,open}:{action:CompanionAction;open:()=>void}){
 return <article className={"tc-next-card tc-phase-"+action.phase}><div className="tc-action-caption">{action.phase==="now"?"Act now":action.phase==="blocked"?"Resolve blocker":action.phase==="next"?"Next":action.phase}</div><strong>{action.title}</strong><p>{action.reason}</p><div className="tc-action-buttons">{action.url&&action.id!=="jump"&&<a className="tc-jg-action" href={action.url} target="_blank" rel="noreferrer">Open Torn ↗</a>}<button className="tc-secondary" onClick={open}>View details</button></div></article>;
}
export function ActionQueue({queue,open,now}:{queue:CompanionAction[];open:(a:CompanionAction)=>void;now:number}){
 const [phase,setPhase]=useState<Phase>("now");
 const rows=queue.filter(a=>a.phase===phase);
 return <section className="tc-intel-card"><h3>Action queue</h3><div className="tc-phase-nav" aria-label="Action timing">{phases.map(p=><button key={p} className={p===phase?"tc-tab-active":""} aria-pressed={p===phase} onClick={()=>setPhase(p)}>{p[0].toUpperCase()+p.slice(1)} · {queue.filter(a=>a.phase===p).length}</button>)}</div>{rows.length?rows.map(a=><div className="tc-task" key={a.id}><div className="tc-task-main"><strong>{a.title}</strong><small>{a.reason}</small>{a.when!==undefined&&<small>{a.when>now?"In "+formatDuration((a.when-now)/1000):"Due · verify in Torn"}</small>}</div><div className="tc-task-side"><button className="tc-secondary" onClick={()=>open(a)}>Details</button>{a.url&&<a href={a.url} target="_blank" rel="noreferrer">Review ↗</a>}</div></div>):<p className="tc-muted">No verified {phase} actions.</p>}</section>;
}
export function nearAlerts(reminders:Record<string,ReminderRecord>,now:number){
 return Object.values(reminders).filter(r=>!r.delivered&&(r.snoozeUntil??r.dueAt)<=now+3600_000&&(!r.snoozeUntil||r.snoozeUntil<=now)).sort((a,b)=>Number(b.id==="jump")-Number(a.id==="jump")||(a.snoozeUntil??a.dueAt)-(b.snoozeUntil??b.dueAt));
}
