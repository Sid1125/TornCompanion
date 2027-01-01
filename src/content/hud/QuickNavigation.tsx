import React,{useState} from "react";
import {INLINE_LABELS,type InlineModule} from "../../api/account-settings";
const PATHS:Record<InlineModule,string>={home:"index.php",gym:"gym.php",items:"item.php",market:"page.php?sid=ItemMarket",bank:"bank.php",stocks:"page.php?sid=stocks",awards:"awards.php",education:"education.php",crimes:"page.php?sid=crimes",missions:"mission.php",faction:"factions.php?step=your&type=1",travel:"travelagency.php",museum:"museum.php",points:"points.php",company:"job.php",racing:"page.php?sid=racing",hospital:"hospitalview.php",jail:"jailview.php"};
export function QuickNavigation(){
 const [query,setQuery]=useState("");
 const links=(Object.keys(PATHS) as InlineModule[]).filter(k=>INLINE_LABELS[k].toLowerCase().includes(query.trim().toLowerCase())||k.includes(query.trim().toLowerCase()));
 return <details className="tc-advanced"><summary>Quick navigation</summary><label className="tc-label">Find a Torn menu<input className="tc-input" type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Gym, bank, racing…"/></label>
 <div className="tc-quick-links">{links.map(k=><a key={k} className="tc-secondary" href={"https://www.torn.com/"+PATHS[k]} target="_blank" rel="noopener noreferrer">{INLINE_LABELS[k]} ↗</a>)}</div>
 {!links.length&&<small className="tc-muted">No matching menu.</small>}</details>;
}
