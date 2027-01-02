import {body,num,rec,type Sections} from "./account-sync";
import {fresh} from "./life-planner";
import {stockPayoutCandidates,type StockScenario} from "./portfolio-intelligence";
import {spendingCapacity,type SpendingCapacity} from "./travel-planning";
import type {GoalProfile} from "./goal-profile";
import type {JumpGuide} from "./jump-guide";

/** Allocate the *same* observed wallet once: jump + hard floor, optional
 * wallet goal, then explicit stock goal. These are virtual earmarks, not
 * transactions, and no locked balances or estimated sales are added. */
export interface CapitalPlan {
 base:SpendingCapacity; walletGoalReserve?:number; walletGoalGap?:number;
 beforeStock?:number; stock?:StockScenario; stockReserve?:number; stockGap?:number;
 discretionary:SpendingCapacity; protectedGoals:boolean;
 bank?:{amount?:number;projectedProfit?:number;at:number};
}
export function capitalPlan(core:Sections,extra:Sections,jump:JumpGuide,p:GoalProfile,now:number):CapitalPlan{
 const base=spendingCapacity(core,jump,now,p.cashFloor),protect=p.protectGoals!==false;
 const stock=p.stockGoal===undefined?undefined:stockPayoutCandidates(extra,core,now).find(s=>s.id===p.stockGoal);
 const bank= fresh(core.money,now,6*60_000)?rec(rec(rec(body(core.money))?.money)?.city_bank):undefined;
 const until=num(bank?.until), amount=num(bank?.amount),profit=num(bank?.profit);
 const locked=until!==undefined&&until>0?{amount:amount!==undefined&&amount>=0?amount:undefined,projectedProfit:profit!==undefined&&profit>=0?profit:undefined,at:until*1000}:undefined;
 const result:CapitalPlan={base,stock,protectedGoals:protect,discretionary:{...base},bank:locked};
 if(base.available===undefined||base.reserved===undefined||base.wallet===undefined)return result;
 // Wallet goal is a post-jump wallet target, inclusive of the hard floor.
 const extraWallet=Math.max(0,(p.walletTarget??0)-p.cashFloor);
 const budgetShortfall=Math.max(0,base.reserved-base.wallet);
 const walletGoalReserve=protect?Math.min(base.available,extraWallet):0;
 result.walletGoalReserve=walletGoalReserve;
 if(p.walletTarget!==undefined)result.walletGoalGap=Math.max(0,p.walletTarget-Math.max(0,base.wallet-Math.max(0,base.reserved-p.cashFloor)));
 result.beforeStock=Math.max(0,base.available-walletGoalReserve);
 if(!protect){
   if(stock)result.stockGap=Math.max(0,stock.capital-result.beforeStock);
   result.stockReserve=0;return result;
 }
 // Explicitly selected target with unknown cost cannot be silently released.
 if(p.stockGoal!==undefined&&!stock){
   result.discretionary={wallet:base.wallet,reason:"Selected stock goal cost unavailable; discretionary cash cannot be established."};return result;
 }
 result.stockReserve=stock?Math.min(result.beforeStock,stock.capital):0;
 if(stock)result.stockGap=Math.max(0,stock.capital-result.stockReserve);
 const reserved=base.reserved+walletGoalReserve+result.stockReserve;
 result.discretionary={wallet:base.wallet,reserved,available:Math.max(0,base.wallet-reserved),
  reason:budgetShortfall>0?"Jump/floor reserve exceeds wallet; no discretionary cash.":(p.walletTarget!==undefined||stock)?"After jump, cash floor and enabled personal goal earmarks.":base.reason};
 return result;
}
export function stockBudget(plan:CapitalPlan,stockId:number):number|undefined{
 return plan.stock?.id===stockId?plan.beforeStock:plan.discretionary.available;
}
