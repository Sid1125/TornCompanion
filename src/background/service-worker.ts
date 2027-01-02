import {ageSections,enabledExtras,retrySummary,type SavedSnapshot} from "../api/sync-snapshot";
import {snapshotStore} from "../shared/snapshot-store";
import { AccountSync, body, rec, num, mergeObserved, type Sections } from "../api/account-sync";
import { RequestGovernor, DEAD_KEY_CODES, failureFrom, redact, type CacheEntry, type GovernorState, type ReadResult } from "../api/request-governor";
import { DEFAULT_SETTINGS, normalizeSettings, afterQuietHours, alertEnabled, type CompanionSettings } from "../api/account-settings";
import {chainStatus} from "../api/chain-status";
import { deriveSignals, reconcileReminders, observedPlannerCategories, type ReminderRecord } from "../api/reminders";
import { openDB } from "idb";
import { captureHistory, historyList, historyPut, historyClear, type HistoryKind } from "../shared/history-store";
import { deriveJumpGuide, observedJumpRun, withJumpRun, jumpPreferences, type JumpRun } from "../api/jump-guide";
import { museumSets, fresh as freshObservation } from "../api/life-planner";
import { type GoalProfile } from "../api/goal-profile";
import {legacyManualPlans} from "../api/manual-plans";
import { readProfile,updateProfile,manualMigrationUsed } from "../shared/profile-store";
import { watchObservations,watchSignals } from "../api/price-watch";

const KEY="tornApiKey", PREFIX="tc:cache:", SETTINGS="tc:settings", REMINDERS="tc:reminders", BUDGET="tc:budget", SCHEDULE="tc:optional-schedule", HEALTH="tc:last-sync-health", JUMP_RUN="tc:jump-run", JUMP_WATCH="tc-jump-watch";
const db=()=>openDB("tc-private-credential",1,{upgrade(d){d.createObjectStore("key");}});
let settings:CompanionSettings=DEFAULT_SETTINGS;
let governor:RequestGovernor|undefined, account:AccountSync|undefined, activeKey:string|undefined;
let core:Sections={}, extras:Sections={};
let corePending:Promise<Sections>|undefined, extraPending:Promise<Sections>|undefined, jumpPending:Promise<void>|undefined;
const LEASE="tc:connection-lease", SNAPSHOT="tc:shared-snapshot", ACTIVE="tc-active-sync";
let persistentScope:string|undefined, lastCore=0,lastOptional=0,lastActive=0,activePending:Promise<void>|undefined;
let snapshotQueue:Promise<unknown>=Promise.resolve();
let revision=0;
function snapshotSignal(){return local.set({"tc:snapshot-revision":++revision+Date.now()});}
async function publishSnapshot(epoch=generation){
 const task=snapshotQueue.then(async()=>{
  if(epoch!==generation||ownerId===undefined||!lease)return;
  const run=(await session.get(JUMP_RUN))[JUMP_RUN] as JumpRun|undefined;
  const snap:SavedSnapshot={version:1,owner:ownerId,core,extras:enabledExtras(extras,settings),lastCore,lastOptional,jumpRun:run};
  if(epoch!==generation)return;
  if(persistentScope)await snapshotStore.write(persistentScope,snap);else await session.set({[SNAPSHOT]:snap});
  if(epoch===generation)await snapshotSignal();
 });
 snapshotQueue=task.catch(()=>undefined);return task;
}
async function restoreSnapshot(){
 const s=persistentScope?await snapshotStore.read(persistentScope):((await session.get(SNAPSHOT))[SNAPSHOT] as SavedSnapshot|undefined);
 if(!s||s.version!==1||!Number.isSafeInteger(s.owner)||s.owner<=0)return;
 ownerId=s.owner;core=ageSections(s.core??{},Date.now());extras=ageSections(enabledExtras(s.extras??{},settings),Date.now());
 lastCore=s.lastCore??0;lastOptional=s.lastOptional??0;
 if(s.jumpRun&&!(await session.get(JUMP_RUN))[JUMP_RUN])await session.set({[JUMP_RUN]:s.jumpRun});
}
function optionalDue(now:number){
 const retry=retrySummary(core,extras,now,0);
 return !lastOptional||now-lastOptional>=5*60_000||retry.queued>0&&now-lastOptional>=60_000&&(retry.nextEligibleAt??0)<=now;
}
async function activeSync(){
 if(activePending)return activePending;
 if(connectionChanging||!settings.autoSync||Date.now()-lastActive>45_000)return;
 const epoch=generation;
 const task=(async()=>{
  const a=await connection();if(!a||epoch!==generation)return;
  const now=Date.now(),b=(await session.get(BUDGET))[BUDGET] as GovernorState|undefined;
  if((b?.blockedUntil??0)>now)return;
  if(!lastCore||now-lastCore>=30_000)await refreshCore(a);
  if(epoch===generation&&optionalDue(Date.now()))await refreshExtras(a);
 })();
 activePending=task;try{await task;}finally{if(activePending===task)activePending=undefined;}
}
async function activeHeartbeat(){
 if(!settings.autoSync||connectionChanging)return;
 lastActive=Date.now();
 const existing=(await chrome.alarms.getAll()).some(a=>a.name===ACTIVE);
 if(!existing)await chrome.alarms.create(ACTIVE,{periodInMinutes:0.5,delayInMinutes:0.5});
 // A cache-only response must not wait on the refresh. A single worker-owned
 // task (and the alarm on suspension) handles all visible consumers.
 void activeSync().catch(()=>undefined);
}
let lease:string|undefined;
let legacyManualAvailable=false;
let generation=0;
let connectionChanging=false;
let ownerId:number|undefined;
let profile:GoalProfile|undefined;
let legacyJumpKey:string|undefined;
let profilePending:Promise<GoalProfile|undefined>|undefined;
const local=chrome.storage.local, session=chrome.storage.session;
const getSettings=async()=>settings=normalizeSettings((await local.get(SETTINGS))[SETTINGS]);
async function storedKey():Promise<string|undefined> {
  const key=(await session.get(KEY))[KEY];
  if(typeof key==="string") return key;
  try { const d=await db(); const saved=await d.get("key",KEY); d.close(); return typeof saved==="string"?saved:undefined; } catch {return undefined;}
}
async function cancelAlerts(all=false) {
  for(const a of await chrome.alarms.getAll()) if(a.name.startsWith("tc-auto:") || (all&&a.name.startsWith("tc-reminder:"))) await chrome.alarms.clear(a.name);
  await session.remove(REMINDERS);
  for(const id of Object.keys(await new Promise<object>(resolve=>chrome.notifications.getAll(resolve)))) if(id.startsWith("tc-")) await chrome.notifications.clear(id);
}
async function clearConnection(removeKey:boolean) {
  generation++; const oldScope=persistentScope;persistentScope=undefined;lastCore=lastOptional=lastActive=0;activePending=undefined;lease=undefined; legacyJumpKey=undefined;ownerId=undefined;profile=undefined;profilePending=undefined; governor?.stop(); governor=undefined;account=undefined;activeKey=undefined;core={};extras={};corePending=undefined;extraPending=undefined;jumpPending=undefined;
  if(removeKey) {
    await session.remove(KEY);
    const d=await db(); await d.delete("key",KEY);await d.delete("key","snapshot-scope"); d.close();
    await local.set({"tc:jump-pref-migrated":true}).catch(()=>undefined);
  }
  const keys=Object.keys(await session.get(null)).filter(k=>k.startsWith(PREFIX)||k.startsWith("tc:denied:"));
  if(keys.length) await session.remove(keys);
  await snapshotQueue;
  await session.remove([SCHEDULE,HEALTH,JUMP_RUN,LEASE,SNAPSHOT]);
  await snapshotStore.purge(oldScope).catch(()=>undefined);
  await chrome.alarms.clear(ACTIVE);
  await chrome.alarms.clear(JUMP_WATCH);
  const legacy=Object.keys(await local.get(null)).filter(k=>k.startsWith("tc:api-cache:"));
  if(legacy.length) await local.remove(legacy);
  await cancelAlerts(true);
  await local.set({"tc:connection-state":{connected:false,revision:Date.now()}});
}
async function connection():Promise<AccountSync|undefined> {
  const started=generation,key=await storedKey();
  if(!key||started!==generation) return undefined;
  if(account&&activeKey===key) return account;
  governor?.stop();activeKey=key;
  const epoch=generation;
  governor=new RequestGovernor(key,{
    read:async id=>{const cached=(await session.get(PREFIX+id))[PREFIX+id] as CacheEntry|undefined;return cached??(persistentScope?await snapshotStore.readEntry(persistentScope,id):undefined);},
    readDenial:async id=>persistentScope?await snapshotStore.readDenial(persistentScope,id):(await session.get("tc:denied:"+id))["tc:denied:"+id],
    writeDenial:async(id,value)=>{if(epoch!==generation)return;if(persistentScope)await snapshotStore.writeDenial(persistentScope,id,value);else await session.set({["tc:denied:"+id]:value});},
    write:async(id,entry)=>{if(epoch===generation&&(!id.startsWith("user:crime-stat:")&&id!=="user:races"&&id!=="user:racingrecords"&&!id.startsWith("progress:")&&!id.startsWith("faction:own-chain")||settings.progressSync)&&(!id.startsWith("activity:day:")||settings.activityLogs)&&(!id.startsWith("crime:day:")||settings.activityLogs&&settings.crimeEvidence)) {if(persistentScope)await snapshotStore.writeEntry(persistentScope,id,entry);else await session.set({[PREFIX+id]:entry});}},
    readBudget:async()=>((await session.get(BUDGET))[BUDGET] as GovernorState|undefined)??await snapshotStore.readBudget(),
    writeBudget:async state=>{await snapshotStore.writeBudget(state);await session.set({[BUDGET]:state});}
  },()=>settings.budget);
  account=new AccountSync(governor,key);return account;
}
async function verifiedOwner(a:AccountSync):Promise<number|undefined>{
  if(a!==account)return undefined;
  if(ownerId!==undefined)return ownerId;
  const epoch=generation, info=await a.permissions();
  if(epoch!==generation)return;
  const id=num(rec(rec(rec(body(info))?.info)?.user)?.id);
  if(id!==undefined&&Number.isSafeInteger(id)&&id>0)ownerId=id;
  return ownerId;
}
async function accountProfile(a:AccountSync):Promise<GoalProfile|undefined>{
 if(a!==account)return;
 if(profile)return profile;
 if(profilePending)return profilePending;
 const epoch=generation;
 const task=(async()=>{const id=await verifiedOwner(a);if(id===undefined||epoch!==generation)return;let next=await readProfile(id);
 if(!next.jump&&legacyJumpKey&&activeKey===legacyJumpKey&&epoch===generation){const prior=(await local.get("happyPreferences")).happyPreferences;
  if(prior&&typeof prior==="object"){const saved=await updateProfile(id,{...next,jump:jumpPreferences(prior)},next.revision);next=saved.profile;if(saved.ok)await local.set({"tc:jump-pref-migrated":true});}
  legacyJumpKey=undefined;
 }
 if(epoch===generation&&a===account){profile=next;return next;}})();
 profilePending=task;try{return await task;}finally{if(profilePending===task)profilePending=undefined;}
}
const ready=async()=>{
  await getSettings();
  const durableBudget=await snapshotStore.readBudget().catch(()=>undefined);if(durableBudget&&!(await session.get(BUDGET))[BUDGET])await session.set({[BUDGET]:durableBudget});
  await session.setAccessLevel({accessLevel:"TRUSTED_CONTEXTS"});
  // Only an already connected key at upgrade/startup is eligible to adopt
  // a legacy shared preference. Never silently copy it after switching keys.
  const existingKey=await storedKey();if(existingKey){const saved=(await session.get(LEASE))[LEASE];lease=typeof saved==="string"?saved:crypto.randomUUID();await session.set({[LEASE]:lease});
    const d=await db();try{if(await d.get("key",KEY)===existingKey){let scope=await d.get("key","snapshot-scope");if(typeof scope!=="string"){scope=crypto.randomUUID();await d.put("key",scope,"snapshot-scope");}persistentScope=scope;}}finally{d.close();}
    await restoreSnapshot().catch(()=>undefined);
  }
  const legacy=(await local.get(["happyPreferences","tc:jump-pref-migrated","tc:manual-plans-migrated","jumpPresets","activeJump","meritCandidates","moneyOpportunities"]));
  if(!legacy["tc:manual-plans-migrated"]&&!await manualMigrationUsed().catch(()=>true)){const oldSync=await chrome.storage.sync?.get("jumpPresets").catch(()=>({} as Record<string,unknown>));legacyManualAvailable=["jumpPresets","activeJump","meritCandidates","moneyOpportunities"].some(k=>legacy[k]!==undefined)||Array.isArray(oldSync?.jumpPresets);}
  if(legacy.happyPreferences&&!legacy["tc:jump-pref-migrated"]){legacyJumpKey=await storedKey();}
};
const initialized=ready();
async function schedule(records:Record<string,ReminderRecord>) {
  await session.set({[REMINDERS]:records});
  const alarms=await chrome.alarms.getAll();
  for(const alarm of alarms) if(alarm.name.startsWith("tc-auto:")&&(!records[alarm.name.slice(8)]||records[alarm.name.slice(8)]?.delivered)) await chrome.alarms.clear(alarm.name);
  for(const r of Object.values(records)) {
    if(r.delivered) continue;
    const when=afterQuietHours(Math.max(Date.now()+1000,r.snoozeUntil??r.dueAt),settings);
    const name="tc-auto:"+r.id;
    const prior=alarms.find(a=>a.name===name);
    if(!prior||Math.abs(prior.scheduledTime-when)>15_000) await chrome.alarms.create(name,{when});
  }
}
let reminderQueue:Promise<unknown>=Promise.resolve();
function syncReminders() {
  const epoch=generation;
  const task=reminderQueue.then(async()=>{
    if(epoch!==generation) return;
    const pref=profile?jumpPreferences(profile.jump):{...jumpPreferences(undefined),enabled:false};
    const rawGuide=deriveJumpGuide(core,extras,pref,Date.now(),profile?.cashFloor);
    const previousRun=(await session.get(JUMP_RUN))[JUMP_RUN] as JumpRun|undefined;
    const run=observedJumpRun(previousRun,rawGuide,settings.activityLogs?extras:{},Date.now());
    if(epoch!==generation)return;
    if(run)await session.set({[JUMP_RUN]:run});else if(previousRun)await session.remove(JUMP_RUN);
    if(run?.status==="complete"&&ownerId!==undefined&&run.gymEnergy!==undefined){
      await historyPut(ownerId,"jump",{id:"observed-jump:"+run.readyAt,createdAt:run.readyAt,presetName:"Verified jump training",energyBefore:run.energy,happyBefore:run.happy,targetHappy:run.target,projectedHappy:run.happy,evidence:"gym-log",verifiedGymEnergy:run.gymEnergy,notes:"Gym energy logged in observed ready window; spending and stat gains not attributed."}).catch(()=>undefined);
    }
    const guided=withJumpRun(rawGuide,run);
    if(!settings.notifications) {await cancelAlerts(true);return;}
    const previous=(await session.get(REMINDERS))[REMINDERS] as Record<string,ReminderRecord>|undefined;
    const observed=new Set<string>();
    const fresh=(s:ReadResult|undefined)=>s?.ok&&!s.stale;
    if(fresh(core.bars)) ["energy","nerve"].forEach(x=>observed.add(x));
    if(fresh(core.cooldowns)) ["drug","medical","booster"].forEach(x=>observed.add(x));
    if(fresh(core.money)) observed.add("bank");
    if(fresh(core.travel)) observed.add("travel");
    observed.add("jump");observed.add("chain");
    if(fresh(extras.stocks)&&fresh(extras.stockCatalogue)) observed.add("sym");
    if(fresh(extras.refills)) observed.add("daily");
    const dynamic=observedPlannerCategories(core,extras);
    for(const id of Object.keys(previous??{}))if(dynamic.has(id.split(":")[0])&&id.includes(":"))observed.add(id);
    if(freshObservation(extras.museumCatalogue,Date.now(),48*3600_000))for(const set of museumSets(extras))if(set.completeSets!==undefined)observed.add("museum:"+set.name);
    const watch=profile?watchObservations(core,extras,guided,profile,Date.now()):[];
    for(const id of Object.keys(previous??{}))if(id.startsWith("watch:"))observed.add(id);
    const next=reconcileReminders(previous??{},[...deriveSignals(core,extras,settings,pref,guided,profile),...watchSignals(watch,Date.now())],observed,settings,Date.now());
    // Preserve a delivered chain identity across transient gaps/extended timers;
    // pending chain alerts always require current evidence.
    const chain=chainStatus(core,Date.now());
    if(settings.alerts.chain===true&&!next.chain&&previous?.chain?.delivered&&(chain.state==="unknown"||chain.state==="active"&&previous.chain.event==="chain:"+chain.id+":"+chain.start))next.chain={...previous.chain,ready:false};
    if(!next.chain?.ready)await chrome.notifications.clear("tc-auto:chain");
    // Retain delivered dedupe during unknown data, not a pending alert.
    if(settings.alerts.watch!==false&&!profile)for(const old of Object.values(previous??{})){
      if(old.id.startsWith("watch:")&&old.delivered)next[old.id]={...old,ready:false};
    }
    if(settings.alerts.watch!==false)for(const w of watch)if(w.state==="unknown"||w.state==="unfunded"){
      const old=previous?.["watch:"+w.id];
      if(old?.delivered&&old.event==="watch:"+w.id+":"+w.threshold)next[old.id]={...old,ready:false};
    }
    for(const id of Object.keys(previous??{}))if(id.startsWith("watch:")&&!next[id]?.ready)await chrome.notifications.clear("tc-auto:"+id);
    // Preserve only already-delivered dedupe state across temporary data gaps.
    // Pending readiness is cancelled immediately when no longer established.
    if(!next.jump&&previous?.jump?.delivered&&settings.alerts.jump!==false&&jumpPreferences(pref).enabled&&!["complete","review","paused"].includes(guided.stage)){
      next.jump={...previous.jump,label:"Happy Jump check pending",ready:false};
    }
    if(epoch===generation){
      if(!next.jump?.ready||previous?.jump?.event!==next.jump.event)await chrome.notifications.clear("tc-auto:jump");
      await schedule(next);
    }
  });
  reminderQueue=task.catch(()=>undefined);return task;
}
async function checkResult(r:ReadResult, epoch:number) {
  if(epoch!==generation)return {ok:false,error:"Connection changed."};
  if(!r.ok&&DEAD_KEY_CODES.includes(r.errorCode??-1)) { await clearConnection(true); return {...r,connected:false}; }
  return r;
}
const healthSummary=(s:Sections)=>Object.fromEntries(Object.entries(s).map(([k,v])=>[k,v.ok?{ok:true,updatedAt:v.updatedAt,stale:v.stale,failure:failureFrom(v)}:{ok:false,errorCode:v.errorCode,failure:failureFrom(v)}]));
// Non-critical storage, history and notification operations must never turn
// otherwise verified API observations into a failed account refresh.
let auxiliaryWarning:string|undefined;
async function auxiliary(label:string,work:()=>Promise<unknown>){
 try{await work();}catch{auxiliaryWarning=label;}
}

// Health metadata (no payload) survives routine MV3 worker suspension, so a
// foreground tab can continue deferred extras instead of waiting five minutes.
let healthQueue:Promise<unknown>=Promise.resolve();
function saveHealth(part:"core"|"extras",data:Sections,epoch:number){
 const task=healthQueue.then(async()=>{if(epoch!==generation)return;const old=(await session.get(HEALTH))[HEALTH]??{};if(epoch===generation)await session.set({[HEALTH]:{...old,[part]:healthSummary(data)}});});
 healthQueue=task.catch(()=>undefined);return task;
}
async function refreshCore(a:AccountSync):Promise<Sections> {
  if(a!==account)return {};
  if(corePending) return corePending;
  const epoch=generation;
  const p=(async()=>{
    const data=await a.core();
    if(epoch!==generation) return {};
    const invalid=Object.values(data).find(r=>!r.ok&&DEAD_KEY_CODES.includes(r.errorCode??-1));
    if(invalid) {await clearConnection(true);return data;}
    core=mergeObserved(core,data);lastCore=Date.now();
    await auxiliary("Goal preferences unavailable",()=>accountProfile(a));
    if(epoch!==generation)return {};
    await auxiliary("Sync health storage unavailable",()=>saveHealth("core",core,epoch));
    await auxiliary("Notification update unavailable",syncReminders);
    await auxiliary("Snapshot storage unavailable",()=>publishSnapshot(epoch));
    return epoch===generation?core:{};
  })();
  corePending=p;try{return await p;}finally{if(corePending===p)corePending=undefined;}
}
async function refreshExtras(a:AccountSync):Promise<Sections> {
  if(a!==account)return {};
  if(extraPending) return extraPending;
  const epoch=generation;
  const p=(async()=>{
    if(!core.basic)await refreshCore(a);
    if(epoch!==generation)return {};
    await auxiliary("Goal preferences unavailable",()=>accountProfile(a));
    if(epoch!==generation)return {};
    await auxiliary("Optional schedule storage unavailable",async()=>a.restoreSchedule((await session.get(SCHEDULE))[SCHEDULE]));
    const data=await a.extras(true,body(core.travel),{activityLogs:settings.activityLogs,crimeEvidence:settings.crimeEvidence,crimeEnabled:()=>settings.activityLogs&&settings.crimeEvidence===true,progressSync:settings.progressSync,activityEnabled:()=>settings.activityLogs,progressEnabled:()=>settings.progressSync,watchIds:profile?.watch.map(w=>w.id),keepIds:profile?.keepIds});
    if(!settings.activityLogs){delete data.activityToday;delete data.activityYesterday;}
    if(!settings.activityLogs||!settings.crimeEvidence){delete data.crimeToday;delete data.crimeYesterday;}
    if(!settings.progressSync)for(const k of Object.keys(data))if(k==="crimeCatalogue"||k.startsWith("crimeStat:")||k.startsWith("subcrime:"))delete data[k];
    if(!settings.progressSync){delete data.progressCurrent;delete data.progress7;delete data.progress30;delete data.racing;delete data.racingrecords;delete data.ownChain;delete data.progressDetailCurrent;delete data.progressDetail7;delete data.progressDetail30;}
    if(epoch!==generation)return {};
    const invalid=Object.values(data).find(r=>!r.ok&&DEAD_KEY_CODES.includes(r.errorCode??-1));
    if(invalid){await clearConnection(true);return data;}
    extras=mergeObserved(extras,data);lastOptional=Date.now();
    if(!settings.activityLogs){delete extras.activityToday;delete extras.activityYesterday;}
    if(!settings.activityLogs||!settings.crimeEvidence){delete extras.crimeToday;delete extras.crimeYesterday;}
    if(!settings.progressSync){delete extras.progressCurrent;delete extras.progress7;delete extras.progress30;delete extras.racing;delete extras.racingrecords;delete extras.ownChain;delete extras.progressDetailCurrent;delete extras.progressDetail7;delete extras.progressDetail30;for(const k of Object.keys(extras))if(k==="crimeCatalogue"||k.startsWith("crimeStat:")||k.startsWith("subcrime:"))delete extras[k];governor?.evict("user:crime-stat:");governor?.evict("user:races");governor?.evict("user:racingrecords");governor?.evict("progress:");governor?.evict("faction:own-chain");const stale=Object.keys(await session.get(null)).filter(k=>k.startsWith(PREFIX+"user:crime-stat:")||k===PREFIX+"user:races"||k===PREFIX+"user:racingrecords"||k.startsWith(PREFIX+"progress:")||k.startsWith(PREFIX+"faction:own-chain"));if(stale.length)await session.remove(stale);}
    await auxiliary("Optional schedule storage unavailable",()=>session.set({[SCHEDULE]:a.scheduleState()}));
    await auxiliary("Sync health storage unavailable",()=>saveHealth("extras",extras,epoch));
    await auxiliary("Cache cleanup unavailable",async()=>{
      const cache=await session.get(null),old=Object.entries(cache).filter(([k,v])=>(k.startsWith(PREFIX+"progress:historic:")||k.startsWith(PREFIX+"activity:day:")||k.startsWith(PREFIX+"crime:day:"))&&Date.now()-Number((v as CacheEntry)?.updatedAt??0)>3*86400_000).map(([k])=>k);
      if(old.length)await session.remove(old);
      if(persistentScope&&epoch===generation)await snapshotStore.prune(persistentScope,Date.now());
    });
    await auxiliary("Private history update unavailable",async()=>{const id=await verifiedOwner(a);if(id!==undefined&&epoch===generation)await captureHistory(id,core,extras);});
    if(epoch!==generation)return {};
    await auxiliary("Notification update unavailable",syncReminders);await auxiliary("Snapshot storage unavailable",()=>publishSnapshot(epoch));return epoch===generation?extras:{};
  })();
  extraPending=p;try{return await p;}finally{if(extraPending===p)extraPending=undefined;}
}
async function refreshJump(a:AccountSync) {
  if(a!==account)return;
  if(jumpPending)return jumpPending;
  const epoch=generation;
  const task=(async()=>{
    await auxiliary("Goal preferences unavailable",()=>accountProfile(a));
    await refreshCore(a);
    if(epoch!==generation)return;
    const data=await a.jumpInputs();
    if(epoch!==generation)return;
    if(Object.values(data).some(r=>!r.ok&&DEAD_KEY_CODES.includes(r.errorCode??-1))){await clearConnection(true);return;}
    extras=mergeObserved(extras,data);
    const run=(await session.get(JUMP_RUN))[JUMP_RUN] as JumpRun|undefined;
    if(run&&run.status!=="complete"&&settings.activityLogs){
      const journal=await a.journal(0,8,()=>settings.activityLogs);
      if(epoch!==generation)return;
      if(settings.activityLogs)extras.activityToday=journal;
    }
    await syncReminders();await auxiliary("Snapshot storage unavailable",()=>publishSnapshot(epoch));
  })();
  jumpPending=task;try{await task;}finally{if(jumpPending===task)jumpPending=undefined;}
}
async function watchEnabled(){
  if(!settings.autoSync||!settings.notifications||!settings.jumpMonitoring||settings.alerts.jump===false||!await storedKey())return false;
  // Continue checking on wake if account profile has not loaded yet.
  return profile?jumpPreferences(profile.jump).enabled:true;
}
async function configureBackground() {
  if(settings.autoSync&&settings.backgroundSync&&await storedKey()) await chrome.alarms.create("tc-sync",{periodInMinutes:5,delayInMinutes:5});
  else await chrome.alarms.clear("tc-sync");
  if(await watchEnabled()){
    const exists=(await chrome.alarms.getAll()).some(a=>a.name===JUMP_WATCH);
    if(!exists)await chrome.alarms.create(JUMP_WATCH,{periodInMinutes:5,delayInMinutes:1});
  }else await chrome.alarms.clear(JUMP_WATCH);
}
chrome.runtime.onInstalled.addListener(()=>{void initialized.then(async()=>{await cancelAlerts();const legacy=Object.keys(await local.get(null)).filter(k=>k.startsWith("tc:api-cache:"));if(legacy.length)await local.remove(legacy);await configureBackground();});});
chrome.runtime.onStartup.addListener(()=>{void initialized.then(configureBackground);});

chrome.action.onClicked.addListener(()=>{void chrome.tabs.create({url:chrome.runtime.getURL("index.html")});});
chrome.alarms.onAlarm.addListener(alarm=>{void (async()=>{
  await initialized;
  if(alarm.name===ACTIVE){if(!settings.autoSync||Date.now()-lastActive>45_000){await chrome.alarms.clear(ACTIVE);return;}await activeSync();return;}
  if(alarm.name===JUMP_WATCH){
    if(connectionChanging)return;
    if(!await watchEnabled()){await chrome.alarms.clear(JUMP_WATCH);return;}
    const a=await connection();if(a)await refreshJump(a);return;
  }
  if(alarm.name==="tc-sync") {
    if(connectionChanging||!settings.backgroundSync||!settings.autoSync)return;
    const a=await connection(); if(a){await refreshCore(a);await refreshExtras(a);} return;
  }
  if(!alarm.name.startsWith("tc-auto:")&&!alarm.name.startsWith("tc-reminder:")) return;
  if(!settings.notifications)return;
  const now=Date.now(), after=afterQuietHours(now,settings);
  if(after>now){await chrome.alarms.create(alarm.name,{when:after});return;}
  const id=alarm.name.slice("tc-auto:".length);
  const records=(await session.get(REMINDERS))[REMINDERS] as Record<string,ReminderRecord>|undefined;
  let r=records?.[id];
  if(alarm.name.startsWith("tc-auto:")&&(!r||r.delivered||!alertEnabled(id,settings)||!await storedKey()))return;
  if(id.startsWith("watch:")&&r){
    // No stale or unfunded watch notification; re-evaluate from current
    // cached API observations. Background sync may refresh independently.
    await syncReminders();
    r=((await session.get(REMINDERS))[REMINDERS] as Record<string,ReminderRecord>|undefined)?.[id];
    if(!r||!r.ready||r.delivered||(r.snoozeUntil??0)>Date.now())return;
  }else if(id==="chain"&&r){
    // Respect disabled background polling; a stale timer never triggers a notification.
    if(settings.backgroundSync&&settings.autoSync){const a=await connection();if(a)await refreshCore(a);}
    await syncReminders();
    r=((await session.get(REMINDERS))[REMINDERS] as Record<string,ReminderRecord>|undefined)?.chain;
    if(!r||!r.ready||r.delivered||(r.snoozeUntil??0)>Date.now())return;
  }else if(id==="jump"&&r){
    // No forecast, snooze, or old inventory can independently trigger Ready.
    if(await watchEnabled()){const a=await connection();if(a)await refreshJump(a);}
    else await syncReminders();
    r=((await session.get(REMINDERS))[REMINDERS] as Record<string,ReminderRecord>|undefined)?.jump;
    if(!r||r.delivered||!r.ready||r.dueAt>Date.now()+30_000||(r.snoozeUntil??0)>Date.now())return;
  }else if(r&&settings.backgroundSync&&settings.autoSync) {
    const a=await connection(); if(a) await refreshCore(a);
    const revised=((await session.get(REMINDERS))[REMINDERS] as Record<string,ReminderRecord>|undefined)?.[id];
    if(!revised||revised.delivered||revised.dueAt>Date.now()+30_000) return;
  }
  if(!settings.notifications||!alertEnabled(id,settings))return;
  const current=(await session.get(REMINDERS))[REMINDERS] as Record<string,ReminderRecord>|undefined;
  if(r&&current?.[id]) {current[id].delivered=true;current[id].snoozeUntil=undefined;await session.set({[REMINDERS]:current});}
  chrome.notifications.create(alarm.name,{
    type:"basic",iconUrl:chrome.runtime.getURL("icons/icon128.png"),title:id==="jump"&&r?.label.startsWith("Happy Jump Ready")?"Happy Jump Ready":"Torn Companion",
    message:(r?.label??alarm.name.slice("tc-reminder:".length))+". Check in-game before acting.",
    buttons:[{title:"Open Torn"},{title:"Snooze 15 min"}]
  },()=>{void chrome.runtime.lastError;});
})().catch(()=>undefined);});
async function notificationAction(id:string,index:number) {
  await initialized;
  const records=(await session.get(REMINDERS))[REMINDERS] as Record<string,ReminderRecord>|undefined;
  const r=records?.[id.slice(8)];
  if(index===0) await chrome.tabs.create({url:r?.url??"https://www.torn.com/"});
  else if(settings.notifications&&index===1) {
    const when=afterQuietHours(Date.now()+15*60_000,settings);
    if(r&&records){r.delivered=false;r.snoozeUntil=when;await schedule(records);}
    else if(id.startsWith("tc-reminder:")) await chrome.alarms.create(id,{when});
  }
  await chrome.notifications.clear(id);
}
chrome.notifications.onClicked.addListener(id=>{void notificationAction(id,0);});
chrome.notifications.onButtonClicked.addListener((id,i)=>{void notificationAction(id,i);});

chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  const extensionPage=sender.url?.startsWith(chrome.runtime.getURL(""))===true;
  const tornPage=sender.url?.startsWith("https://www.torn.com/")===true;
  if(sender.id!==chrome.runtime.id||(!extensionPage&&!tornPage)) return false;
  void (async()=>{
    await initialized;
    const type=message?.type;
    if(type==="COMPANION_OPEN_WORKSPACE"){await chrome.tabs.create({url:chrome.runtime.getURL("index.html")+(typeof message.view==="string"&&["home","jump","training","finance","inventory","advisor","merits","progress","planner","daily","settings"].includes(message.view)?"?view="+message.view:"")});return {ok:true};}
    if(connectionChanging&&type!=="COMPANION_SET_KEY"&&type!=="COMPANION_CLEAR_KEY")return {ok:false,error:"Connection changing; retry shortly.",failure:{kind:"paused"}};
    if(type==="COMPANION_GET_STATUS"||type==="COMPANION_SNAPSHOT"){
      const epoch=generation;
      if(!profile&&ownerId!==undefined){const id=ownerId;await auxiliary("Goal preferences unavailable",async()=>{const p=await readProfile(id);if(epoch===generation&&ownerId===id&&!profile)profile=p;});}
      const b=(await session.get(BUDGET))[BUDGET] as GovernorState|undefined, now=Date.now(), previousHealth=(await session.get(HEALTH))[HEALTH];
      const connected=!!await storedKey(),jumpRun=(await session.get(JUMP_RUN))[JUMP_RUN],reminders=(await session.get(REMINDERS))[REMINDERS]??{};
      if(epoch!==generation)return {ok:false,error:"Connection changed."};
      const c=ageSections(core,now),e=ageSections(enabledExtras(extras,settings),now);
      if(connected&&type==="COMPANION_SNAPSHOT"&&message.active===true)void activeHeartbeat().catch(()=>undefined);
      return {ok:true,connected,lease,legacyManualAvailable,settings,profile,jumpRun,reminders,snapshot:type==="COMPANION_SNAPSHOT"?{core:c,extras:e,updatedAt:c.bars?.ok?c.bars.updatedAt:undefined}:undefined,health:{auxiliaryWarning,used:b?.calls.filter(t=>t>now-60_000&&t<=now).length??0,budget:settings.budget,blockedUntil:b?.blockedUntil??0,blockedBy:b?.blockedBy,...retrySummary(c,e,now,b?.blockedUntil??0),metrics:governor?.diagnostics()??[],core:Object.keys(c).length?healthSummary(c):previousHealth?.core??{},extras:Object.keys(e).length?healthSummary(e):previousHealth?.extras??{}}};
    }
    if(type==="COMPANION_PROFILE"){
      const requestEpoch=generation,a=await connection();
      if(!a||a!==account||requestEpoch!==generation)return {ok:false,error:"Connect a verified Torn account first."};
      const current=await accountProfile(a),id=ownerId;
      if(!current||id===undefined||requestEpoch!==generation)return {ok:false,error:"Account preferences unavailable."};
      if(message.action==="get")return {ok:true,profile:current,lease};
      if(!lease||message.lease!==lease)return {ok:false,error:"Account connection changed. Refresh before saving."};
      if(!["save","adoptManual"].includes(message.action)||!Number.isSafeInteger(message.expectedRevision))return {ok:false,error:"Unsupported preference request."};
      let next=message.profile;
      if(message.action==="adoptManual"){
        if(!legacyManualAvailable||current.manual)return {ok:false,error:"No unadopted legacy plans for this account."};
        const old=await local.get(["jumpPresets","activeJump","meritCandidates","moneyOpportunities","tc:manual-plans-migrated"]);
        if(old["tc:manual-plans-migrated"])return {ok:false,error:"Legacy plans have already been adopted."};
        if(!Array.isArray(old.jumpPresets)){const synced=await chrome.storage.sync?.get("jumpPresets").catch(()=>({} as Record<string,unknown>));old.jumpPresets=synced?.jumpPresets;}
        if(requestEpoch!==generation||message.lease!==lease)return {ok:false,error:"Connection changed."};
        next={...current,manual:legacyManualPlans(old)};
      }
      const result=await updateProfile(id,redact(next,activeKey??""),message.expectedRevision,message.action==="adoptManual");
      if(requestEpoch!==generation||a!==account)return {ok:false,error:"Connection changed."};
      if(!profile||profile.revision<=result.profile.revision)profile=result.profile;
      if(!result.ok){if(result.migrated){legacyManualAvailable=false;return {ok:false,profile,legacyManualAvailable,error:"Legacy manual plans were already adopted."};}return {ok:false,profile,error:"Preferences changed in another tab; review and try again."};}
      if(message.action==="adoptManual"){legacyManualAvailable=false;await auxiliary("Legacy cleanup unavailable",async()=>{await local.set({"tc:manual-plans-migrated":true});await local.remove(["jumpPresets","activeJump","meritCandidates","moneyOpportunities"]);await chrome.storage.sync?.remove("jumpPresets");});}
      await auxiliary("Profile notification update unavailable",syncReminders);await auxiliary("Profile monitoring update unavailable",configureBackground);
      // Hint other surfaces to reload via the worker; never store preferences
      // or the verified owner in Torn's origin or page-visible storage.
      await auxiliary("Preference refresh signal unavailable",()=>local.set({"tc:profile-revision":Date.now()}));
      return requestEpoch===generation&&a===account?{ok:true,profile,lease,legacyManualAvailable}:{ok:false,error:"Connection changed."};
    }
    if(type==="COMPANION_HISTORY"){
      const requestEpoch=generation,a=await connection();
      const id=a?await verifiedOwner(a):undefined;
      if(id===undefined||requestEpoch!==generation)return {ok:false,error:"Connect a verified Torn account to access its private history."};
      if(!lease||message.lease!==lease)return {ok:false,error:"Account connection changed. Refresh before editing history."};
      const allowed=["jump","sym","training","finance","skill","quote","activity","crime","crimeEvidence","crimeStats"];
      const kind=message.kind as HistoryKind;
      if(message.action==="clear"){await historyClear(id);return {ok:true};}
      if(!allowed.includes(kind))return {ok:false,error:"Unknown history category."};
      if(message.action==="list"){const data=await historyList(id,kind);return requestEpoch===generation?{ok:true,data}:{ok:false,error:"Connection changed."};}
      if(message.action==="put"&&["jump","sym"].includes(kind)){
        return {ok:await historyPut(id,kind,message.record,activeKey??"")};
      }
      if(message.action==="import"&&["jump","sym","training","finance"].includes(kind)&&Array.isArray(message.record)&&message.record.length<=50){
        let imported=0,skipped=0;
        for(const row of message.record){
          if(requestEpoch!==generation)return {ok:false,error:"Connection changed during import."};
          if(await historyPut(id,kind,row,activeKey??""))imported++;else skipped++;
        }
        return {ok:true,data:{imported,skipped}};
      }
      return {ok:false,error:"Unsupported history operation."};
    }
    if(["COMPANION_JUMP_NEXT","COMPANION_ALERT_ACTION","COMPANION_SET_REMINDER"].includes(type)&&(!lease||message.lease!==lease))return {ok:false,error:"Account connection changed. Refresh before updating reminders."};
    if(type==="COMPANION_JUMP_NEXT"){
      if(!await storedKey())return {ok:false,error:"Connect your Torn account."};
      await session.remove(JUMP_RUN);await syncReminders();return {ok:true};
    }
    if(type==="COMPANION_ALERT_ACTION"){
      const id=typeof message.id==="string"?message.id:"";
      const records=(await session.get(REMINDERS))[REMINDERS] as Record<string,ReminderRecord>|undefined;
      const r=records?.[id];
      if(!r||!records)return {ok:false,error:"Reminder no longer exists."};
      if(message.action==="dismiss"){r.delivered=true;r.dismissed=true;r.snoozeUntil=undefined;}
      else if(message.action==="snooze"&&settings.notifications&&!r.delivered){
        const minutes=[15,60,240].includes(message.minutes)?message.minutes:15;r.snoozeUntil=Date.now()+minutes*60_000;
      }else if(message.action==="resume"&&settings.notifications){r.delivered=false;r.dismissed=false;r.snoozeUntil=undefined;}
      else return {ok:false,error:"Invalid reminder action."};
      await schedule(records);await chrome.notifications.clear("tc-auto:"+id);return {ok:true,reminders:records};
    }
    if(type==="COMPANION_SETTINGS") {
      const prior=settings;
      settings=normalizeSettings(message.settings);await local.set({[SETTINGS]:settings});
      if(prior.activityLogs&&!settings.activityLogs){
        delete extras.activityToday;delete extras.activityYesterday;governor?.evict("activity:day:");
        const keys=Object.keys(await session.get(null)).filter(k=>k.startsWith(PREFIX+"activity:day:"));
        if(keys.length)await session.remove(keys);
      }
      if((prior.activityLogs&&prior.crimeEvidence)&&(!settings.activityLogs||!settings.crimeEvidence)){
        delete extras.crimeToday;delete extras.crimeYesterday;governor?.evict("crime:day:");
        const keys=Object.keys(await session.get(null)).filter(k=>k.startsWith(PREFIX+"crime:day:"));if(keys.length)await session.remove(keys);
      }
      if(prior.progressSync&&!settings.progressSync){delete extras.progressCurrent;delete extras.progress7;delete extras.progress30;delete extras.racing;delete extras.racingrecords;delete extras.ownChain;delete extras.progressDetailCurrent;delete extras.progressDetail7;delete extras.progressDetail30;for(const k of Object.keys(extras))if(k==="crimeCatalogue"||k.startsWith("crimeStat:")||k.startsWith("subcrime:"))delete extras[k];governor?.evict("user:crime-stat:");governor?.evict("user:races");governor?.evict("user:racingrecords");governor?.evict("progress:");governor?.evict("faction:own-chain");const stale=Object.keys(await session.get(null)).filter(k=>k.startsWith(PREFIX+"user:crime-stat:")||k===PREFIX+"user:races"||k===PREFIX+"user:racingrecords"||k.startsWith(PREFIX+"progress:")||k.startsWith(PREFIX+"faction:own-chain"));if(stale.length)await session.remove(stale);}
      if(persistentScope)await snapshotStore.purge(persistentScope,k=>!settings.activityLogs&&k.startsWith("entry:activity:")||(!settings.activityLogs||!settings.crimeEvidence)&&k.startsWith("entry:crime:day:")||!settings.progressSync&&/^entry:(?:user:crime-stat:|user:races|user:racingrecords|progress:|faction:own-chain|torn:subcrime:)/.test(k)).catch(()=>undefined);
      if(!settings.notifications)await cancelAlerts(true);else await syncReminders();
      await configureBackground();await auxiliary("Snapshot storage unavailable",()=>publishSnapshot());return {ok:true,settings};
    }
    if(type==="COMPANION_SET_KEY") {
      if(!extensionPage)return {ok:false,error:"Enter the API key in the extension workspace, not on a Torn page."};
      if(connectionChanging)return {ok:false,error:"Connection change already in progress; wait and retry."};
      const key=typeof message.key==="string"?message.key.trim():"";
      if(!/^[a-zA-Z0-9]{16}$/.test(key))return {ok:false,error:"Torn API keys must be 16 characters."};
      connectionChanging=true;try{
      await clearConnection(true);
      lease=crypto.randomUUID();await session.set({[KEY]:key,[LEASE]:lease});
      const a=await connection();const info=await a!.permissions();
      if(!info.ok){await clearConnection(true);return info;}
      const owner=await verifiedOwner(a!);
      if(owner===undefined){await clearConnection(true);return {ok:false,error:"Could not verify the key's Torn account ID."};}
      await auxiliary("Goal preferences unavailable",()=>accountProfile(a!));
      if(message.remember===true){const d=await db();persistentScope=crypto.randomUUID();await d.put("key",key,KEY);await d.put("key",persistentScope,"snapshot-scope");d.close();const prior=await session.get(PREFIX+"key:info");if(prior[PREFIX+"key:info"])await snapshotStore.writeEntry(persistentScope,"key:info",prior[PREFIX+"key:info"]);}
      await local.set({"tc:connection-state":{connected:true,revision:Date.now()}});await configureBackground();return {ok:true,connected:true,lease,profile,legacyManualAvailable};
      }finally{connectionChanging=false;}
    }
    if(type==="COMPANION_CLEAR_KEY"){if(connectionChanging)return {ok:false,error:"Connection change already in progress; retry."};connectionChanging=true;try{await clearConnection(true);await configureBackground();return {ok:true};}finally{connectionChanging=false;}}
    if(type==="COMPANION_SET_REMINDER") {
      if(!settings.notifications)return {ok:false,error:"Notifications are turned off."};
      const seconds=Number(message.seconds),label=String(message.label??"Reminder").replace(/[^a-zA-Z0-9 -]/g,"").slice(0,60);
      if(!Number.isFinite(seconds)||seconds<=0||seconds>7*86400)return {ok:false,error:"Reminder duration must be 1 second to 7 days."};
      const reminderAt=afterQuietHours(Date.now()+seconds*1000,settings);
      await chrome.alarms.create("tc-reminder:"+label,{when:reminderAt});return {ok:true,reminderAt};
    }
    const requestEpoch=generation,a=await connection();if(requestEpoch!==generation||a&&a!==account)return {ok:false,error:"Connection changed during refresh."};if(!a)return {ok:false,connected:false,error:"Connect your Torn API key in the workspace."};
    if(message.automatic===true&&!settings.autoSync)return {ok:false,error:"Automatic sync is paused."};
    if(type==="COMPANION_REFRESH") {
      auxiliaryWarning=undefined;
      const data=await refreshCore(a);const disconnected=!await storedKey();
      if(disconnected)return {ok:false,connected:false,error:"API key disconnected."};
      if(requestEpoch!==generation)return {ok:false,error:"Connection changed during refresh."};
      return {ok:true,data,profile,lease,updatedAt:data.bars?.ok?data.bars.updatedAt:undefined};
    }
    if(type==="COMPANION_ACCOUNT_SYNC") {
      auxiliaryWarning=undefined;
      const data=await refreshExtras(a),connected=!!await storedKey();
      if(!connected)return {ok:false,connected:false,error:"API key disconnected."};
      if(requestEpoch!==generation)return {ok:false,error:"Connection changed during refresh."};
      return {ok:true,connected:true,data,profile,lease};
    }
    if(type==="COMPANION_SELECTION")return checkResult(await a.user(String(message.selection??""),typeof message.category==="string"?message.category:undefined),requestEpoch);
    if(type==="COMPANION_TORN_SELECTION")return checkResult(await a.public(String(message.selection??"")),requestEpoch);
    if(type==="COMPANION_INVENTORY"){const category=String(message.category??"");const result=await a.inventory(category);if(requestEpoch===generation){extras=mergeObserved(extras,{["inventory:"+category]:result});await auxiliary("Snapshot storage unavailable",()=>publishSnapshot(requestEpoch));}return checkResult(result,requestEpoch);}
    if(type==="COMPANION_MARKET_PRICE"){const id=Number(message.itemId);const result=await a.quote(id,message.automatic===true?5:0);if(requestEpoch===generation){extras=mergeObserved(extras,{["quote:"+id]:result});await auxiliary("Snapshot storage unavailable",()=>publishSnapshot(requestEpoch));}return checkResult(result,requestEpoch);}
    return {ok:false,error:"Unknown companion message."};
  })().then(respond,()=>respond({ok:false,error:"Companion worker could not finish the request. Check sync health and retry.",failure:{kind:"internal"}}));
  return true;
});
