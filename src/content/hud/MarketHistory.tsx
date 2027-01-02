import React,{useState} from "react";
import {compareProgress} from "../../api/activity";
import type {Sections} from "../../api/account-sync";
export function MarketHistory({extra,enabled,now}:{extra:Sections;enabled:boolean;now:number}){
 const [range,setRange]=useState<7|30>(7),rows=compareProgress(extra,range,now).filter(r=>["itemmarketrevenue","itemmarketfees","stocknetprofits","investedprofit"].includes(r.name));
 const format=(n:number|undefined)=>n===undefined?"Unavailable":"$"+n.toLocaleString(undefined,{maximumFractionDigits:0});
 return <details className="tc-advanced"><summary>Reported market &amp; investment history</summary>{!enabled?<p className="tc-muted">Progress reads are paused in Settings.</p>:<>
 <div className="tc-segmented" aria-label="Financial history interval"><button type="button" aria-pressed={range===7} onClick={()=>setRange(7)}>7 days</button><button type="button" aria-pressed={range===30} onClick={()=>setRange(30)}>30 days</button></div>
 <table className="tc-evidence-table"><thead><tr><th scope="col">Reported counter</th><th scope="col">Lifetime</th><th scope="col">Observed change</th></tr></thead><tbody>{rows.map(r=><tr key={r.name}><th scope="row">{r.label}</th><td>{format(r.current)}</td><td>{format(r.change)}{r.days!==undefined&&<small>{r.days.toFixed(1)} days between server observations</small>}</td></tr>)}</tbody></table>
 <small>Revenue, reported fees, and Torn's profit counters are independent cumulative observations. Item acquisition cost and sale matching are unavailable; this is not realized item or travel profit.</small></>}</details>;
}
