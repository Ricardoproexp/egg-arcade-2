import { seedAccountSession } from "../../test/account-session";
import { accountKey, ACCOUNT_SESSION } from "./account-storage";
import React from "react";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { getRouter } from "../../router";
vi.mock("./livekit-viewer", () => ({ LiveKitViewer: () => null }));
const streamId = "00000000-0000-4000-8000-000000000010";
const streamRecord = {
  id: streamId,
  room_name: "sala-craft",
  creator_name: "CraftPedro",
  title: "A construir em direto",
  game: "Minecraft",
  source: "camera",
  started_at: null,
};
vi.mock("./live-service", () => ({
  listLiveStreams: vi.fn(async () => [streamRecord]),
  requestLiveViewerToken: vi.fn(async () => ({
    serverUrl: "https://example.invalid",
    roomName: "sala-craft",
    token: "token",
  })),
}));
beforeEach(() => {
  localStorage.clear();
  seedAccountSession();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);
async function open(path: string) {
  const router = getRouter();
  router.update({
    context: router.options.context,
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  return router;
}
it("loads a direct live URL, sends a chat message, awards local popularity and returns to the list", async () => {
  const router = await open(`/ao-vivo?live=${streamId}`);
  expect(await screen.findByRole("heading", { name: "CraftPedro", level: 1 })).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "Mensagem na live" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Moeda: saldo insuficiente" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Ocultar informações da live" }));
  expect(screen.getByRole("button", { name: "Mostrar informações da live" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  expect(screen.queryByRole("heading", { name: "CraftPedro", level: 1 })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Mostrar informações da live" }));
  expect(screen.getByRole("heading", { name: "CraftPedro", level: 1 })).toBeInTheDocument();
  fireEvent.change(screen.getByRole("textbox", { name: "Mensagem na live" }), {
    target: { value: "Olá comunidade" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem na live" }));
  expect(screen.getByText("Olá comunidade")).toBeInTheDocument();
  await waitFor(() =>
    expect(
      JSON.parse(localStorage.getItem(accountKey("omlet-live-popularity-v1")) ?? "{}")[streamId],
    ).toBe(1),
  );
  fireEvent.click(screen.getByRole("link", { name: "Voltar" }));
  await waitFor(() => expect(router.state.location.search).toEqual({}));
  const card = await screen.findByRole("button", { name: /Ver live de CraftPedro:/ });
  fireEvent.click(card);
  await waitFor(() => expect(router.state.location.search).toEqual({ live: streamId }));
  expect(await screen.findByRole("heading", { name: "CraftPedro", level: 1 })).toBeInTheDocument();
}, 30000);
it("handles an unknown live without breaking navigation", async () => {
  await open("/ao-vivo?live=missing");
  expect(await screen.findByRole("heading", { name: "Live não encontrada" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Voltar" })).toBeInTheDocument();
}, 30000);
