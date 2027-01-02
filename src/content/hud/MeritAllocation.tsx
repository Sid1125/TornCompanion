import React from "react";
import type {Sections} from "../../api/account-sync";
import type {Focus} from "../../api/goal-profile";
import {meritAllocation} from "../../api/merit-allocation";
export function MeritAllocation({extra,focus,now}:{extra:Sections;focus:Focus;now:number}){
 const p=meritAllocation(extra,focus,now);
 return <details className="tc-advanced"><summary>Merit allocation scenarios</summary><div className="tc-intel-card"><strong>{p.available===undefined?"Current allocation unavailable":p.available+" unspent merits"}</strong><small>{p.reason}</small>
 {p.options.slice(0,5).map(o=><div className="tc-goal-row" key={o.id}><strong>{o.name} · {o.current}/10</strong><small>{o.target>o.current?"Up to "+o.target+"/10 · "+o.totalCost+" merits · "+o.effect:"Next level costs "+o.cost+" merits"}</small><small>{o.note}</small></div>)}
 {p.options.length>5&&<details className="tc-advanced"><summary>More alternatives</summary>{p.options.slice(5).map(o=><div className="tc-health-row" key={o.id}><span>{o.name} {o.current}/10</span><small>{o.target>o.current?o.target+"/10 for "+o.totalCost+" merits":"Next costs "+o.cost}</small></div>)}</details>}
 <a href="https://www.torn.com/page.php?sid=awards" target="_blank" rel="noopener noreferrer">Review upgrades manually ↗</a><small>No resets or spending automated. Effects use published merit rules; other bonuses and progression are not predicted.</small></div></details>;
}
