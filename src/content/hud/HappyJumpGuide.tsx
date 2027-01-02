import React from "react";
import { formatDuration } from "../../api/dashboard";
import type { JumpGuide, JumpPreferences } from "../../api/jump-guide";

const money=(n:number)=>"$"+Math.round(n).toLocaleString();
const when=(n:number)=>new Date(n).toLocaleString(undefined,{weekday:"short",hour:"numeric",minute:"2-digit"});
export function HappyJumpGuide({guide,prefs,now,compact=false,open,change,next,monitoring}:{guide:JumpGuide;prefs:JumpPreferences;now:number;compact?:boolean;open?:()=>void;change:(p:JumpPreferences)=>void;next:()=>void;monitoring:boolean}){
 const forecast=guide.forecast;
 const remaining=guide.resetAt===undefined?undefined:Math.max(0,Math.ceil((guide.resetAt-now)/1000));
 const ready=guide.ready;
 const nextLabel=guide.stage==="buy"?"Open item market":guide.stage==="train"?"Open gym":guide.stage==="stack"?"Open items · Xanax":guide.stage==="ecstasy"?"Open items · Ecstasy":guide.stage==="prepare"?"Open items":guide.stage==="complete"||guide.stage==="review"?"Open gym":undefined;
 return <section className={"tc-jump-guide"+(compact?" tc-jump-compact":"")+(ready?" tc-jump-guide-ready":"")+(guide.stage==="blocked"?" tc-jump-guide-blocked":"")} aria-label="Guided Happy Jump">
   <div className="tc-jg-heading">{compact?<h2 className="tc-jg-kicker">Happy Jump</h2>:<span className="tc-jg-kicker">Current step</span>}<span className="tc-jg-status">{ready?"Ready":guide.stage==="paused"?"Paused":guide.stage==="syncing"?"Checking":guide.stage==="blocked"?"On hold":guide.stage==="train"?"Training":guide.stage==="complete"||guide.stage==="review"?"Review":"Preparing"}</span></div>
   <h3>{guide.title}</h3><p className="tc-jg-detail">{guide.detail}</p>
   {guide.energy!==undefined&&guide.happy!==undefined&&<div className="tc-jg-metrics">
     <div><small>Stacked energy</small><strong>{guide.energy.toLocaleString()} <small>/ {guide.energyTarget.toLocaleString()}</small></strong><div className="tc-jg-meter"><i style={{width:Math.min(100,guide.energy/guide.energyTarget*100)+"%"}}/></div></div>
     <div><small>Happiness</small><strong>{guide.happy.toLocaleString()} <small>/ {guide.happyTarget.toLocaleString()}</small></strong><div className="tc-jg-meter tc-jg-happy"><i style={{width:Math.min(100,guide.happy/guide.happyTarget*100)+"%"}}/></div></div>
   </div>}
   {ready&&remaining!==undefined&&<div className="tc-jg-timer"><strong>{formatDuration(remaining)}</strong><span>until quarter-hour happy reset</span></div>}
   {!ready&&!forecast&&guide.stage==="blocked"&&<small className="tc-muted">Next viable window not verified{guide.nextCheckAt?" · reassess on next supply sync":""}.</small>}
   {!ready&&forecast&&<div className="tc-jg-forecast"><small>Estimated viable jump start</small><strong>{when(Math.max(forecast.earliest,now))}{forecast.latest-forecast.earliest>=MINUTE?" – "+when(Math.max(forecast.latest,now)):""}</strong>{!compact&&<small>Conditional on successful manual preparation and fresh checks.</small>}</div>}
   {!compact&&<div className="tc-jump-timing"><small>Drug: {guide.drugSeconds===undefined?"unknown":formatDuration(guide.drugSeconds)} · Booster: {guide.boosterSeconds===undefined?"unknown":formatDuration(guide.boosterSeconds)}</small></div>}
   {!compact&&guide.blocker&&<div className="tc-jg-supplies"><div className="tc-jg-supply-title"><strong>Blocking evidence — not a purchase plan</strong></div>
     {guide.blocker.budget!==undefined&&<small>Available budget {money(guide.blocker.budget)}{guide.wallet!==undefined?" · wallet "+money(guide.wallet):""}</small>}
     {guide.blocker.quotedTotal!==undefined&&<small>Quoted total {money(guide.blocker.quotedTotal)}{guide.blocker.shortfall!==undefined?" · shortfall "+money(guide.blocker.shortfall):""}</small>}
     {guide.blocker.requiredHappy!==undefined&&<small>Additional happy required {guide.blocker.requiredHappy.toLocaleString()} · verified gain {guide.blocker.verifiedGain?.toLocaleString()??"Unavailable"}</small>}
     {guide.blocker.missing.map(s=><div className="tc-jg-supply" key={s.name}><div><strong>{s.name}</strong><small>{s.owned.toLocaleString()} owned / {s.needed.toLocaleString()} needed · {s.price===undefined?"No sufficiently deep current quote":money(s.price)+" each"}{s.quoteAt!==undefined?" · observed "+when(s.quoteAt):""}</small></div><span className="tc-jg-missing">{s.buy} missing{s.price!==undefined?" · "+money(s.buy*s.price):""}</span></div>)}
     {guide.blocker.unknownQuotes&&guide.blocker.unknownQuotes.length>0&&<details className="tc-advanced"><summary>Unverified candidate prices ({guide.blocker.unknownQuotes.length})</summary><small>{guide.blocker.unknownQuotes.join(", ")}. Not included as available purchases.</small></details>}
     {guide.blocker.categories?.length&&<small>Unavailable / stale categories: {guide.blocker.categories.join(", ")}</small>}
     <small>Verify current Torn availability before changing your plan. The guide does not advance from blocked evidence.</small>
   </div>}
   {guide.alternative&&!compact&&<div className="tc-jg-alternative"><strong>Lower target available: {guide.alternative.target.toLocaleString()} happy</strong><small>{money(guide.alternative.cost)} estimated purchases · {guide.alternative.minutes}m booster · {guide.alternative.ecstasy?"with Ecstasy":"without Ecstasy"}. Requires fresh checks before execution.</small>{!compact&&<button className="tc-secondary" onClick={()=>change({...prefs,target:guide.alternative!.target,ecstasy:guide.alternative!.ecstasy})}>Use lower target</button>}</div>}
   {compact&&guide.alternative&&<small className="tc-muted">Lower target available: {guide.alternative.target.toLocaleString()} happy · {money(guide.alternative.cost)} estimated.</small>}
   <div className="tc-jg-buttons">
      {!compact&&guide.url&&(nextLabel||guide.stage==="blocked")&&<a className="tc-jg-action" href={guide.url} target="_blank" rel="noreferrer">{nextLabel??"Review blocker in Torn"} ↗</a>}
      {compact&&<button className="tc-primary" onClick={open}>View guided jump →</button>}
      {!compact&&(guide.stage==="complete"||guide.stage==="review")&&<button className="tc-secondary" onClick={next}>Start next cycle</button>}
   </div>
   {!compact&&<>
     {guide.steps.length>0&&<ol className="tc-jg-timeline" aria-label="Jump sequence">{guide.steps.map((step,i)=>{const current=!step.done&&guide.steps.findIndex(s=>!s.done)===i;return <li key={step.label} className={step.done?"tc-jg-done":current?"tc-jg-current":""} aria-current={current?"step":undefined}><span className="tc-jg-step-number" aria-hidden="true">{step.done?"✓":i+1}</span><span>{step.label}<small>{step.done?"Observed":current?"Next check":"Pending"}</small></span></li>})}</ol>}
     <div className="tc-jg-content">
     {guide.steps.length>0&&<details className="tc-advanced"><summary>Verified step progress</summary><ol className="tc-jg-steps">{guide.steps.map((step,i)=><li className={step.done?"tc-jg-done":""} key={step.label}><span className="tc-jg-step-number" aria-hidden="true">{step.done?"✓":i+1}</span><div><strong>{step.label}</strong><small>{step.detail}</small></div></li>)}</ol></details>}
     {guide.supplies.length>0&&<details className="tc-advanced"><summary>Verified preparation supplies</summary><div className="tc-jg-supplies"><div className="tc-jg-supply-title"><strong>Preparation supplies</strong><strong>{guide.cost===undefined?"Price unverified":guide.cost===0?"No purchase needed":money(guide.cost)+" est."}</strong></div>
      {guide.supplies.map(s=><div className="tc-jg-supply" key={s.name}><div><strong>{s.name}</strong><small>{s.owned.toLocaleString()} observed · {s.needed} needed{s.buy&&s.quoteAt?" · "+s.quoteQuantity+" quoted at "+new Date(s.quoteAt).toLocaleTimeString():""}</small></div><span className={s.buy?"tc-jg-missing":"tc-jg-owned"}>{s.buy?("Buy "+s.buy+(s.price!==undefined?" · "+money(s.price*s.buy):" · quote pending")):"In stock"}</span></div>)}
      {guide.inventoryAt!==undefined&&<small className="tc-muted">Inventory observed {new Date(guide.inventoryAt).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}; Torn may cache it for 15 minutes.</small>}
      {guide.wallet!==undefined&&<small className="tc-muted">Observed wallet {money(guide.wallet)}</small>}
     </div></details>}
     </div>
     {guide.warnings.map(w=><p key={w} className="tc-jg-warning">{w}</p>)}
     <details className="tc-advanced tc-jg-prefs"><summary>Jump preferences & monitoring</summary>
      <div className="tc-jg-preferences">
       <label className="tc-step"><input type="checkbox" checked={prefs.enabled} onChange={e=>change({...prefs,enabled:e.target.checked})}/>Guide and jump alerts</label>
       <label className="tc-label">Energy target<select className="tc-input" value={prefs.energyTarget} onChange={e=>change({...prefs,energyTarget:Number(e.target.value)})}>{[...new Set([250,500,750,1000,prefs.energyTarget])].sort((a,b)=>a-b).map(n=><option key={n} value={n}>{n} energy</option>)}</select></label>
       <label className="tc-label">Happiness target<input className="tc-input" type="number" min="1000" max="99999" step="1000" key={prefs.target} defaultValue={prefs.target} onBlur={e=>change({...prefs,target:Math.max(1000,Math.min(99999,Number(e.target.value)||10000))})}/></label>
       <label className="tc-step"><input type="checkbox" checked={prefs.ecstasy} onChange={e=>change({...prefs,ecstasy:e.target.checked})}/>Include Ecstasy when needed</label>
       <label className="tc-label">Optional spending cap (0 = observed wallet)<input className="tc-input" type="number" min="0" key={prefs.cashLimit??0} defaultValue={prefs.cashLimit??0} onBlur={e=>change({...prefs,cashLimit:Math.max(0,Number(e.target.value)||0)||undefined})}/></label>
       <p className="tc-muted">{monitoring?"Automatic jump checks and reminders enabled.":"Off-page jump monitoring unavailable or disabled in Settings."} The guide uses verified passive company bonuses and conservative booster limits; manual overrides remain in the advanced calculator.</p>
      </div>
     </details>
     <small className="tc-muted">Read-only API guidance. You choose and perform all purchases, item use and training in Torn. No gameplay action is automated.</small>
   </>}
 </section>;
}
const MINUTE=60_000;
