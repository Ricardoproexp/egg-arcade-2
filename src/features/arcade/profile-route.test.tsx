import { seedAccountSession } from "../../test/account-session";
import { accountKey, ACCOUNT_SESSION } from "./account-storage";
import React from "react";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { getRouter } from "../../router";
vi.mock("./livekit-viewer", () => ({ LiveKitViewer: () => null }));
const streamRecord = {
  id: "00000000-0000-4000-8000-000000000020",
  room_name: "sala-luna",
  creator_name: "Luna Plays",
  title: "Mythic esta noite",
  game: "Mobile Legends",
  source: "camera",
  started_at: null,
};
vi.mock("./live-service", () => ({
  listLiveStreams: vi.fn(async () => [streamRecord]),
  requestLiveViewerToken: vi.fn(async () => ({
    serverUrl: "https://example.invalid",
    roomName: "sala-luna",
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
it("opens the creator profile from a live avatar without exposing local wallet or editor", async () => {
  const router = await open(`/ao-vivo?live=${streamRecord.id}`);
  fireEvent.click(await screen.findByRole("link", { name: "Ver perfil de Luna Plays" }));
  await waitFor(() => expect(router.state.location.search).toEqual({ user: "name:Luna Plays" }));
  expect(await screen.findByRole("heading", { name: "@lunaplays", level: 1 })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Editar perfil" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Carteira" })).not.toBeInTheDocument();
  const container = document.body;
  expect(container.querySelector("button a, a a")).toBeNull();
  fireEvent.click(screen.getByRole("link", { name: "O meu perfil" }));
  expect(await screen.findByRole("heading", { name: "@playerone", level: 1 })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Carteira" })).toBeInTheDocument();
}, 30000);
it("keeps card identity links separate from the watch action and resolves unknown contacts", async () => {
  const router = await open("/ao-vivo");
  const card = (await screen.findByRole("button", { name: /Ver live de Luna Plays:/ })).closest(
    "article",
  )!;
  const href = card.querySelector("a")?.getAttribute("href") ?? "";
  expect(href.startsWith("/perfil?user=")).toBe(true);
  expect(decodeURIComponent(href.replace(/\+/g, " "))).toContain("name:Luna Plays");
  expect(document.body.querySelector("button a, a a")).toBeNull();
  await router.navigate({ to: "/perfil", search: { user: "name:Outro jogador" } });
  expect(
    await screen.findByRole("heading", { name: "@outrojogador", level: 1 }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Editar perfil" })).not.toBeInTheDocument();
}, 30000);
