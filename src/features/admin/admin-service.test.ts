import { describe, expect, it, beforeEach } from "vitest";
import {
  adminErrorMessage,
  listLocalAccountBalances,
  readLocalCoinBalance,
  writeLocalAccountBalance,
  writeLocalCoinBalance,
  WALLET_STORAGE_BASE,
  ACCOUNTS_STORAGE_KEY,
} from "./admin-service";
import {
  coinBonus,
  coinPriceCents,
  DEFAULT_SHOP_PRICING,
  euroPrice,
  sanitizeShopPricing,
} from "../arcade/coin-pricing";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe("shop pricing sanitization", () => {
  it("accepts valid pricing and rejects malformed values", () => {
    expect(
      sanitizeShopPricing({ pricePer100Cents: 249, bonusCoins: 300, bonusMinCoins: 5000 }),
    ).toEqual({ pricePer100Cents: 249, bonusCoins: 300, bonusMinCoins: 5000 });
    expect(sanitizeShopPricing(null)).toBeNull();
    expect(
      sanitizeShopPricing({ pricePer100Cents: 0, bonusCoins: 0, bonusMinCoins: 0 }),
    ).toBeNull();
    expect(
      sanitizeShopPricing({ pricePer100Cents: 199, bonusCoins: -5, bonusMinCoins: 0 }),
    ).toBeNull();
    expect(
      sanitizeShopPricing({ pricePer100Cents: 199, bonusCoins: 10, bonusMinCoins: 150 }),
    ).toBeNull();
  });

  it("applies custom pricing and keeps the default behaviour intact", () => {
    const custom = { pricePer100Cents: 250, bonusCoins: 200, bonusMinCoins: 5000 };
    expect(coinPriceCents(1000, custom)).toBe(2500);
    expect(euroPrice(1000, custom).replace(/\s/g, "")).toBe("25,00€");
    expect(coinBonus(1000, custom)).toBe(0);
    expect(coinBonus(5000, custom)).toBe(200);
    expect(coinBonus(10000, custom)).toBe(200);
    expect(coinBonus(10000, { pricePer100Cents: 199, bonusCoins: 0, bonusMinCoins: 0 })).toBe(0);
    expect(coinPriceCents(100)).toBe(199);
    expect(coinBonus(10000)).toBe(500);
    expect(DEFAULT_SHOP_PRICING).toEqual({
      pricePer100Cents: 199,
      bonusCoins: 500,
      bonusMinCoins: 10000,
    });
  });
});

describe("local wallet helpers", () => {
  it("reads and writes the active account balance with validation", () => {
    expect(readLocalCoinBalance()).toBe(0);
    expect(writeLocalCoinBalance(250)).toBe(true);
    expect(readLocalCoinBalance()).toBe(250);
    expect(localStorage.getItem(WALLET_STORAGE_BASE)).toBe("250");
    expect(writeLocalCoinBalance(-1)).toBe(false);
    expect(writeLocalCoinBalance(10_000_001)).toBe(false);
  });

  it("lists local accounts with their isolated balances", () => {
    localStorage.setItem(
      ACCOUNTS_STORAGE_KEY,
      JSON.stringify([
        { id: "acc-1", username: "alice", email: "alice@example.com" },
        { id: "acc-2", username: "bob", email: "bob@example.com" },
        { bad: true },
      ]),
    );
    localStorage.setItem(`${WALLET_STORAGE_BASE}:account:acc-1`, "1200");
    const rows = listLocalAccountBalances();
    expect(rows).toEqual([
      { id: "acc-1", username: "alice", email: "alice@example.com", balance: 1200 },
      { id: "acc-2", username: "bob", email: "bob@example.com", balance: null },
    ]);
    expect(writeLocalAccountBalance("acc-2", 75)).toBe(true);
    expect(localStorage.getItem(`${WALLET_STORAGE_BASE}:account:acc-2`)).toBe("75");
    expect(writeLocalAccountBalance("bad id!", 10)).toBe(false);
  });
});

describe("admin error messages", () => {
  it("maps database errors to readable Portuguese messages", () => {
    expect(adminErrorMessage(new Error("Apenas administradores podem alterar funções."))).toBe(
      "Apenas administradores podem alterar funções.",
    );
    expect(adminErrorMessage({ message: "permission denied for function" })).toBe(
      "Sem permissão para esta operação.",
    );
    expect(adminErrorMessage({ message: "JWT expired" })).toBe(
      "A sessão expirou. Inicia sessão novamente.",
    );
    expect(adminErrorMessage(null)).toContain("Não foi possível");
  });
});
