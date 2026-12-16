import { accountKey } from "./account-storage";
import { useEffect, useRef, useState } from "react";
import { coinBonus, isValidCoinPack } from "./coin-pricing";
import { useShopPricing } from "./shop-settings";
import { UUID } from "./popularity";
export const GIFTS = [
  { id: "coin", name: "Moeda", icon: "🪙", cost: 1 },
  { id: "heart", name: "Coração", icon: "🧡", cost: 5 },
  { id: "rose", name: "Rosa", icon: "🌹", cost: 10 },
  { id: "star", name: "Estrela", icon: "🌟", cost: 25 },
  { id: "game", name: "Comando", icon: "🎮", cost: 50 },
  { id: "rocket", name: "Foguetão", icon: "🚀", cost: 100 },
  { id: "crown", name: "Coroa", icon: "👑", cost: 500 },
  { id: "galaxy", name: "Galáxia", icon: "🌌", cost: 1000 },
] as const;
export type Gift = (typeof GIFTS)[number];
export type GiftResult = { ok: boolean; message: string };
export type Wallet = {
  balance: number;
  popularity: Record<string, number>;
  diamonds: Record<string, number>;
};
export const diamondValue = (diamonds: number) =>
  new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" }).format(diamonds / 100);
export const WALLET_KEY = "omlet-gift-wallet-v1";
export function readWallet(raw: string | null): Wallet {
  if (raw === null) return { balance: 0, popularity: {}, diamonds: {} };
  const value = JSON.parse(raw);
  if (
    !value ||
    !Number.isSafeInteger(value.balance) ||
    value.balance < 0 ||
    !value.popularity ||
    typeof value.popularity !== "object" ||
    Array.isArray(value.popularity) ||
    !Object.entries(value.popularity).every(
      ([id, n]) =>
        (/^s[0-4]$/.test(id) || UUID.test(id)) && Number.isSafeInteger(n) && Number(n) >= 0,
    )
  )
    throw new Error("Saldo inválido");
  // Older wallet popularity records contain gift points only (10 per spent coin).
  const diamonds =
    value.diamonds === undefined
      ? Object.fromEntries(
          Object.entries(value.popularity).map(([id, points]) => [
            id,
            Math.floor(Number(points) / 10),
          ]),
        )
      : value.diamonds;
  if (
    !diamonds ||
    typeof diamonds !== "object" ||
    Array.isArray(diamonds) ||
    !Object.entries(diamonds).every(
      ([id, n]) =>
        (/^s[0-4]$/.test(id) || UUID.test(id) || id === "me") &&
        Number.isSafeInteger(n) &&
        Number(n) >= 0,
    )
  )
    throw new Error("Diamantes inválidos");
  return { balance: value.balance, popularity: value.popularity, diamonds };
}
export function spendGift(wallet: Wallet, streamId: string, giftId: string): Wallet | null {
  const gift = GIFTS.find((g) => g.id === giftId);
  if (!gift || !(/^s[0-4]$/.test(streamId) || UUID.test(streamId)) || wallet.balance < gift.cost)
    return null;
  if ((wallet.diamonds[streamId] ?? 0) > Number.MAX_SAFE_INTEGER - gift.cost) return null;
  return {
    balance: wallet.balance - gift.cost,
    diamonds: { ...wallet.diamonds, [streamId]: (wallet.diamonds[streamId] ?? 0) + gift.cost },
    popularity: {
      ...wallet.popularity,
      [streamId]: Math.min(
        Number.MAX_SAFE_INTEGER,
        (wallet.popularity[streamId] ?? 0) + gift.cost * 10,
      ),
    },
  };
}
export function useGiftWallet() {
  const storageKey = () => accountKey("egg-account-coins-v1");
  const readBalance = () => {
    try {
      const value = JSON.parse(localStorage.getItem(storageKey()) ?? "0");
      return Number.isSafeInteger(value) && value >= 0 ? value : 0;
    } catch {
      return 0;
    }
  };
  const pricing = useShopPricing();
  const pricingRef = useRef(pricing);
  pricingRef.current = pricing;
  const [balance, setBalance] = useState(readBalance);
  const balanceRef = useRef(balance);
  balanceRef.current = balance;
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey()) {
        const next = readBalance();
        balanceRef.current = next;
        setBalance(next);
      }
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  const unavailable = async (): Promise<GiftResult> => ({
    ok: false,
    message: "Os presentes e a carteira de criadores ainda não estão disponíveis.",
  });
  async function buyLocalCoins(coins: number): Promise<GiftResult> {
    if (!isValidCoinPack(coins))
      return { ok: false, message: "Escolhe um pacote válido entre 100 e 10 000 moedas." };
    const total = coins + coinBonus(coins, pricingRef.current),
      next = balanceRef.current + total;
    if (!Number.isSafeInteger(next)) return { ok: false, message: "O saldo máximo foi atingido." };
    try {
      localStorage.setItem(storageKey(), JSON.stringify(next));
      balanceRef.current = next;
      setBalance(next);
      return {
        ok: true,
        message: `Saldo local atualizado: ${total.toLocaleString("pt-PT")} moedas adicionadas. Nenhuma cobrança foi efetuada.`,
      };
    } catch {
      return {
        ok: false,
        message: "Não foi possível guardar o carregamento. Nenhuma moeda foi adicionada.",
      };
    }
  }
  return {
    balance,
    popularity: {} as Record<string, number>,
    diamonds: {} as Record<string, number>,
    sendGift: async (_streamId: string, _giftId: string) => unavailable(),
    buyLocalCoins,
  };
}
