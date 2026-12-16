import { seedAccountSession } from "../../test/account-session";
import { accountKey } from "./account-storage";
import React from "react";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { getRouter } from "../../router";
import { STORAGE_KEY, defaults, type State } from "./store";
import { ACCOUNTS_KEY, readAccounts } from "./accounts";
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  seedAccountSession();
  Element.prototype.scrollIntoView = vi.fn();
  // A second local account so other people exist on this browser.
  const accounts = JSON.parse(localStorage.getItem(ACCOUNTS_KEY)!) as Record<string, unknown>[];
  localStorage.setItem(
    ACCOUNTS_KEY,
    JSON.stringify([
      ...accounts,
      { ...accounts[0], id: "luna", username: "lunaplays", email: "luna@example.com" },
      { ...accounts[0], id: "craft", username: "craftpedro", email: "craft@example.com" },
    ]),
  );
  localStorage.setItem(
    `${STORAGE_KEY}:account:craft`,
    JSON.stringify({
      ...structuredClone(defaults),
      profile: {
        name: "CraftPedro",
        handle: "craftpedro",
        bio: "Construtor de mundos",
        game: "Minecraft",
      },
      followed: ["playerone"],
      followers: [],
    }),
  );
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
it("updates both sides of following, persists on reload and reverses when unfollowed", async () => {
  const router = await open("/perfil?user=account%3Aluna");
  expect(await screen.findByLabelText("Seguidores: 0")).toBeInTheDocument();
  const profile = document.querySelector(".user-profile-page")! as HTMLElement;
  fireEvent.click(within(profile).getAllByRole("button", { name: "Seguir lunaplays" })[0]!);
  expect(within(profile).getByLabelText("Seguidores: 1")).toBeInTheDocument();
  await waitFor(() => expect(saved().followed).toContain("lunaplays"));
  await router.navigate({ to: "/perfil", search: { user: undefined } });
  expect(await screen.findByLabelText("Seguindo: 1")).toBeInTheDocument();
  cleanup();
  await open("/perfil?user=account%3Aluna");
  expect(await screen.findByLabelText("Seguidores: 1")).toBeInTheDocument();
  fireEvent.click(
    within(document.querySelector(".user-profile-page")! as HTMLElement).getAllByRole("button", {
      name: "Deixar de seguir lunaplays",
    })[0]!,
  );
  fireEvent.click(
    within(await screen.findByRole("dialog")).getByRole("button", { name: "Deixar de seguir" }),
  );
  expect(await screen.findByLabelText("Seguidores: 0")).toBeInTheDocument();
  await waitFor(() => expect(saved().followed).not.toContain("lunaplays"));
}, 30000);
it("toggles likes and bookmarks, posts a comment, and closes the dialog when its author is opened", async () => {
  const state = structuredClone(defaults);
  state.posts = [
    {
      id: "post-1",
      author: "CraftPedro",
      handle: "craftpedro",
      game: "Minecraft",
      text: "A minha base está pronta!",
      likes: 128,
      time: "há 5 min",
    },
  ];
  localStorage.setItem(accountKey(STORAGE_KEY), JSON.stringify(state));
  await open("/");
  const like = await screen.findByRole("button", { name: "Gostar da publicação de CraftPedro" });
  fireEvent.click(like);
  expect(like).toHaveAttribute("aria-pressed", "true");
  expect(like).toHaveTextContent("129");
  fireEvent.click(like);
  expect(like).toHaveTextContent("128");
  const bookmark = screen.getByRole("button", { name: "Guardar publicação de CraftPedro" });
  fireEvent.click(bookmark);
  expect(bookmark).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(screen.getByRole("button", { name: "Comentar publicação de CraftPedro" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Comentário" }), {
    target: { value: "Teste de comentário" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Enviar comentário" }));
  const dialog = screen.getByRole("dialog");
  expect(within(dialog).getByText("Teste de comentário")).toBeInTheDocument();
  await waitFor(() => expect(saved().comments["post-1"].at(-1).text).toBe("Teste de comentário"));
  fireEvent.click(within(dialog).getByRole("link", { name: "Player One" }));
  expect(await screen.findByRole("heading", { name: "@playerone", level: 1 })).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Guardados" }));
  expect(screen.getByText(/A minha base está pronta/)).toBeInTheDocument();
}, 30000);
it("publishes a local post, updates its count, and keeps the renamed author linked to the own profile", async () => {
  const router = await open("/");
  fireEvent.click(await screen.findByRole("button", { name: /^Criar$/ }));
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /Publicar/ }));
  fireEvent.change(screen.getByRole("textbox", { name: "O que queres partilhar?" }), {
    target: { value: "A minha aventura de teste" },
  });
  fireEvent.click(screen.getByRole("button", { name: /^Publicar$/ }));
  expect(await screen.findByText("A minha aventura de teste")).toBeInTheDocument();
  await router.navigate({ to: "/perfil", search: { user: undefined } });
  expect(await screen.findByLabelText("Postagens: 1")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Editar foto e perfil" }));
  const dialog = within(screen.getByRole("dialog"));
  fireEvent.change(dialog.getByRole("textbox", { name: "Nome de utilizador" }), {
    target: { value: "ricardo_teste" },
  });
  fireEvent.click(dialog.getByRole("button", { name: "Guardar perfil" }));
  expect(
    await screen.findByRole("heading", { name: "@ricardo_teste", level: 1 }),
  ).toBeInTheDocument();
  const post = document.querySelector(".post")! as HTMLElement;
  expect(within(post).getByRole("link", { name: "ricardo_teste" })).toHaveAttribute(
    "href",
    "/perfil",
  );
  await waitFor(() => expect(saved().profile.handle).toBe("ricardo_teste"));
}, 30000);
it("joins and leaves a community and keeps chat channels in sync", async () => {
  const router = await open("/comunidades");
  await screen.findByRole("heading", { name: "Comunidades", level: 1 });
  fireEvent.click(screen.getByRole("button", { name: "Criar comunidade" }));
  const dialog = within(screen.getByRole("dialog"));
  fireEvent.change(dialog.getByLabelText("Nome"), { target: { value: "Minecraft Portugal" } });
  fireEvent.click(dialog.getByRole("button", { name: "Criar comunidade" }));
  await waitFor(() => expect(saved().joined).toHaveLength(1));
  await router.navigate({ to: "/chat" });
  fireEvent.click(await screen.findByRole("tab", { name: "Canais" }));
  expect(
    screen.getByRole("button", { name: /Abrir conversa: Minecraft Portugal/ }),
  ).toBeInTheDocument();
  await router.navigate({ to: "/comunidades" });
  fireEvent.click(
    within(document.querySelector(".community-card")! as HTMLElement).getByRole("button", {
      name: "Sair",
    }),
  );
  await waitFor(() => expect(saved().joined).toEqual([]));
  await router.navigate({ to: "/chat" });
  fireEvent.click(await screen.findByRole("tab", { name: "Canais" }));
  expect(
    screen.queryByRole("button", { name: /Abrir conversa: Minecraft Portugal/ }),
  ).not.toBeInTheDocument();
}, 30000);
it("changes follow-back to friends on a local profile and preserves incoming followers on unfollow", async () => {
  const state = structuredClone(defaults);
  state.followers = ["craftpedro"];
  localStorage.setItem(accountKey(STORAGE_KEY), JSON.stringify(state));
  await open("/perfil?user=account%3Acraft");
  const profile = () => within(document.querySelector(".user-profile-page")! as HTMLElement);
  await screen.findByRole("heading", { name: "@craftpedro", level: 1 });
  fireEvent.click(profile().getAllByRole("button", { name: "Seguir de volta craftpedro" })[0]!);
  expect(
    profile().getAllByRole("button", { name: "Deixar de seguir craftpedro" })[0]!,
  ).toHaveTextContent("Amigos");
  expect(profile().getByLabelText("Seguidores: 1")).toBeInTheDocument();
  fireEvent.click(profile().getAllByRole("button", { name: "Deixar de seguir craftpedro" })[0]!);
  fireEvent.click(
    within(await screen.findByRole("dialog")).getByRole("button", { name: "Deixar de seguir" }),
  );
  await waitFor(() => {
    expect(saved().followed).toEqual([]);
    expect(saved().followers).toEqual(["craftpedro"]);
  });
  expect(
    await screen.findByRole("button", { name: "Seguir de volta craftpedro" }),
  ).toBeInTheDocument();
}, 30000);
it("opens profile editing from the photo and saves all editable text", async () => {
  await open("/perfil");
  fireEvent.click(await screen.findByRole("button", { name: "Editar foto e perfil" }));
  const dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByLabelText("Foto de perfil")).toHaveAttribute("type", "file");
  expect(dialog.getByLabelText("Fundo do perfil")).toHaveAttribute("type", "file");
  fireEvent.change(dialog.getByLabelText("Nome de utilizador"), {
    target: { value: "ricardogamer" },
  });
  fireEvent.change(dialog.getByLabelText("Descrição"), { target: { value: "A minha descrição" } });
  fireEvent.click(dialog.getByRole("button", { name: "Guardar perfil" }));
  await waitFor(() =>
    expect(saved().profile).toMatchObject({ handle: "ricardogamer", bio: "A minha descrição" }),
  );
}, 30000);
it("lists relationships on own and other profiles and opens a person from the list", async () => {
  const state = structuredClone(defaults);
  state.followers = ["craftpedro"];
  localStorage.setItem(accountKey(STORAGE_KEY), JSON.stringify(state));
  const router = await open("/perfil");
  fireEvent.click(await screen.findByRole("button", { name: "Seguidores: 1" }));
  let dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByRole("link", { name: "craftpedro" })).toBeInTheDocument();
  fireEvent.click(dialog.getByRole("link", { name: "craftpedro" }));
  expect(await screen.findByRole("heading", { name: "@craftpedro", level: 1 })).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  fireEvent.click(
    within(document.querySelector(".profile-shortcuts")! as HTMLElement).getByRole("button", {
      name: "Seguir de volta craftpedro",
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Seguindo: 1" }));
  dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByRole("link", { name: "Player One" })).toHaveAttribute("href", "/perfil");
  fireEvent.click(dialog.getByRole("button", { name: "Fechar" }));
  fireEvent.click(screen.getByRole("button", { name: "Seguidores: 1" }));
  dialog = within(screen.getByRole("dialog"));
  fireEvent.click(dialog.getByRole("link", { name: "Player One" }));
  expect(await screen.findByRole("heading", { name: "@playerone", level: 1 })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Seguindo: 1" }));
  expect(
    within(screen.getByRole("dialog")).getByRole("link", { name: "craftpedro" }),
  ).toBeInTheDocument();
}, 30000);
it("saves the banner, renders it on the profile and retains it after reloading", async () => {
  await open("/perfil");
  fireEvent.click(await screen.findByRole("button", { name: "Editar foto e perfil" }));
  const dialog = within(screen.getByRole("dialog"));
  expect(dialog.queryByRole("textbox", { name: "Nome" })).not.toBeInTheDocument();
  const bytes = Uint8Array.from(
    atob(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=",
    ),
    (c) => c.charCodeAt(0),
  );
  fireEvent.change(dialog.getByLabelText("Fundo do perfil"), {
    target: { files: [new File([bytes], "fundo.png", { type: "image/png" })] },
  });
  await dialog.findByAltText("Pré-visualização do fundo");
  fireEvent.click(dialog.getByRole("button", { name: "Guardar perfil" }));
  const banner = await screen.findByAltText("Fundo do perfil");
  expect(banner).toHaveAttribute("src", saved().profile.banner);
  cleanup();
  await open("/perfil");
  expect(await screen.findByAltText("Fundo do perfil")).toHaveAttribute(
    "src",
    saved().profile.banner,
  );
}, 30000);
