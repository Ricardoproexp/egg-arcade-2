export const MIN_COINS = 100;
export const MAX_COINS = 10_000;
/** Highlighted fixed packages; custom purchases may use any 100-coin increment. */
export const COIN_PACKS = [100, 200, 500, 1_000, 2_500, 5_000, 10_000] as const;

export function isValidCoinPack(coins: number): boolean {
  return Number.isSafeInteger(coins) && coins >= MIN_COINS && coins <= MAX_COINS && coins % 100 === 0;
}

/** 100 coins cost €1.99; every additional 100 coins add €1.99. */
export function coinPriceCents(coins: number): number {
  if (!isValidCoinPack(coins)) throw new RangeError('Quantidade de moedas inválida.');
  return (coins / 100) * 199;
}

/** Only the 10,000-coin package receives the 5% bonus. */
export function coinBonus(coins: number): number {
  return coins === MAX_COINS ? 500 : 0;
}

export function euroPrice(coins: number): string {
  return new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(coinPriceCents(coins) / 100);
}
