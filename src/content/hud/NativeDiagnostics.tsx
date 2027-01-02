import React from "react";
import {INLINE_LABELS,type CompanionSettings} from "../../api/account-settings";
import type {Sections} from "../../api/account-sync";
import {contextFreshness,type NativeDiagnostic} from "../../api/native-health";
import type {MountReason} from "../native-layout";
import type {BadgeStatus} from "../native-badges";
const mountText:Record<MountReason,string>={
 disabled:"Global in-page switch is off", "module-disabled":"This page module is off", "unsupported-route":"No supported native route detected",inactive:"Paused — return focus to Torn",
 "waiting-shell":"Waiting for the supported main content shell","ambiguous-shell":"Multiple visible main shells — no safe insertion","waiting-anchor":"Waiting for a verified page title or app root","ambiguous-anchor":"Multiple matching anchors — no safe insertion","unsafe-placement":"Matching anchor has an unsupported parent layout","duplicate-host":"Another inline host is present — reload the Torn tab","mounted":"Mounted",
};
const badgeText:Record<BadgeStatus,string>={
 "waiting-panel":"Waiting for the page panel",disabled:"Native row badges switched off",disconnected:"Connect an API key first",inactive:"Paused — page is not active","panel-only":"This module intentionally uses a page panel only","no-evidence":"No eligible recent API evidence for a row","no-match":"No unique visible matching native row label","unsafe-row":"A label matched but its row cannot safely fit a badge",ambiguous:"Multiple matching native rows — skipped",attached:"At least one exact-match row badge attached",
};
export function NativeDiagnostics({workspace,status,settings,connected,loading,core,extra,now}:{workspace:boolean;status?:NativeDiagnostic;settings:CompanionSettings;connected:boolean;loading:boolean;core:Sections;extra:Sections;now:number}){
 const kind=status?.kind,coverage=kind&&connected?contextFreshness(kind,core,extra,now):[];
 return <details className="tc-advanced"><summary>Native page diagnostics</summary>
  {workspace?<p className="tc-muted">Open Companion Settings inside the Torn tab to inspect that tab’s native adapter. This workspace does not read another tab’s DOM.</p>:<>
   <p className="tc-muted">Local current-tab status only. No URL parameters, game labels, account values, identifiers, keys, raw API errors or DOM content are stored or exported.</p>
   <div className="tc-native-diagnostics" role="region" aria-label="Native page diagnostic status">
    <div><span>Detected page</span><strong>{kind?INLINE_LABELS[kind]:status?"Unsupported route":"Checking route…"}</strong></div>
    <div><span>Module</span><strong>{settings.inlinePages===false?"Global switch off":kind?settings.inlineModules?.[kind]===false?"Disabled":"Enabled":"Not applicable"}</strong></div>
    <div><span>Panel mount</span><strong>{status?mountText[status.reason]:"Waiting for adapter"}</strong></div>
    <div><span>Adapter</span><strong>{status?.adapter==="native-root"?"Verified app boundary":status?.adapter==="legacy-heading"?"Legacy title boundary":"Not mounted"}</strong></div>
    <div><span>Row badges</span><strong>{settings.nativeBadges===false?"Switched off":status?badgeText[status.badges]:"Waiting for adapter"}</strong></div>
    <div><span>API connection</span><strong>{!connected?"Disconnected":loading?"Syncing":settings.autoSync?"Connected · automatic sync":"Connected · automatic sync paused"}</strong></div>
    {coverage.length>0&&<><h4>API observation freshness</h4>{coverage.map(r=><div key={r.label}><span>{r.label}</span><strong>{r.state==="fresh"?"Recent":r.state==="partial"?"Partial":r.state==="stale"?"Stale":"Unavailable"}{r.total>1?" · "+r.fresh+"/"+r.total+" recent":""}{r.oldestMinutes!==undefined?" · oldest "+r.oldestMinutes+"m":""}{r.failures.length?" · "+r.failures.join(", "):""}</strong></div>)}</>}
   </div><small className="tc-muted">Freshness reflects API response envelopes and view-specific age limits, not complete schema or live-account eligibility. If a page stays unsupported after loading, share only these status labels.</small>
  </>}
 </details>;
}
