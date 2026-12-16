import React from "react";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { getRouter } from "../../router";
import { defaults, STORAGE_KEY } from "./store";
import { accountKey } from "./account-storage";
import { seedAccountSession } from "../../test/account-session";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  seedAccountSession();
  Element.prototype.scrollIntoView = vi.fn();
  const state = structuredClone(defaults);
  state.profile = { ...state.profile, name: "Player One", handle: "playerone" };
  state.followers = ["Friend"];
  localStorage.setItem(accountKey(STORAGE_KEY), JSON.stringify(state));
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
const saved = () => JSON.parse(localStorage.getItem(accountKey(STORAGE_KEY)) ?? "{}");

it("shows Friends after following back, keeps it on Cancel, and removes the follow only on confirmation", async () => {
  const router = await open("/perfil?user=name%3AFriend");
  await screen.findByRole("heading", { name: "@friend", level: 1 });
  fireEvent.click(screen.getByRole("button", { name: "Seguir de volta Friend" }));
  const friends = await screen.findByRole("button", { name: "Deixar de seguir Friend" });
  expect(friends).toHaveTextContent("Amigos");
  expect(screen.getByLabelText("Seguidores: 1")).toBeInTheDocument();

  fireEvent.click(friends);
  expect(screen.getByRole("heading", { name: "Deixar de seguir Friend?" })).toBeInTheDocument();
  expect(screen.getByText(/Tens a certeza que queres deixar de seguir Friend/)).toBeInTheDocument();
  const cancel = screen.getByRole("button", { name: "Cancelar" });
  expect(cancel).toHaveClass("bg-destructive");
  expect(saved().followed).toEqual(["Friend"]);
  fireEvent.click(cancel);
  expect(screen.getByRole("button", { name: "Deixar de seguir Friend" })).toHaveTextContent(
    "Amigos",
  );
  expect(saved().followed).toEqual(["Friend"]);

  fireEvent.click(screen.getByRole("button", { name: "Deixar de seguir Friend" }));
  fireEvent.click(screen.getByRole("button", { name: "Deixar de seguir" }));
  await waitFor(() => expect(saved().followed).toEqual([]));
  expect(saved().followers).toEqual(["Friend"]);
  expect(screen.getByRole("button", { name: "Seguir de volta Friend" })).toBeInTheDocument();
  await router.navigate({ to: "/perfil", search: { user: undefined } });
  expect(await screen.findByLabelText("Seguindo: 0")).toBeInTheDocument();
  expect(screen.getByLabelText("Seguidores: 1")).toBeInTheDocument();
});

it("explains that notifications and cross-user delivery need server infrastructure", async () => {
  await open("/");
  fireEvent.click(await screen.findByRole("button", { name: "Notificações" }));
  expect(
    await screen.findByRole("heading", { name: "Notificações indisponíveis" }),
  ).toBeInTheDocument();
  expect(screen.getByText(/requer backend e sincronização entre contas/i)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});
