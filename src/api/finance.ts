function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}
function numeric(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
export interface FinanceSummary {
  wallet?: number;
  bank?: number;
  cityBank?: number;
  cityBankInvested?: number;
  cityBankTimeLeft?: number;
  cityBankRate?: number;
  cityBankProjectedProfit?: number;
  vault?: number;
  caymanBank?: number;
  company?: number;
  points?: number;
  networthTotal?: number;
  stockMarketValue?: number;
}
export function summarizeFinance(money: unknown, networth: unknown, observedAt = Date.now()): FinanceSummary {
  const moneyRoot = asRecord(money);
  const moneyData = asRecord(moneyRoot?.money) ?? moneyRoot;
  const networthRoot = asRecord(networth);
  const networthData = asRecord(networthRoot?.networth) ?? networthRoot;
  const city = asRecord(moneyData?.city_bank);
  const until = numeric(city?.until);
  return {
    wallet: numeric(moneyData?.wallet),
    bank: numeric(moneyData?.bank),
    cityBank: numeric(asRecord(moneyData?.city_bank)?.amount),
    cityBankInvested: numeric(asRecord(moneyData?.city_bank)?.invested) ?? numeric(asRecord(moneyData?.city_bank)?.invested_amount) ?? numeric(asRecord(moneyData?.city_bank)?.original_amount),
    cityBankTimeLeft: numeric(asRecord(moneyData?.city_bank)?.time_left) ?? (until === undefined ? undefined : Math.max(0, Math.ceil((until * 1000-observedAt)/1000))),
    cityBankRate: numeric(asRecord(moneyData?.city_bank)?.rate) ?? numeric(asRecord(moneyData?.city_bank)?.interest_rate) ?? numeric(asRecord(moneyData?.city_bank)?.bank_rate),
    cityBankProjectedProfit: numeric(city?.profit) ?? (() => { const bank=asRecord(moneyData?.city_bank); const amount=numeric(bank?.amount); const invested=numeric(bank?.invested)??numeric(bank?.invested_amount)??numeric(bank?.original_amount); return amount!==undefined&&invested!==undefined?amount-invested:undefined; })(),
    vault: numeric(moneyData?.vault),
    caymanBank: numeric(moneyData?.cayman_bank),
    company: numeric(moneyData?.company),
    points: numeric(moneyData?.points),
    networthTotal: numeric(networthData?.total),
    stockMarketValue: numeric(asRecord(networthData?.assets)?.stock_market) ?? numeric(networthData?.stockmarket)
  };
}
