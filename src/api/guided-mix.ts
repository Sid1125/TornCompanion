import type { HappyItemOption } from "./happy-jump";
type Amount = { item: HappyItemOption; owned: number; buy: number };
type State = {gain:number;seconds:number;cost:number;count:number; amounts:Amount[]};
/** Bounded, conservative search over actual inventory and quoted quantities.
 * A lower target is returned only from an executable-by-quantity mix.
 * Never infer market availability from catalogue prices. */
export function guidedMix(items:HappyItemOption[],target:number,room:number,reduction=0,budget=Infinity){
 const cap=Math.max(0,Math.floor(room*60));
 let states:State[]=[{gain:0,seconds:0,cost:0,count:0,amounts:[]}];
 for(const item of [...items].sort((a,b)=>b.happyGain-a.happyGain)){
   if(!Number.isSafeInteger(item.happyGain)||item.happyGain<=0||!item.cooldownMinutes||item.cooldownMinutes<=0)continue;
   const cd=Math.ceil(item.cooldownMinutes*60*(item.category==="candy"?1-Math.min(.25,Math.max(0,reduction)):1));
   const max=Math.min(Math.floor(cap/cd),Math.ceil(target/item.happyGain));
   const owned=Math.min(max,Math.max(0,Math.floor(item.ownedQuantity))),buy=item.unitPrice>0&&Number.isFinite(item.unitPrice)?Math.min(max,Math.max(0,Math.floor(item.marketQuantity??0))):0;
   const map=new Map<string,State>();
   for(const s of states){
     for(let n=0;n<=Math.min(max,owned+buy,Math.floor((cap-s.seconds)/cd));n++){
       const o=Math.min(owned,n),b=n-o,cost=s.cost+b*item.unitPrice;
       if(cost>budget||b>buy)continue;
       const gain=Math.min(target,s.gain+n*item.happyGain),seconds=s.seconds+n*cd,count=s.count+n,key=seconds+":"+gain;
       const old=map.get(key);
       if(!old||cost<old.cost||(cost===old.cost&&count<old.count))map.set(key,{gain,seconds,cost,count,amounts:n?[...s.amounts,{item,owned:o,buy:b}]:s.amounts});
       if(gain===target)break;
     }
   }
   // Pareto dominance at equal cooldown. Lower cost and higher happiness
   // always dominates for the remaining distinct item types.
   const groups=new Map<number,State[]>();
   for(const s of map.values()){const g=groups.get(s.seconds)??[];g.push(s);groups.set(s.seconds,g);}
   states=[];
   for(const g of groups.values()){
     let cost=Infinity;
     for(const s of g.sort((a,b)=>b.gain-a.gain||a.cost-b.cost||a.count-b.count))if(s.cost<cost){states.push(s);cost=s.cost;}
   }
 }
 const best=states.sort((a,b)=>b.gain-a.gain||a.cost-b.cost||a.count-b.count||a.seconds-b.seconds)[0];
 return { ...best, feasible:best.gain>=target, boosterCooldownMinutes:Math.ceil(best.seconds/60) };
}
