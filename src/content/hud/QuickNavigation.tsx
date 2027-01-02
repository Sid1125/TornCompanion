import React,{useState} from "react";
import {INLINE_LABELS,INLINE_MODULES,type InlineModule} from "../../api/account-settings";
export {PAGE_PATHS as PATHS} from "../../api/page-context";
import {PAGE_PATHS as PATHS} from "../../api/page-context";
export function QuickNavigation({pinned=[],onPins}:{pinned?:InlineModule[];onPins?:(pins:InlineModule[])=>void}){
 const [query,setQuery]=useState("");
 const links=INLINE_MODULES.filter(k=>INLINE_LABELS[k].toLowerCase().includes(query.trim().toLowerCase())||k.includes(query.trim().toLowerCase()));
 const link=(k:InlineModule)=><a key={k} className="tc-secondary" href={"https://www.torn.com/"+PATHS[k]} target="_blank" rel="noopener noreferrer">{INLINE_LABELS[k]} ↗</a>;
 return <div className="tc-quick-nav">{pinned.length>0&&<div className="tc-pinned-links" aria-label="Pinned Torn links">{pinned.map(link)}</div>}<details className="tc-advanced"><summary>Quick navigation</summary><label className="tc-label">Find a Torn menu<input className="tc-input" type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Gym, bank, racing…"/></label>
 <div className="tc-quick-links">{links.map(k=><div className="tc-pin-row" key={k}>{link(k)}{onPins&&<button type="button" className="tc-secondary" aria-label={(pinned.includes(k)?"Unpin ":"Pin ")+INLINE_LABELS[k]} aria-pressed={pinned.includes(k)} disabled={!pinned.includes(k)&&pinned.length>=6} onClick={()=>onPins(pinned.includes(k)?pinned.filter(x=>x!==k):[...pinned,k])}>{pinned.includes(k)?"★":"☆"}</button>}</div>)}</div>
 {!links.length&&<small className="tc-muted">No matching menu.</small>}{onPins&&<small className="tc-muted">Pin up to six frequently used menus.</small>}</details></div>;
}
