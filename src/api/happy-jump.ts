export interface HappyItemOption {
  itemId: number;
  name: string;
  happyGain: number;
  ownedQuantity: number;
  unitPrice: number;
  marketQuantity?: number;
  source: "verified-game-reference" | "manual";
  category?: "candy" | "booster" | "drug" | "special";
  cooldownMinutes?: number;
}
export interface HappyJumpInput {
  currentHappy: number;
  targetHappy: number;
  ecstasyEnabled: boolean;
  happyMultiplier: number;
  candyExtraMultiplier?: number;
  otherHappyBonus?: number;
  boosterCooldownReduction?: number;
  cashBudget?: number;
  /** Conservative observed room; omit if planning a future jump with unknown cooldown. */
  boosterRoomMinutes?: number;
  additionalCost?: number;
  additionalCostKnown?: boolean;
  items: HappyItemOption[];
}
export interface HappyJumpLine {
  itemId: number;
  name: string;
  quantityOwnedUsed: number;
  quantityToBuy: number;
  unitPrice: number;
  subtotal: number;
  happyPerItem: number;
  priceKnown: boolean;
}
export interface HappyJumpPlan {
  targetBeforeEcstasy: number;
  happyRequiredBeforeEcstasy: number;
  plannedHappyGain: number;
  projectedHappyBeforeEcstasy: number;
  projectedHappyAfterEcstasy: number;
  totalCost: number;
  estimatedTotalCost: number;
  budgetConfigured: boolean;
  withinBudget: boolean;
  budgetShortfall: number;
  otherHappyBonus: number;
  boosterCooldownMinutes: number;
  lines: HappyJumpLine[];
  warnings: string[];
  feasible: boolean;
}
const safe = (value: number) => Number.isFinite(value) ? Math.max(0, value) : 0;

/**
 * Plans against verified base happy effects plus a user-confirmed combined
 * multiplier. Inventory is consumed before purchases. It does not use or buy
 * anything; it only estimates a manual preparation list.
 */
export function calculateHappyJump(input: HappyJumpInput): HappyJumpPlan {
  const currentHappy = safe(input.currentHappy);
  const targetHappy = Math.min(99999, safe(input.targetHappy));
  const multiplier = Number.isFinite(input.happyMultiplier) && input.happyMultiplier > 0
    ? input.happyMultiplier : 1;
  const targetBeforeEcstasy = input.ecstasyEnabled ? Math.ceil(targetHappy / 2) : targetHappy;
  const otherHappyBonus = safe(input.otherHappyBonus ?? 0);
  const happyRequiredBeforeEcstasy = Math.max(0, targetBeforeEcstasy - currentHappy - otherHappyBonus);
  let remaining = happyRequiredBeforeEcstasy;
  const warnings: string[] = [];
  const lines: HappyJumpLine[] = [];
  const candyExtraMultiplier = Number.isFinite(input.candyExtraMultiplier) && (input.candyExtraMultiplier ?? 0) > 0 ? input.candyExtraMultiplier! : 1;
  const items = input.items
    .filter(item => item.itemId > 0 && item.name.trim() && item.happyGain > 0)
    .map(item => ({
      ...item,
      happyPerItem: Math.max(1, Math.ceil(item.happyGain * (item.category === "candy" ? multiplier * candyExtraMultiplier : 1))),
      ownedQuantity: Math.floor(safe(item.ownedQuantity)),
      unitPrice: safe(item.unitPrice),
      marketQuantity: Math.floor(safe(item.marketQuantity ?? 0))
    }));
  // First consume items already owned. Among owned items, prefer larger
  // happiness per item to minimise the number of clicks/items consumed.
  const ownedFirst = [...items].sort((a, b) => b.happyPerItem - a.happyPerItem);
  const quantities = new Map<number, { owned: number; buy: number; item: typeof items[number] }>();
  const unpriced = new Map<number, number>();
  for (const item of ownedFirst) {
    if (remaining <= 0) break;
    const ownedUsed = Math.min(Math.ceil(remaining / item.happyPerItem), item.ownedQuantity);
    if (ownedUsed > 0) {
      quantities.set(item.itemId, { owned: ownedUsed, buy: 0, item });
      remaining = Math.max(0, remaining - ownedUsed * item.happyPerItem);
    }
  }
  const pricedItems = [...items].filter(item => item.unitPrice > 0 && item.marketQuantity > 0);
  const targetPurchaseHappy = Math.ceil(remaining);
  if (targetPurchaseHappy > 0 && pricedItems.length > 0) {
    // Bounded minimum-cost DP: only quantities present at the lowest quoted
    // listing price are treated as priced. Binary splitting keeps the
    // bounded-knapsack state space manageable.
    type PurchasePath = { previous?: PurchasePath; itemIndex: number; quantity: number };
    const costs = new Array<number>(targetPurchaseHappy + 1).fill(Number.POSITIVE_INFINITY);
    const paths = new Array<PurchasePath | undefined>(targetPurchaseHappy + 1);
    costs[0] = 0;
    for (let index = 0; index < pricedItems.length; index++) {
      const item = pricedItems[index];
      let available = item.marketQuantity;
      let chunk = 1;
      while (available > 0) {
        const quantity = Math.min(chunk, available);
        const happyValue = quantity * item.happyPerItem;
        const priceValue = quantity * item.unitPrice;
        for (let covered = targetPurchaseHappy - 1; covered >= 0; covered--) {
          if (!Number.isFinite(costs[covered])) continue;
          const next = Math.min(targetPurchaseHappy, covered + happyValue);
          const nextCost = costs[covered] + priceValue;
          if (nextCost < costs[next]) {
            costs[next] = nextCost;
            paths[next] = { previous: paths[covered], itemIndex: index, quantity };
          }
        }
        available -= quantity;
        chunk *= 2;
      }
    }
    let bestState = targetPurchaseHappy;
    if (!Number.isFinite(costs[bestState])) {
      bestState = targetPurchaseHappy - 1;
      while (bestState > 0 && !Number.isFinite(costs[bestState])) bestState--;
    }
    if (bestState > 0) {
      let path = paths[bestState];
      let purchasedHappy = 0;
      while (path) {
        const item = pricedItems[path.itemIndex];
        const existing = quantities.get(item.itemId);
        quantities.set(item.itemId, { owned: existing?.owned ?? 0, buy: (existing?.buy ?? 0) + path.quantity, item });
        purchasedHappy += path.quantity * item.happyPerItem;
        path = path.previous;
      }
      remaining = Math.max(0, remaining - purchasedHappy);
    }
  }
  // Items without a current market quote are never treated as free.
  if (remaining > 0) {
    for (const item of [...items].sort((a, b) => b.happyPerItem - a.happyPerItem)) {
      if (remaining <= 0) break;
      const alreadyUsed = quantities.get(item.itemId)?.owned ?? 0;
      const needed = Math.ceil(remaining / item.happyPerItem);
      const buy = Math.max(0, needed);
      if (buy > 0) {
        unpriced.set(item.itemId, buy);
        quantities.set(item.itemId, { owned: alreadyUsed, buy: quantities.get(item.itemId)?.buy ?? 0, item });
        remaining = Math.max(0, remaining - buy * item.happyPerItem);
      }
    }
  }
  for (const { owned, buy, item } of quantities.values()) {
    const unpricedQuantity = unpriced.get(item.itemId) ?? 0;
    const quantityToBuy = buy + unpricedQuantity;
    lines.push({
      itemId: item.itemId,
      name: item.name,
      quantityOwnedUsed: owned,
      quantityToBuy,
      unitPrice: item.unitPrice,
      subtotal: buy * item.unitPrice,
      happyPerItem: item.happyPerItem,
      priceKnown: unpricedQuantity === 0 && (item.unitPrice > 0 || quantityToBuy === 0)
    });
  }
  const plannedHappyGain = lines.reduce((sum, line) => sum + (line.quantityOwnedUsed + line.quantityToBuy) * line.happyPerItem, 0);
  const projectedHappyBeforeEcstasy = currentHappy + plannedHappyGain;
  const totalCost = lines.reduce((sum, line) => sum + line.subtotal, 0);
  const additionalCost = safe(input.additionalCost ?? 0);
  const estimatedTotalCost = totalCost + additionalCost;
  const cashBudget = safe(input.cashBudget ?? 0);
  const budgetConfigured = input.cashBudget!==undefined&&Number.isFinite(input.cashBudget)&&input.cashBudget>=0;
  const withinBudget = !budgetConfigured || estimatedTotalCost <= cashBudget;
  const budgetShortfall = budgetConfigured ? Math.max(0, estimatedTotalCost - cashBudget) : 0;
  const cooldownReduction = Number.isFinite(input.boosterCooldownReduction) ? Math.min(0.25, Math.max(0, input.boosterCooldownReduction ?? 0)) : 0;
  const rawCandyCooldownMinutes = lines.reduce((sum, line) => sum + (items.find(item => item.itemId === line.itemId)?.category === "candy" ? (items.find(item => item.itemId === line.itemId)?.cooldownMinutes ?? 0) * (line.quantityOwnedUsed + line.quantityToBuy) : 0), 0);
  const rawOtherCooldownMinutes = lines.reduce((sum, line) => sum + (items.find(item => item.itemId === line.itemId)?.category !== "candy" ? (items.find(item => item.itemId === line.itemId)?.cooldownMinutes ?? 0) * (line.quantityOwnedUsed + line.quantityToBuy) : 0), 0);
  const boosterCooldownMinutes = Math.ceil(rawCandyCooldownMinutes * (1 - cooldownReduction)) + rawOtherCooldownMinutes;
  const room=Number.isFinite(input.boosterRoomMinutes)?Math.max(0,input.boosterRoomMinutes!):undefined;
  if(room!==undefined&&boosterCooldownMinutes>room){
    // A cheap/owned-first unconstrained plan may overrun today's booster room.
    // Search a bounded set of actual-owned and quoted quantities, using
    // conservative per-item cooldown rounding. Never claim an impossible plan.
    const cap=Math.floor(room*60), target=Math.ceil(happyRequiredBeforeEcstasy);
    type Path={prev?:Path;index:number;owned:boolean;qty:number};
    type State={happy:number;seconds:number;cost:number;count:number;path?:Path};
    let states=new Map<string,State>([["0:0",{happy:0,seconds:0,cost:0,count:0}]]);
    let exhausted=false;
    search:for(let index=0;index<items.length;index++){
      const item=items[index];
      if(item.cooldownMinutes===undefined||item.cooldownMinutes<0)continue;
      const cd=Math.ceil(item.cooldownMinutes*60*(item.category==="candy"?1-cooldownReduction:1));
      for(const owned of [true,false]){
        let remaining=Math.min(Math.ceil(target/item.happyPerItem), cd?Math.floor(cap/cd):Infinity, owned?item.ownedQuantity:item.unitPrice>0?item.marketQuantity:0);
        for(let chunk=1;remaining>0;chunk*=2){
          const qty=Math.min(chunk,remaining);remaining-=qty;
          const old=[...states.values()];
          for(const st of old){
            if(st.happy>=target||st.seconds+cd*qty>cap)continue;
            const happy=Math.min(target,st.happy+item.happyPerItem*qty),seconds=st.seconds+cd*qty,cost=st.cost+(owned?0:item.unitPrice*qty),count=st.count+qty,key=seconds+":"+happy;
            const p=states.get(key);
            if(!p||cost<p.cost||(cost===p.cost&&count<p.count))states.set(key,{happy,seconds,cost,count,path:{prev:st.path,index,owned,qty}});
          }
          if(states.size>30000){exhausted=true;break search;}
        }
      }
    }
    const best=[...states.values()].filter(x=>x.happy>=target).sort((a,b)=>a.cost-b.cost||a.seconds-b.seconds||a.count-b.count)[0];
    if(best){
      const amounts=new Map<number,{owned:number;buy:number}>();
      for(let path=best.path;path;path=path.prev){
        const r=amounts.get(path.index)??{owned:0,buy:0};if(path.owned)r.owned+=path.qty;else r.buy+=path.qty;amounts.set(path.index,r);
      }
      const alternative=calculateHappyJump({...input,boosterRoomMinutes:undefined,items:items.flatMap((item,index)=>{const v=amounts.get(index);return v?[{...item,ownedQuantity:v.owned,marketQuantity:v.buy}]:[];})});
      if(alternative.feasible&&alternative.boosterCooldownMinutes<=room)
        return {...alternative,warnings:[...alternative.warnings,"Alternative supply mix fitted to conservative observed booster room. "+(exhausted?"Search capped; not a proven optimum.":"Check the actual in-game cooldown limit before acting.")]};
    }
    warnings.push("Required booster cooldown exceeds conservative observed room. No verified feasible alternative was found"+(exhausted?" within the bounded search.":"."));
  }
  const roomOk=room===undefined||boosterCooldownMinutes<=room;
  const hasUnpricedPurchases = lines.some(line => line.quantityToBuy > 0 && !line.priceKnown);
  if (input.ecstasyEnabled) warnings.push("Ecstasy is a manual, optional action. Check drug cooldown, overdose risk and current game conditions yourself.");
  if (multiplier !== 1 || candyExtraMultiplier !== 1) warnings.push("Candy modifiers are user-confirmed. Verify faction, book, event and Grocery Store effects before relying on them.");
  if (otherHappyBonus > 0) warnings.push("Xanax and company bonuses are included separately from item purchases; verify the planned Xanax doses, company star level and available job points.");
  if (hasUnpricedPurchases) warnings.push("Some required items have no market quote. They are not treated as free; fetch a quote before relying on the total.");
  if (remaining > 0) warnings.push("Available configured items cannot reach the requested target.");
  if (targetHappy >= 99999) warnings.push("99,999 is the temporary happiness cap; excess happiness can be lost at the next quarter-hour reset.");
  return {
    targetBeforeEcstasy, happyRequiredBeforeEcstasy, plannedHappyGain,
    projectedHappyBeforeEcstasy: projectedHappyBeforeEcstasy + otherHappyBonus, projectedHappyAfterEcstasy: input.ecstasyEnabled ? Math.min(99999, (projectedHappyBeforeEcstasy + otherHappyBonus) * 2) : projectedHappyBeforeEcstasy + otherHappyBonus,
    totalCost, estimatedTotalCost, budgetConfigured, withinBudget, budgetShortfall,
    otherHappyBonus, boosterCooldownMinutes,
    lines, warnings: [...warnings, ...(budgetShortfall > 0 ? ["Estimated preparation cost exceeds the configured cash budget."] : [])],
    feasible: remaining <= 0 && !hasUnpricedPurchases && (input.additionalCostKnown !== false) && withinBudget && roomOk
  };
}
