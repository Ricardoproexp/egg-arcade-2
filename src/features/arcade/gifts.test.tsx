import { seedAccountSession } from "../../test/account-session";
import { accountKey } from "./account-storage";
import React from "react";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor,
  within,
  renderHook,
  act,
} from "@testing-library/react";
import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { getRouter } from "../../router";
import { readWallet, spendGift, useGiftWallet, diamondValue } from "./gifts";
vi.mock("./livekit-viewer", () => ({ LiveKitViewer: () => null }));
const streamId = "00000000-0000-4000-8000-000000000001";
vi.mock("./live-service", () => ({
  listLiveStreams: vi.fn(async () => [
    {
      id: streamId,
      room_name: "sala-1",
      creator_name: "Rita Plays",
      title: "Ranked em direto",
      game: "Minecraft",
      source: "camera",
      started_at: null,
    },
  ]),
  requestLiveViewerToken: vi.fn(async () => ({
    serverUrl: "https://example.invalid",
    roomName: "sala-1",
    token: "token",
  })),
}));
beforeEach(() => {
  localStorage.clear();
  seedAccountSession();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);
async function open() {
  const router = getRouter();
  router.update({
    context: router.options.context,
    history: createMemoryHistory({ initialEntries: [`/ao-vivo?live=${streamId}`] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  return router;
}
it("validates persisted wallets and rejects negative or malformed balances", () => {
  expect(readWallet(null)).toEqual({ balance: 0, popularity: {}, diamonds: {} });
  expect(() => readWallet('{"balance":-1,"popularity":{}}')).toThrow();
  expect(() => readWallet('{"balance":1.5,"popularity":{}}')).toThrow();
  expect(() => readWallet('{"balance":10,"popularity":{"fake":5}}')).toThrow();
});
it("deducts gift costs and awards popularity without negative balances", () => {
  const wallet = { balance: 15, popularity: {}, diamonds: {} };
  const spent = spendGift(wallet, "s0", "heart")!;
  expect(spent).toEqual({ balance: 10, popularity: { s0: 50 }, diamonds: { s0: 5 } });
  expect(spendGift(spent, "s0", "star")).toBeNull();
  expect(spendGift(wallet, "s0", "fake")).toBeNull();
  expect(spendGift(wallet, "missing", "coin")).toBeNull();
  expect(spendGift({ ...wallet, balance: 0 }, "s0", "coin")).toBeNull();
});
it("accepts the UUID identifiers used by Supabase live streams", () => {
  const spent = spendGift({ balance: 5, popularity: {}, diamonds: {} }, streamId, "heart")!;
  expect(spent).toEqual({
    balance: 0,
    popularity: { [streamId]: 50 },
    diamonds: { [streamId]: 5 },
  });
  expect(readWallet(JSON.stringify(spent)).diamonds[streamId]).toBe(5);
});
it("migrates previous gifts to streamer diamonds once and values them at one cent each", () => {
  const legacy = readWallet(JSON.stringify({ balance: 0, popularity: { s0: 50, s3: 50 } }));
  expect(legacy.diamonds).toEqual({ s0: 5, s3: 5 });
  expect(readWallet(JSON.stringify(legacy)).diamonds).toEqual(legacy.diamonds);
  expect(diamondValue(1).replace(/\s/g, "")).toBe("0,01€");
  expect(diamondValue(10000).replace(/\s/g, "")).toBe("100,00€");
});
it("credits diamonds only to the recipient and never to the sender", () => {
  const next = spendGift({ balance: 20, popularity: {}, diamonds: {} }, "s3", "rose")!;
  expect(next.diamonds["s3"]).toBe(10);
  expect(next.diamonds["me"] ?? 0).toBe(0);
  expect(readWallet(JSON.stringify(next)).diamonds["s3"]).toBe(10);
});
it("starts with an empty local coin balance and reports the catalogue as not yet sendable", async () => {
  const { result } = renderHook(() => useGiftWallet());
  expect(result.current.balance).toBe(0);
  await act(async () => {
    expect(await result.current.sendGift(streamId, "coin")).toEqual({
      ok: false,
      message: "Os presentes e a carteira de criadores ainda não estão disponíveis.",
    });
  });
});
it("shows the gift catalogue and keeps sending disabled with an empty balance", async () => {
  await open();
  const quick = await screen.findByRole("button", { name: "Moeda: saldo insuficiente" });
  expect(quick).toBeDisabled();
  expect(quick).not.toHaveTextContent("0");
  expect(quick).toHaveTextContent("🪙");
  fireEvent.click(screen.getByRole("button", { name: "Abrir presentes" }));
  const dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByText("O envio de presentes ainda não está disponível.")).toBeInTheDocument();
  fireEvent.click(dialog.getByRole("button", { name: "Rosa, 10 moedas" }));
  expect(dialog.getByRole("button", { name: "Enviar · 10 moedas" })).toBeDisabled();
  expect(dialog.getByText(/Saldo insuficiente para este presente/)).toBeInTheDocument();
  expect(localStorage.getItem(accountKey("omlet-gift-wallet-v1"))).toBeNull();
});
it("shares the local coin balance across live pages without debiting unavailable gifts", async () => {
  localStorage.setItem(accountKey("egg-account-coins-v1"), JSON.stringify(10));
  const router = await open();
  const quick = await screen.findByRole("button", { name: "Enviar 1 moeda. Saldo: 10 moedas" });
  expect(quick).toBeEnabled();
  fireEvent.click(quick);
  expect(await screen.findByRole("status")).toHaveTextContent("ainda não estão disponíveis");
  expect(screen.getByRole("button", { name: "Enviar 1 moeda. Saldo: 10 moedas" })).toBeEnabled();
  expect(localStorage.getItem(accountKey("egg-account-coins-v1"))).toBe("10");
  const secondId = "00000000-0000-4000-8000-000000000002";
  await router.navigate({ to: "/ao-vivo", search: { live: secondId } });
  await waitFor(() => expect(router.state.location.search).toEqual({ live: secondId }));
});
