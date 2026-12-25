// Mock for ../../services/pricing.js
export function getEffectiveBuyerFeeBps(plan: string, cycle: string, PLAN_CONFIG: any): Promise<number>;
export function getEffectiveSellerFeeBps(plan: string, cycle: string, PLAN_CONFIG: any): Promise<number>;
export function getEffectivePricePaise(plan: string, cycle: string, PLAN_CONFIG: any): Promise<number | null>;
export function getAllEffectivePrices(PLAN_CONFIG: any): Promise<any>;
export function setPrice(plan: string, cycle: string, annualPaise: number, options?: any): Promise<any>;
export function listPrices(): Promise<any[]>;
export function clearPricingCache(): void;