import React,{useState} from "react";
import {FOCUSES,FOCUS_LABELS,STATS,MAX_WATCH,exportProfile,importProfile,toggleWatch,type GoalProfile} from "../../api/goal-profile";
import {goalProgress,trainingDirection,fundingReview} from "../../api/goal-intelligence";
import {watchObservations} from "../../api/price-watch";
import {body,type Sections} from "../../api/account-sync";
import {fresh} from "../../api/life-planner";
import {summarizeItemCatalogue} from "../../api/item-catalogue";
import {stockPayoutCandidates} from "../../api/portfolio-intelligence";
import {marketItemUrl} from "../../api/page-context";
import type {JumpGuide} from "../../api/jump-guide";
import type {QuoteObservation} from "../../shared/history-client";
const fmt=(n:number|undefined,money=false)=>n===undefined?"Unavailable":(money?"$":"")+Math.round(n).toLocaleString();
type Save=(p:GoalProfile)=>Promise<boolean>;
interface Props{profile:GoalProfile;ready:boolean;busy:boolean;save:Save;core:Sections;extra:Sections;jump:JumpGuide;now:number}
export function GoalProgressCards({profile,core,extra,jump,now}:{profile:GoalProfile;core:Sections;extra:Sections;jump:JumpGuide;now:number}){
 const goals=goalProgress(core,extra,jump,profile,now);
 return goals.length>0?<section className="tc-intel-card"><div className="tc-intel-heading"><strong>Your goals</strong><span>Verified observations</span></div>{goals.map(g=>{
  const ratio=g.current!==undefined&&g.target!==undefined&&g.target>0?Math.min(g.complete?100:99,Math.floor(g.current/g.target*100)):undefined;
  return <div className="tc-goal-row" key={g.id}><div className="tc-items-heading"><strong>{g.label}</strong><small>{g.complete?"Reached":ratio!==undefined?ratio+"%":"Waiting for data"}</small></div><strong>{fmt(g.current,g.unit==="cash")} / {fmt(g.target,g.unit==="cash")}{g.unit==="energy"?" E":""}</strong>{ratio!==undefined&&<div className="tc-progress-track" role="progressbar" aria-label={g.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={ratio}><div style={{width:ratio+"%"}}/></div>}<small>{g.detail}</small></div>;
 })}</section>:null;
}
export function FocusPicker({profile,ready,busy,save,compact=false}:Pick<Props,"profile"|"ready"|"busy"|"save">&{compact?:boolean}){
 return <div className="tc-focus-picker"><div className="tc-items-heading"><strong>Current focus</strong><span>{ready?FOCUS_LABELS[profile.focus]:"Checking preferences"}</span></div>
 <div className="tc-focus-buttons" aria-label="Personal goal focus">{FOCUSES.map(f=><button type="button" key={f} className={"tc-secondary"+(profile.focus===f?" tc-tab-active":"")} aria-pressed={profile.focus===f} disabled={!ready||busy} onClick={()=>void save({...profile,focus:f})}>{FOCUS_LABELS[f]}</button>)}</div>
 {!compact&&<small>Changes the priority of safe, verified suggestions. Jump timing, resource caps and deadlines still take precedence.</small>}</div>;
}
export function GoalSettings(props:Props){
 const {profile,ready,busy,save,extra,core,now}=props;
 const [transfer,setTransfer]=useState(""),[preview,setPreview]=useState<GoalProfile>(),[message,setMessage]=useState("");
 const stocks=stockPayoutCandidates(extra,core,now);
 const [edit,setEdit]=useState<{cashFloor?:string;walletTarget?:string;statTarget?:string;dailyGymEnergy?:string}>({});
 const values=Object.fromEntries((["cashFloor","walletTarget","statTarget","dailyGymEnergy"] as const).map(k=>[k,edit[k]??String(profile[k]??"")]));
 return <section className="tc-intel-card"><h3>Personal goals & spending guard</h3><FocusPicker {...props}/>
 <p className="tc-muted">Choose a focus once; all other goals are optional. Preferences are stored privately per verified Torn account.</p>
 <label className="tc-label">Training preference<select className="tc-input" value={profile.training} disabled={!ready||busy} onChange={e=>void save({...profile,training:e.target.value as GoalProfile["training"]})}><option value="balanced">Balance the lowest stat</option>{STATS.map(s=><option key={s} value={s}>{s[0].toUpperCase()+s.slice(1)} specialization</option>)}</select></label>
 <details className="tc-advanced"><summary>Optional targets & wallet reserve</summary><div className="tc-plan-input-grid">{([["cashFloor","Keep at least this much cash ($)"],["walletTarget","Wallet target ($)"],["statTarget","Total battle stat target"],["dailyGymEnergy","Daily gym energy target"]] as const).map(([k,label])=><label className="tc-label" key={k}>{label}<input className="tc-input" type="number" min={0} value={values[k]} disabled={!ready||busy} onChange={e=>setEdit(v=>({...v,[k]:e.target.value}))} placeholder="Optional"/></label>)}</div>
 <button type="button" className="tc-secondary" disabled={!ready||busy||!Object.keys(edit).length} onClick={async()=>{if(await save({...profile,...Object.fromEntries(Object.entries(edit).map(([k,v])=>[k,Number(v)||undefined]))}))setEdit({});}}>Save optional targets</button>
 <label className="tc-label">Stock benefit goal<select className="tc-input" disabled={!ready||busy} value={profile.stockGoal??""} onChange={e=>void save({...profile,stockGoal:Number(e.target.value)||undefined})}><option value="">Default · next SYM block</option>{profile.stockGoal&&!stocks.some(s=>s.id===profile.stockGoal)&&<option value={profile.stockGoal}>Saved stock · waiting for data</option>}{stocks.map(s=><option key={s.id} value={s.id}>{s.name} · {s.benefit}</option>)}</select></label>
 <label className="tc-step"><input type="checkbox" checked={profile.protectGoals!==false} disabled={!ready||busy} onChange={e=>void save({...profile,protectGoals:e.target.checked})}/>Protect wallet and selected stock goals from other spending</label><small>Wallet floor applies to new jump purchases. Saved wallet and explicit stock goals earmark discretionary cash after the jump when the protection switch is on. Targets do not schedule gameplay.</small></details>
 <details className="tc-advanced"><summary>Transfer preferences (no API key or history)</summary><button className="tc-secondary" disabled={!ready} onClick={()=>{setTransfer(exportProfile(profile));setPreview(undefined);setMessage("Copy the preferences below.");}}>Prepare export</button>
  <label className="tc-label">Preferences JSON<textarea className="tc-input" rows={4} value={transfer} onChange={e=>{setTransfer(e.target.value);setPreview(undefined);setMessage("");}} placeholder="Paste a previously exported preference file"/></label>
  <button className="tc-secondary" disabled={!ready||!transfer.trim()} onClick={()=>{const p=importProfile(transfer,profile);setPreview(p);setMessage(p?"Review the replacement below.":"Invalid preference format. Nothing changed.");}}>Preview import</button>
  {preview&&<div className="tc-goal-row"><strong>{FOCUS_LABELS[preview.focus]} · reserve {fmt(preview.cashFloor,true)}</strong><small>{preview.watch.length} watched items · {preview.keepIds.length} protected items · training: {preview.training}. Replaces this account's preferences only.</small><button type="button" className="tc-primary" disabled={busy} onClick={async()=>{if(await save({...preview,revision:profile.revision})){setPreview(undefined);setMessage("Preferences imported.");}}}>Apply imported preferences</button></div>}{message&&<small role="status">{message}</small>}
 </details></section>;
}
export function TrainingDirectionCard({profile,extra,now}:{profile:GoalProfile;extra:Sections;now:number}){
 const d=trainingDirection(extra,profile,now);
 return <section className="tc-intel-card"><div className="tc-intel-heading"><strong>Training direction</strong><span>{profile.training==="balanced"?"Balance":"Specialize"}</span></div>{d?<><strong className="tc-goal-title">{d.stat[0].toUpperCase()+d.stat.slice(1)} · {fmt(d.observed)}</strong><small>{d.share.toFixed(1)}% of observed total · {d.reason}</small>{d.gym&&<p className="tc-muted">Best observed unlocked modifier: {d.gym} · {d.modifier}{d.current?" · Current gym":""}{d.energyCost!==undefined?" · "+d.energyCost+" E per train":""}. Compare manually before changing gyms.</p>}</>:<p className="tc-muted">Recent complete battle stats needed for a personalized direction.</p>}<a href="https://www.torn.com/gym.php" target="_blank" rel="noreferrer">Review gym ↗</a></section>;
}
export function SpendingCard({profile,core,extra,jump,now}:{profile:GoalProfile;core:Sections;extra:Sections;jump:JumpGuide;now:number}){
 const r=fundingReview(core,extra,jump,profile,now),p=r.plan;
 const funded=p.base.wallet!==undefined&&p.base.reserved!==undefined?Math.min(p.base.wallet,p.base.reserved):undefined;
 return <section className="tc-intel-card"><div className="tc-intel-heading"><strong>Cash allocation</strong><span>Virtual earmarks · no transfers</span></div>
 <div className="tc-mini-grid"><div><small>Discretionary after goals</small><strong>{fmt(p.discretionary.available,true)}</strong></div><div><small>Jump + cash floor needed</small><strong>{fmt(p.base.reserved,true)}</strong></div></div>
 {funded!==undefined&&p.base.wallet!>0&&p.discretionary.available!==undefined&&<div className="tc-capital-bar" role="img" aria-label="Wallet divided between jump and floor, wallet goal, stock goal and discretionary cash">
 {[funded,p.walletGoalReserve??0,p.stockReserve??0,p.discretionary.available].map((v,i)=><span key={i} className={"tc-capital-segment tc-capital-"+i} style={{width:100*v/p.base.wallet!+"%"}}/>)}</div>}
 <small>{p.discretionary.reason} {p.protectedGoals?"Explicit targets are protected.":"Optional target protection is off."}</small>
 {p.base.reserved!==undefined&&p.base.wallet!==undefined&&p.base.reserved>p.base.wallet&&<small className="tc-section-warning">Jump/floor requirement shortfall {fmt(p.base.reserved-p.base.wallet,true)}.</small>}
 {profile.walletTarget!==undefined&&<div className="tc-health-row"><span>Wallet target (after jump; includes floor)</span><strong>{fmt(profile.walletTarget,true)}</strong></div>}
 {profile.walletTarget!==undefined&&<div className="tc-health-row"><span>Additional wallet earmark · gap</span><strong>{fmt(p.walletGoalReserve,true)} · {fmt(p.walletGoalGap,true)}</strong></div>}
 {profile.stockGoal!==undefined&&<div className="tc-goal-row"><strong>{p.stock?.name??"Selected stock"} next block</strong><small>Reserved {fmt(p.stockReserve,true)} · cost {fmt(p.stock?.capital,true)} · shortfall {fmt(p.stockGap,true)}.</small><small>Saved target only; cash stays in your wallet until you choose to spend it.</small></div>}
 {profile.stockGoal===undefined&&r.stock&&<div className="tc-health-row"><span>{r.stock.name} next block · illustrative gap</span><strong>{fmt(r.goalGap,true)}</strong></div>}
 {r.items.length>0&&<small>{r.items.length} unprotected reviewable types · {fmt(r.shopSubtotal,true)} documented local-shop subtotal; not counted as cash until sold.</small>}
 {p.bank&&<details className="tc-advanced"><summary>Locked bank investment · {new Date(p.bank.at).toLocaleString()}</summary><small>Reported amount {fmt(p.bank.amount,true)} · reported profit {fmt(p.bank.projectedProfit,true)}. Excluded from current allocation until the wallet observation changes. Confirm actual maturity and payout in Torn.</small><a href="https://www.torn.com/bank.php" target="_blank" rel="noreferrer">Review bank ↗</a></details>}
 <small>Other opportunities are alternatives using the same discretionary cash; do not add their estimates together.</small></section>;
}
export function PersonalWatchlist(props:Props&{history:QuoteObservation[]}){
 const {profile,ready,busy,save,core,extra,jump,now,history}=props,[query,setQuery]=useState(""),[draft,setDraft]=useState<Record<number,string>>({});
 const rows=watchObservations(core,extra,jump,profile,now);
 const cat=fresh(extra.itemCatalogue,now,48*3600000)?summarizeItemCatalogue(body(extra.itemCatalogue)):[];
 const choices=query.trim()?cat.filter(x=>x.name.toLowerCase().includes(query.trim().toLowerCase())&&!profile.watch.some(w=>w.id===x.id)).slice(0,5):[];
 return <section className="tc-intel-card"><div className="tc-intel-heading"><strong>Personal price watchlist</strong><span>{profile.watch.length}/{MAX_WATCH}</span></div><p className="tc-muted">Automatically checks these items with the shared API budget. Optional price thresholds alert only on a fresh funded quote; manual review only.</p>
 <label className="tc-label">Find item to watch<input className="tc-input" type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Item name…"/></label>
 <div className="tc-focus-buttons">{choices.map(c=><button className="tc-secondary" key={c.id} disabled={!ready||busy||profile.watch.length>=MAX_WATCH} onClick={()=>{void save(toggleWatch(profile,c.id));setQuery("");}}>Watch {c.name}</button>)}</div>
 {rows.map(r=>{const samples=history.filter(x=>x.itemId===r.id&&x.capturedAt<=now).sort((a,b)=>b.capturedAt-a.capturedAt).slice(0,12).reverse(),max=Math.max(1,...samples.map(s=>s.price));return <div className="tc-goal-row" key={r.id}><div className="tc-items-heading"><strong>{r.name}</strong><button className="tc-secondary" disabled={!ready||busy} onClick={()=>void save(toggleWatch(profile,r.id))}>Remove</button></div>
 <strong>{fmt(r.price,true)} {r.quantity!==undefined&&<small>· {r.quantity.toLocaleString()} at lowest</small>}</strong><small>{r.detail}{r.at!==undefined?" · quote "+new Date(r.at).toLocaleTimeString():""}</small>
 {samples.length>=2&&<figure className="tc-trend"><figcaption>Last {samples.length} genuine quote observations</figcaption><div className="tc-trend-bars">{samples.map(s=><div key={s.id} style={{height:Math.max(2,s.price/max*100)+"%"}} title={new Date(s.capturedAt).toLocaleString()+" · "+fmt(s.price,true)}/>)}</div></figure>}
 <label className="tc-label">Alert at or below ($)<input className="tc-input" type="number" min="0" value={draft[r.id]??String(r.threshold??"")} onChange={e=>setDraft(d=>({...d,[r.id]:e.target.value}))} placeholder="Optional"/></label><div className="tc-action-buttons"><button className="tc-secondary" disabled={!ready||busy||draft[r.id]===undefined} onClick={async()=>{if(await save({...profile,watch:profile.watch.map(w=>w.id===r.id?{...w,buyBelow:Number(draft[r.id])||undefined}:w)}))setDraft(d=>{const n={...d};delete n[r.id];return n;});}}>Save threshold</button><a href={marketItemUrl(r.id)} target="_blank" rel="noreferrer">Open market ↗</a></div></div>})}
 {!rows.length&&<small>Watch an item here or directly on Torn's Item Market.</small>}</section>;
}
