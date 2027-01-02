export const INLINE_MODULES=["home","gym","items","market","bank","stocks","awards","education","crimes","missions","faction","travel","museum","points","company","racing","hospital","jail"] as const;
export type InlineModule=typeof INLINE_MODULES[number];
export const INLINE_LABELS:Record<InlineModule,string>={home:"Home",gym:"Gym",items:"Items",market:"Item Market",bank:"Bank",stocks:"Stocks",awards:"Awards",education:"Education",crimes:"Crimes",missions:"Missions",faction:"Own faction",travel:"Travel",museum:"Museum",points:"Points",company:"Employment",racing:"Racing",hospital:"Hospital",jail:"Jail"};
export function inlinePreset(preset:"all"|"trainer"|"money"|"minimal"):Record<InlineModule,boolean>{
 const keep=preset==="trainer"?["gym","items","market","points"]:preset==="money"?["items","market","bank","stocks","travel","museum"]:preset==="minimal"?["gym","market"]:INLINE_MODULES;
 return Object.fromEntries(INLINE_MODULES.map(k=>[k,keep.includes(k)])) as Record<InlineModule,boolean>;
}
export type CompanionTheme="dark"|"light"|"native";
export interface CompanionSettings {
  theme?:CompanionTheme; minimalHud?:boolean;
  inlinePages?: boolean; nativeBadges?:boolean; compactMode?:boolean; pinnedLinks?:InlineModule[]; crimeEvidence?:boolean; inlineModules?:Partial<Record<InlineModule,boolean>>; autoSync: boolean; notifications: boolean; backgroundSync: boolean; jumpMonitoring: boolean; activityLogs: boolean; progressSync: boolean;
  budget: number; quietStart: string; quietEnd: string; quietEnabled: boolean;
  leadMinutes: number; alerts: Record<string, boolean>;
}
export const DEFAULT_SETTINGS: CompanionSettings = {
  theme:"dark",minimalHud:false,nativeBadges:true,compactMode:false,pinnedLinks:["gym","items","market"],crimeEvidence:false,inlinePages: true, inlineModules:inlinePreset("all"), autoSync: true, notifications: true, backgroundSync: false, jumpMonitoring: true, activityLogs: true, progressSync: true, budget: 55,
  quietEnabled: false, quietStart: "23:00", quietEnd: "07:00", leadMinutes: 5,
  alerts: { energy: true, nerve: true, drug: true, booster: true, medical: true, bank: true, travel: true, sym: true, jump: true, daily: true, education:true, mission:true, organized:true, virus:true, stock:true, status:true, calendar:false, museum:false, refill:false,watch:true,chain:false }
};
const validTime = (v: unknown): v is string => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
export function normalizeSettings(raw: unknown): CompanionSettings {
  const o = raw && typeof raw === "object" ? raw as Partial<CompanionSettings> : {};
  const boolean = (v: unknown, fallback: boolean) => typeof v === "boolean" ? v : fallback;
  return {
    theme:o.theme==="light"||o.theme==="native"?o.theme:"dark",minimalHud:boolean(o.minimalHud,false),nativeBadges:boolean(o.nativeBadges,true),compactMode:boolean(o.compactMode,false),pinnedLinks:Array.isArray(o.pinnedLinks)?[...new Set(o.pinnedLinks.filter(k=>INLINE_MODULES.includes(k)))].slice(0,6):DEFAULT_SETTINGS.pinnedLinks,crimeEvidence:boolean(o.crimeEvidence,false),inlinePages: boolean(o.inlinePages, true), inlineModules:Object.fromEntries(INLINE_MODULES.map(k=>[k,boolean(o.inlineModules?.[k],true)])), autoSync: boolean(o.autoSync, true), notifications: boolean(o.notifications, true),
    backgroundSync: boolean(o.backgroundSync, false), jumpMonitoring: boolean(o.jumpMonitoring,true), activityLogs: boolean(o.activityLogs, true), progressSync: boolean(o.progressSync, true),
    budget: typeof o.budget === "number" && Number.isFinite(o.budget) ? Math.max(10, Math.min(70, Math.floor(o.budget))) : 55,
    quietEnabled: boolean(o.quietEnabled, false),
    quietStart: validTime(o.quietStart) ? o.quietStart : "23:00", quietEnd: validTime(o.quietEnd) ? o.quietEnd : "07:00",
    leadMinutes: typeof o.leadMinutes === "number" && Number.isFinite(o.leadMinutes) ? Math.max(0, Math.min(30, Math.floor(o.leadMinutes))) : 5,
    alerts: Object.fromEntries(Object.entries(DEFAULT_SETTINGS.alerts).map(([k,v]) => [k,boolean(o.alerts?.[k],v)]))
  };
}
export function afterQuietHours(now: number, settings: CompanionSettings): number {
  if (!settings.quietEnabled || settings.quietStart === settings.quietEnd) return now;
  const toMinutes = (s: string) => Number(s.slice(0,2))*60 + Number(s.slice(3));
  const d = new Date(now), current = d.getHours()*60+d.getMinutes();
  const start = toMinutes(settings.quietStart), end = toMinutes(settings.quietEnd);
  if (!(start < end ? current >= start && current < end : current >= start || current < end)) return now;
  if (start > end && current >= start) d.setDate(d.getDate()+1);
  d.setHours(Math.floor(end/60),end%60,0,0);
  return d.getTime();
}

/** Dynamic task alerts use their category prefix for the user control. */
export function alertEnabled(id:string,settings:CompanionSettings){return settings.alerts[id.split(":")[0]]!==false;}
