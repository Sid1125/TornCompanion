/** Whitelisted account-local guided-jump preferences, independent of API data. */
export interface JumpPreferences {target:number;energyTarget:number;ecstasy:boolean;multiplier:number;enabled:boolean;cashLimit?:number}
export function jumpPreferences(raw:unknown):JumpPreferences{
 const p=raw&&typeof raw==="object"&&!Array.isArray(raw)?raw as Record<string,unknown>:{};
 const num=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)?v:undefined;
 const bound=(v:unknown,d:number,min:number,max:number)=>Math.max(min,Math.min(max,Math.floor(num(v)??d)));
 return {target:bound(p.target,10000,1000,99999),energyTarget:bound(p.energyTarget,1000,250,1000),ecstasy:p.ecstasy!==false,multiplier:Math.max(1,Math.min(10,num(p.multiplier)??1)),enabled:p.enabled!==false,cashLimit:num(p.cashLimit)!>0?Math.min(1e12,Math.floor(num(p.cashLimit)!)):undefined};
}
