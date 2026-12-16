import React from "react";
import { it, expect, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, within, waitFor } from "@testing-library/react";
import {
  COIN_PACKS,
  coinBonus,
  coinPriceCents,
  euroPrice,
  isValidCoinPack,
  ShopPage,
} from "./shop-page";
vi.mock("./back-link", () => ({
  BackLink: ({ children, className }: { children?: React.ReactNode; className?: string }) => (
    <a className={className} href="/">
      {children}
    </a>
  ),
}));

afterEach(cleanup);

it("prices every package at €1.99 per 100 coins and applies the 5% bonus only to 10,000", () => {
  expect(COIN_PACKS).toEqual([100, 200, 500, 1000, 2500, 5000, 10000]);
  expect(coinPriceCents(100)).toBe(199);
  expect(coinPriceCents(200)).toBe(398);
  expect(coinPriceCents(10000)).toBe(19900);
  expect(euroPrice(100).replace(/\s/g, "")).toBe("1,99€");
  expect(euroPrice(200).replace(/\s/g, "")).toBe("3,98€");
  expect(euroPrice(10000).replace(/\s/g, "")).toBe("199,00€");
  expect(coinBonus(100)).toBe(0);
  expect(coinBonus(200)).toBe(0);
  expect(coinBonus(9999)).toBe(0);
  expect(coinBonus(10000)).toBe(500);
  expect(isValidCoinPack(100)).toBe(true);
  expect(isValidCoinPack(9900)).toBe(true);
  expect(isValidCoinPack(99)).toBe(false);
  expect(isValidCoinPack(150)).toBe(false);
  expect(isValidCoinPack(10100)).toBe(false);
});

it("shows the exact 10,000-coin bonus and transparently states payment availability", async () => {
  const onBuy = vi.fn(async () => ({
    ok: true,
    message: "Saldo local atualizado: 10 500 moedas adicionadas.",
  }));
  render(<ShopPage balance={0} onBuy={onBuy} />);
  const packs = within(screen.getByRole("group", { name: "Pacotes de moedas" }));
  expect(packs.getAllByRole("button")).toHaveLength(7);
  fireEvent.click(packs.getAllByRole("button").at(-1)!);
  expect(screen.getByRole("region", { name: "Resumo do pacote selecionado" })).toHaveTextContent(
    "199,00",
  );
  expect(screen.getByText("+ 500 de bónus")).toBeInTheDocument();
  expect(screen.getByText(/Pagamentos indisponíveis/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Rever carregamento/ }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar carregamento local" }));
  await waitFor(() => expect(onBuy).toHaveBeenCalledWith(10000));
  expect(await screen.findByRole("status")).toHaveTextContent("10 500 moedas adicionadas");
});

it("rejects invalid custom quantities and keeps the selected package unchanged", () => {
  render(<ShopPage balance={0} onBuy={vi.fn(async () => ({ ok: true, message: "ok" }))} />);
  fireEvent.change(screen.getByLabelText("Quantidade personalizada de moedas"), {
    target: { value: "150" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));
  expect(screen.getByRole("alert")).toHaveTextContent("múltiplos de 100");
  expect(screen.getByRole("region", { name: "Resumo do pacote selecionado" })).toHaveTextContent(
    "100",
  );
});
