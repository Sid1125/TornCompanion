export interface SymStockProgress {
  stockId?: number;
  sharesOwned: number;
  baseBlockShares: number;
  blocksOwned: number;
  nextBlockShares: number;
  nextTargetShares: number;
  sharesRemaining: number;
  currentSharePrice?: number;
  estimatedNextBlockCost?: number;
  benefitDescription?: string;
  frequencyDays?: number;
}
type Rec = Record<string, unknown>;
function rec(value: unknown): Rec | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Rec : undefined;
}
function num(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
function rows(payload: unknown): unknown[] {
  const root = rec(payload);
  if (Array.isArray(root?.stocks)) return root.stocks;
  const stockMap = rec(root?.stocks);
  if (stockMap) return Object.entries(stockMap).map(([id, value]) => ({ id: Number(id), ...(rec(value) ?? {}) }));
  return Array.isArray(payload) ? payload : [];
}
function stockName(value: Rec): string {
  return typeof value.name === "string" ? value.name.toLowerCase() : "";
}
export function summarizeSymStock(userStocks: unknown, marketStocks: unknown): SymStockProgress | undefined {
  const userRoot = rec(userStocks);
  const marketRoot = rec(marketStocks);
  if (!(Array.isArray(userRoot?.stocks) || rec(userRoot?.stocks)) || !(Array.isArray(marketRoot?.stocks) || rec(marketRoot?.stocks))) return undefined;
  const market = rows(marketStocks).map(rec).filter((v): v is Rec => !!v);
  const definition = market.find(item =>
    String(item.acronym ?? "").toUpperCase() === "SYM" || stockName(item).includes("symbiotic ltd")
  );
  if (!definition) return undefined;
  const id = num(definition.id);
  const user = rows(userStocks).map(rec).filter((v): v is Rec => !!v)
    .find(item => num(item.id) === id || (id === undefined && String(item.acronym ?? "").toUpperCase() === "SYM"));
  const sharesOwned = user ? num(user.shares) : 0;
  if (sharesOwned === undefined || sharesOwned < 0) return undefined;
  const bonus = rec(definition.bonus) ?? rec(definition.benefit);
  const marketData = rec(definition.market);
  const baseBlockShares = num(bonus?.requirement);
  if (baseBlockShares === undefined || baseBlockShares <= 0) return undefined;
  const blocksOwned = Math.max(0, Math.floor(Math.log2(sharesOwned / baseBlockShares + 1)));
  const nextBlockShares = baseBlockShares * (2 ** blocksOwned);
  const nextTargetShares = baseBlockShares * ((2 ** (blocksOwned + 1)) - 1);
  const sharesRemaining = Math.max(0, nextTargetShares - sharesOwned);
  const currentSharePrice = num(marketData?.price) ?? num(marketData?.current_price) ?? num(definition.current_price);
  return {
    stockId: id,
    sharesOwned,
    baseBlockShares,
    blocksOwned,
    nextBlockShares,
    nextTargetShares,
    sharesRemaining,
    currentSharePrice,
    estimatedNextBlockCost: currentSharePrice === undefined ? undefined : sharesRemaining * currentSharePrice,
    benefitDescription: typeof bonus?.description === "string" ? bonus.description : undefined,
    frequencyDays: num(bonus?.frequency)
  };
}

export interface StockHoldingSummary { id:number; name:string; shares:number; price?:number; marketValue?:number; }
export function summarizeStockPortfolio(userStocks:unknown,marketStocks:unknown):StockHoldingSummary[] {
  const definitions=new Map<number,Rec>();
  for(const row of rows(marketStocks).map(rec).filter((v):v is Rec=>!!v)){
    const id=num(row.id); if(id!==undefined) definitions.set(id,row);
  }
  return rows(userStocks).map(rec).filter((v):v is Rec=>!!v).flatMap(row=>{
    const id=num(row.id); if(id===undefined) return [];
    const shares=num(row.shares)??num(row.amount)??0;
    const definition=definitions.get(id);
    const market=rec(definition?.market);
    const price=num(market?.price)??num(market?.current_price)??num(definition?.current_price);
    const value=num(row.total_value)??(price===undefined?undefined:price*shares);
    const name=typeof definition?.name==="string"?definition.name:(typeof row.name==="string"?row.name:"Stock #"+id);
    return [{id,name,shares,price,marketValue:value}];
  }).filter(x=>x.shares>0).sort((a,b)=>(b.marketValue??0)-(a.marketValue??0));
}
