import { seedAccountSession } from "../../test/account-session";
import { accountKey, ACCOUNT_SESSION } from "./account-storage";
import React from "react";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { getRouter } from "../../router";
import { defaults, STORAGE_KEY } from "./store";
vi.mock("./livekit-viewer", () => ({ LiveKitViewer: () => null }));
const streamId = "00000000-0000-4000-8000-000000000030";
vi.mock("./live-service", () => ({
  listLiveStreams: vi.fn(async () => [
    {
      id: streamId,
      room_name: "sala-bia",
      creator_name: "BiaCraft",
      title: "Live da Bia",
      game: "Roblox",
      source: "camera",
      started_at: null,
    },
  ]),
  requestLiveViewerToken: vi.fn(async () => ({
    serverUrl: "https://example.invalid",
    roomName: "sala-bia",
    token: "token",
  })),
}));
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  seedAccountSession();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);
it("follows and sends from a live chat profile preview while retaining the live and conversation", async () => {
  const state = structuredClone(defaults);
  state.messages[streamId] = [{ id: "visitor", author: "Nina", own: false, text: "Olá live" }];
  localStorage.setItem(accountKey(STORAGE_KEY), JSON.stringify(state));
  const router = getRouter();
  router.update({
    context: router.options.context,
    history: createMemoryHistory({ initialEntries: [`/ao-vivo?live=${streamId}`] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  fireEvent.click(await screen.findByRole("button", { name: "Prévia do perfil de Nina" }));
  const dialog = within(screen.getByRole("dialog"));
  fireEvent.click(dialog.getByRole("button", { name: "Seguir Nina" }));
  expect(dialog.getByRole("button", { name: "Deixar de seguir Nina" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  fireEvent.click(dialog.getByRole("button", { name: "Mensagem" }));
  fireEvent.change(dialog.getByRole("textbox", { name: "Mensagem para Nina" }), {
    target: { value: "Vamos jogar?" },
  });
  fireEvent.click(dialog.getByRole("button", { name: "Enviar mensagem" }));
  expect(dialog.getByRole("status")).toHaveTextContent("Mensagem guardada");
  expect(router.state.location.href).toBe(`/ao-vivo?live=${streamId}`);
  await waitFor(() =>
    expect(
      JSON.parse(localStorage.getItem(accountKey(STORAGE_KEY))!)
        .conversations.find((t: { name: string }) => t.name === "Nina")
        .messages.at(-1).text,
    ).toBe("Vamos jogar?"),
  );
  fireEvent.click(dialog.getByRole("link", { name: "Ver perfil completo" }));
  expect(await screen.findByRole("heading", { name: "@nina", level: 1 })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Mensagem" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/chat"));
  expect(await screen.findByRole("textbox", { name: "Mensagem" })).toBeInTheDocument();
  fireEvent.change(screen.getByRole("textbox", { name: "Mensagem" }), {
    target: { value: "Até já" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
  await waitFor(() =>
    expect(document.querySelector(".conversation-messages")).toHaveTextContent("Até já"),
  );
  await waitFor(() => {
    const threads = JSON.parse(localStorage.getItem(accountKey(STORAGE_KEY))!).conversations.filter(
      (t: { name: string }) => t.name === "Nina",
    );
    expect(threads).toHaveLength(1);
    expect(threads[0].messages.slice(-2).map((m: { text: string }) => m.text)).toEqual([
      "Vamos jogar?",
      "Até já",
    ]);
  });
}, 30000);
