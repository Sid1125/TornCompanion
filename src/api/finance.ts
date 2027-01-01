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
  vault?: number;
  caymanBank?: number;
  company?: number;
  points?: number;
  networthTotal?: number;
  stockMarketValue?: number;
}
export function summarizeFinance(money: unknown, networth: unknown): FinanceSummary {
  const moneyRoot = asRecord(money);
  const moneyData = asRecord(moneyRoot?.money) ?? moneyRoot;
  const networthRoot = asRecord(networth);
  const networthData = asRecord(networthRoot?.networth) ?? networthRoot;
  return {
    wallet: numeric(moneyData?.wallet),
    bank: numeric(moneyData?.bank),
    cityBank: numeric(asRecord(moneyData?.city_bank)?.amount),
    vault: numeric(moneyData?.vault),
    caymanBank: numeric(moneyData?.cayman_bank),
    company: numeric(moneyData?.company),
    points: numeric(moneyData?.points),
    networthTotal: numeric(networthData?.total),
    stockMarketValue: numeric(networthData?.stockmarket)
  };
}
