export const MIN_COINS = 100;
export const MAX_COINS = 10_000;
/** Highlighted fixed packages; custom purchases may use any 100-coin increment. */
export const COIN_PACKS = [100, 200, 500, 1_000, 2_500, 5_000, 10_000] as const;

export type ShopPricing = {
  /** Price in euro cents for every 100 coins. */
  pricePer100Cents: number;
  /** Extra coins granted on the top package. */
  bonusCoins: number;
  /** Minimum package size (in coins) that receives the bonus. */
  bonusMinCoins: number;
};

/** 100 coins cost €1.99; the 10,000-coin package receives 500 bonus coins. */
export const DEFAULT_SHOP_PRICING: ShopPricing = {
  pricePer100Cents: 199,
  bonusCoins: 500,
  bonusMinCoins: MAX_COINS,
};

/** Validates pricing coming from the admin panel or browser cache. */
export function sanitizeShopPricing(value: unknown): ShopPricing | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const candidate = value as Record<string, unknown>;
  const pricePer100Cents = Number(candidate["pricePer100Cents"]);
  const bonusCoins = Number(candidate["bonusCoins"] ?? 0);
  const bonusMinCoins = Number(candidate["bonusMinCoins"] ?? MAX_COINS);
  const validPrice =
    Number.isSafeInteger(pricePer100Cents) && pricePer100Cents >= 1 && pricePer100Cents <= 100_000;
  const validBonus = Number.isSafeInteger(bonusCoins) && bonusCoins >= 0 && bonusCoins <= 100_000;
  const validThreshold = isValidCoinPack(bonusMinCoins) || bonusMinCoins === 0;
  if (!validPrice || !validBonus || !validThreshold) return null;
  return { pricePer100Cents, bonusCoins, bonusMinCoins };
}

export function isValidCoinPack(coins: number): boolean {
  return (
    Number.isSafeInteger(coins) && coins >= MIN_COINS && coins <= MAX_COINS && coins % 100 === 0
  );
}

/** 100 coins cost €1.99 by default; every additional 100 coins add €1.99. */
export function coinPriceCents(coins: number, pricing: ShopPricing = DEFAULT_SHOP_PRICING): number {
  if (!isValidCoinPack(coins)) throw new RangeError("Quantidade de moedas inválida.");
  return Math.round((coins / 100) * pricing.pricePer100Cents);
}

/** Only the 10,000-coin package receives the 5% bonus by default. */
export function coinBonus(coins: number, pricing: ShopPricing = DEFAULT_SHOP_PRICING): number {
  if (pricing.bonusCoins <= 0) return 0;
  return pricing.bonusMinCoins === 0 || coins >= pricing.bonusMinCoins ? pricing.bonusCoins : 0;
}

export function euroPrice(coins: number, pricing: ShopPricing = DEFAULT_SHOP_PRICING): string {
  return new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" }).format(
    coinPriceCents(coins, pricing) / 100,
  );
}
