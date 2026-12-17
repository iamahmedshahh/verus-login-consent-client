export interface NetworkFee {
  currency: string;
  name: string;
  amount: string;
}

export interface NetworkFeeSummary {
  fees: NetworkFee[] | null;
  label: string;
}
