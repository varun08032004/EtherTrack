// Type declarations for pricing.js
declare module 'ethertrack-backend/services/pricing' {
  export function getEffectivePricePaise(plan: string, cycle: string, PLAN_CONFIG: any): Promise<number | null>;
  export function getEffectiveBuyerFeeBps(plan: string, cycle: string, PLAN_CONFIG: any): Promise<number>;
  export function getEffectiveSellerFeeBps(plan: string, cycle: string, PLAN_CONFIG: any): Promise<number>;
  export function getAllEffectivePrices(PLAN_CONFIG: any): Promise<any>;
  export function setPrice(plan: string, cycle: string, annualPaise: number, options?: any): Promise<any>;
  export function listPrices(): Promise<any[]>;
  export function clearPricingCache(): void;
}

// Type declarations for subscription.js
declare module 'ethertrack-backend/routes/subscription' {
  export const PLAN_CONFIG: {
    free: { label: string; badge: string; annual_paise: number; buyer_fee_bps: number; seller_fee_bps: number; gas_fee_bps: number; seats: number; trial_days: number };
    starter: { label: string; badge: string; annual_paise: number; buyer_fee_bps: number; seller_fee_bps: number; gas_fee_bps: number; seats: number; trial_days: number };
    growth: { label: string; badge: string; annual_paise: number; buyer_fee_bps: number; seller_fee_bps: number; gas_fee_bps: number; seats: number; trial_days: number };
    corporate: { label: string; badge: string; annual_paise: number; buyer_fee_bps: number; seller_fee_bps: number; gas_fee_bps: number; seats: number | null; trial_days: number };
  };
}