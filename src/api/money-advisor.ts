export type OpportunityKind="bank"|"stock"|"travel"|"trading";
export interface MoneyOpportunity {id:string;name:string;kind:OpportunityKind;principal:number;grossReturn:number;fees:number;hours:number;risk:"low"|"medium"|"high";updatedAt:number;source:"torn-api"|"manual";notes?:string;}
export interface OpportunityEstimate extends MoneyOpportunity {netProfit:number;roiPercent:number;profitPerHour:number;annualisedPercent?:number;freshness:"fresh"|"stale"|"unknown";uncertainty:"low"|"medium"|"high";}
export function compareMoneyOpportunities(items:MoneyOpportunity[],now=Date.now(),maxAgeMs=86400000):OpportunityEstimate[]{
 return items.filter(x=>[x.principal,x.grossReturn,x.fees,x.hours,x.updatedAt].every(Number.isFinite)&&x.principal>=0&&x.fees>=0&&x.hours>=0)
 .map(x=>{const netProfit=x.grossReturn-x.fees;const roiPercent=x.principal>0?netProfit/x.principal*100:0;const fresh=now-x.updatedAt<=Math.min(maxAgeMs,x.source==="torn-api"&&x.kind==="trading"?75*60_000:maxAgeMs)&&now>=x.updatedAt;return {...x,netProfit,roiPercent,profitPerHour:x.hours>0?netProfit/x.hours:0,freshness:fresh?"fresh" as const:now>=x.updatedAt?"stale" as const:"unknown" as const,uncertainty:x.source==="torn-api"&&fresh&&x.risk==="low"?"low" as const:x.source==="manual"||!fresh?"high" as const:"medium" as const};})
 .sort((a,b)=>b.profitPerHour-a.profitPerHour);
}
