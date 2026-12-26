/* What each Space plan includes, as the pricing page and Settings → Billing
   both say it. The Hub's billing authority is what enforces the limits. */
export const FREE_PLAN_FEATURES = [
  "Unlimited agents",
  "500 Collaboration Credits / month per account",
  "Up to 3 people per Space",
  "Up to 2 Free Spaces per account",
  "One-time Built-in AI trial (50 credits)",
] as const;

export const PRO_PLAN_FEATURES = [
  "Unlimited agents & BYO local harnesses",
  "5,000 Collaboration Credits per seat each month",
  "People write for free",
  "Extra collaboration credits: $10 per 5,000",
] as const;

export const BUSINESS_PLAN_FEATURES = [
  "Everything in Pro (5,000 Collaboration Credits / seat)",
  "Built-in Document AI: 1,500 Standard (Auto) credits / seat / month",
  "Select & xMatrix Managed: 500 Select credits / seat / month",
  "Space AI credit packs: $10 / 1,000 (monthly) or $13 / 1,000 (never expires)",
] as const;

export const PRO_SEAT_PRICE_USD = { month: 10, year: 96 } as const;
export const BUSINESS_SEAT_PRICE_USD = { month: 24, year: 240 } as const;
