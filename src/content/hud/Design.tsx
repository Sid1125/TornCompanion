import React,{useEffect,useRef,useState} from "react";
import {INLINE_LABELS,INLINE_MODULES} from "../../api/account-settings";
import {PATHS} from "./QuickNavigation";
/** Original mark: open compass bracket and the next-decision chevron. */
export function Mark(){return <span className="tc-mark" aria-hidden="true"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H6L3 7v10l3 3h5"/><path d="m11 8 4 4-4 4m4-4h6"/></svg></span>}
export function NavIcon({name}:{name:string}){
 const paths:Record<string,React.ReactNode>={
  Home:<><path d="m3 10 9-7 9 7v10H3Z"/><path d="M9 20v-7h6v7"/></>,
  Training:<><path d="M3 9v6m3-9v12m12-12v12m3-9v6M6 12h12"/></>,
  Money:<><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18m-5 5h2"/></>,
  "Merits & progress":<><circle cx="12" cy="9" r="5"/><path d="m8 13-2 8 6-3 6 3-2-8"/></>,
  Activities:<><path d="M4 4h16v16H4zm4 5h8m-8 4h8m-8 4h5"/></>,
  Inbox:<><path d="M3 5h18v14H3zM3 13h5l2 3h4l2-3h5"/></>,
  Settings:<><path d="M4 7h16M4 12h16M4 17h16"/><circle cx="8" cy="7" r="2" fill="currentColor"/><circle cx="16" cy="12" r="2" fill="currentColor"/><circle cx="10" cy="17" r="2" fill="currentColor"/></>
 };
 return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{paths[name]??paths.Home}</svg>;
}
export function CommandSearch<V extends string>({views,go}:{views:{id:V;label:string;group:string}[];go:(id:V)=>void}){
 const dialog=useRef<HTMLDialogElement>(null),launch=useRef<HTMLButtonElement>(null),queryRef=useRef<HTMLInputElement>(null);
 const [query,setQuery]=useState(""),[opened,setOpened]=useState(false);
 function open(){setQuery("");setOpened(true);if(!dialog.current?.open)dialog.current?.showModal();}
 useEffect(()=>{if(opened)queryRef.current?.focus();},[opened]);
 useEffect(()=>{const handle=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();open();}};window.addEventListener("keydown",handle);return()=>window.removeEventListener("keydown",handle);},[]);
 const match=query.trim().toLowerCase(),internal=views.filter(v=>(v.group+" "+v.label).toLowerCase().includes(match)),links=INLINE_MODULES.filter(k=>INLINE_LABELS[k].toLowerCase().includes(match)||k.includes(match));
 function close(){dialog.current?.close();launch.current?.focus();}
 function arrows(e:React.KeyboardEvent){if(e.key==="Escape"){e.preventDefault();e.stopPropagation();close();return;}if(e.key==="Tab"){
 const focusable=Array.from(dialog.current?.querySelectorAll<HTMLElement>("input:not([disabled]),button:not([disabled]),a[href]")??[]).filter(x=>x.getClientRects().length>0);
 const first=focusable[0],last=focusable.at(-1);
 if(first&&last&&((e.shiftKey&&document.activeElement===first)||(!e.shiftKey&&document.activeElement===last))){e.preventDefault();(e.shiftKey?last:first).focus();}return;
 }if(e.key!=="ArrowDown"&&e.key!=="ArrowUp")return;const rows=Array.from(dialog.current?.querySelectorAll<HTMLElement>(".tc-command-row")??[]),index=rows.indexOf(document.activeElement as HTMLElement);if(rows.length){e.preventDefault();rows[index<0?(e.key==="ArrowDown"?0:rows.length-1):(index+(e.key==="ArrowDown"?1:-1)+rows.length)%rows.length]?.focus();}}
 return <>
 <button type="button" ref={launch} className="tc-secondary tc-command-launch" onClick={open} aria-label="Search companion commands"> <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="8" cy="8" r="5"/><path d="m12 12 5 5"/></svg> <span>Search</span><kbd className="tc-keyhint">Ctrl / ⌘ K</kbd></button>
 <dialog ref={dialog} className="tc-command-dialog" aria-label="Search companion commands" onClose={()=>{setOpened(false);launch.current?.focus();}} onKeyDown={arrows}>{opened&&<>
 <form className="tc-command-form" onSubmit={e=>{e.preventDefault();if(internal.length){go(internal[0].id);close();}}}><input ref={queryRef} className="tc-input" type="search" aria-label="Find a command" placeholder="Jump, inventory, racing…" value={query} onChange={e=>setQuery(e.target.value)}/><button type="button" className="tc-secondary" onClick={close}>Close</button></form>
 <div className="tc-command-list">{internal.length>0&&<small>Companion views</small>}{internal.map(v=><button type="button" key={v.id} className="tc-command-row" onClick={()=>{go(v.id);close();}}><span>{v.label}</span><small>{v.group}</small></button>)}{links.length>0&&<small>Open Torn manually</small>}{links.map(k=><a key={k} className="tc-command-row" href={"https://www.torn.com/"+PATHS[k]} target="_blank" rel="noopener noreferrer" onClick={close}><span>{INLINE_LABELS[k]}</span><small>Open ↗</small></a>)}{!internal.length&&!links.length&&<p className="tc-muted">No matching command.</p>}</div>
 <footer>↑ ↓ Select · Enter open view · Esc close. Torn actions always remain manual.</footer></>}
 </dialog></>;
}
