import React,{useState} from "react";
import {INLINE_LABELS,INLINE_MODULES,type InlineModule} from "../../api/account-settings";
export const PATHS:Record<InlineModule,string>={home:"index.php",gym:"gym.php",items:"item.php",market:"page.php?sid=ItemMarket",bank:"bank.php",stocks:"page.php?sid=stocks",awards:"awards.php",education:"education.php",crimes:"page.php?sid=crimes",missions:"mission.php",faction:"factions.php?step=your&type=1",travel:"travelagency.php",museum:"museum.php",points:"points.php",company:"job.php",racing:"page.php?sid=racing",hospital:"hospitalview.php",jail:"jailview.php"};
export function QuickNavigation({pinned=[],onPins}:{pinned?:InlineModule[];onPins?:(pins:InlineModule[])=>void}){
 const [query,setQuery]=useState("");
 const links=INLINE_MODULES.filter(k=>INLINE_LABELS[k].toLowerCase().includes(query.trim().toLowerCase())||k.includes(query.trim().toLowerCase()));
 const link=(k:InlineModule)=><a key={k} className="tc-secondary" href={"https://www.torn.com/"+PATHS[k]} target="_blank" rel="noopener noreferrer">{INLINE_LABELS[k]} ↗</a>;
 return <div className="tc-quick-nav">{pinned.length>0&&<div className="tc-pinned-links" aria-label="Pinned Torn links">{pinned.map(link)}</div>}<details className="tc-advanced"><summary>Quick navigation</summary><label className="tc-label">Find a Torn menu<input className="tc-input" type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Gym, bank, racing…"/></label>
 <div className="tc-quick-links">{links.map(k=><div className="tc-pin-row" key={k}>{link(k)}{onPins&&<button type="button" className="tc-secondary" aria-label={(pinned.includes(k)?"Unpin ":"Pin ")+INLINE_LABELS[k]} aria-pressed={pinned.includes(k)} disabled={!pinned.includes(k)&&pinned.length>=6} onClick={()=>onPins(pinned.includes(k)?pinned.filter(x=>x!==k):[...pinned,k])}>{pinned.includes(k)?"★":"☆"}</button>}</div>)}</div>
 {!links.length&&<small className="tc-muted">No matching menu.</small>}{onPins&&<small className="tc-muted">Pin up to six frequently used menus.</small>}</details></div>;
}
