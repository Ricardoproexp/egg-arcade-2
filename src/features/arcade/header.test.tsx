import React from "react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, cleanup, within, waitFor } from "@testing-library/react";
import { Arcade } from "./arcade";
const navigateMock = vi.hoisted(() => vi.fn());
const streamRecord = {
  id: "00000000-0000-4000-8000-000000000001",
  room_name: "sala-1",
  creator_name: "Rita Plays",
  title: "Ranked em direto",
  game: "Minecraft",
  source: "camera",
  started_at: null,
};
vi.mock("./live-service", () => ({
  listLiveStreams: vi.fn(async () => [streamRecord]),
  requestLiveViewerToken: vi.fn(async () => ({
    serverUrl: "https://example.invalid",
    roomName: "sala-1",
    token: "token",
  })),
}));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => navigateMock,
  useRouter: () => ({
    history: { canGoBack: () => false, back: vi.fn() },
    options: { context: {} },
  }),
  useRouterState: ({
    select,
  }: {
    select: (state: { location: { pathname: string; search: Record<string, string> } }) => unknown;
  }) => select({ location: { pathname: "/", search: {} } }),
  Link: ({
    to,
    children,
    ...props
  }: {
    to: string;
    children?: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));
beforeEach(() => {
  navigateMock.mockClear();
  localStorage.clear();
  sessionStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);
describe("Header navigation", () => {
  it("opens the menu and retains access to the profile", () => {
    render(<Arcade />);
    fireEvent.click(screen.getByRole("button", { name: "Abrir menu" }));
    expect(
      within(screen.getByRole("dialog")).getByRole("link", { name: "O meu perfil" }),
    ).toHaveAttribute("href", "/perfil");
  });
  it("saves the paused notifications preference locally", () => {
    render(<Arcade />);
    fireEvent.click(screen.getByRole("button", { name: "Abrir menu" }));
    const dialog = within(screen.getByRole("dialog"));
    const toggle = dialog.getByRole("switch", { name: "Pausar notificações" });
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    expect(toggle).toBeChecked();
    expect(localStorage.getItem("omlet-notifications-paused")).toBe("true");
    fireEvent.click(toggle);
    expect(localStorage.getItem("omlet-notifications-paused")).toBe("false");
  });
  it("removes the Avatar option and keeps missions, balance and close accessible", () => {
    render(<Arcade />);
    fireEvent.click(screen.getByRole("button", { name: "Abrir menu" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.queryByRole("button", { name: /Avatar/ })).not.toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Saldo: 0 moedas" })).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Missões" })).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Fechar" })).toBeInTheDocument();
  });
  it("closes the full-screen menu and restores the page controls", () => {
    render(<Arcade />);
    fireEvent.click(screen.getByRole("button", { name: "Abrir menu" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog.className).not.toContain("translate-x-");
    expect(dialog.className).not.toContain("translate-y-");
    fireEvent.click(within(dialog).getByRole("button", { name: "Fechar" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Abrir menu" })).toBeInTheDocument();
  });
  it("clears local content only after confirmation and allows cancelling", () => {
    localStorage.setItem(
      "omlet-recreation-v1",
      JSON.stringify({
        profile: { name: "Player One", handle: "playerone", bio: "", game: "Minecraft" },
        posts: [
          {
            id: "post-1",
            author: "Player One",
            handle: "playerone",
            game: "Geral",
            text: "A minha publicação",
            likes: 0,
            time: "agora",
            own: true,
          },
        ],
      }),
    );
    render(<Arcade />);
    fireEvent.click(screen.getByRole("button", { name: "Abrir menu" }));
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.click(dialog.getByRole("button", { name: "Apagar conteúdos" }));
    expect(dialog.getByRole("button", { name: "Confirmar eliminação" })).toBeInTheDocument();
    fireEvent.click(dialog.getByRole("button", { name: "Cancelar" }));
    expect(dialog.queryByRole("button", { name: "Confirmar eliminação" })).not.toBeInTheDocument();
    fireEvent.click(dialog.getByRole("button", { name: "Apagar conteúdos" }));
    fireEvent.click(dialog.getByRole("button", { name: "Confirmar eliminação" }));
    expect(dialog.getByRole("status")).toHaveTextContent("Conteúdo apagado.");
    expect(JSON.parse(localStorage.getItem("omlet-recreation-v1")!).posts).toEqual([]);
  });
  it("opens the shop from the header", () => {
    render(<Arcade />);
    fireEvent.click(screen.getByRole("button", { name: "Loja" }));
    expect(navigateMock).toHaveBeenCalledWith({ to: "/loja" });
  });
  it("explains that notifications require a backend and can be closed", async () => {
    render(<Arcade />);
    fireEvent.click(screen.getByRole("button", { name: "Notificações" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByRole("heading", { name: "Notificações indisponíveis" })).toBeInTheDocument();
    expect(dialog.getByText(/requer backend e sincronização entre contas/i)).toBeInTheDocument();
    fireEvent.click(dialog.getByRole("button", { name: "Fechar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
  it("lists suggested lives, follows a creator and opens the stream", async () => {
    render(<Arcade />);
    fireEvent.click(screen.getByRole("button", { name: "Pessoas em live" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(await dialog.findByRole("heading", { name: "Lives sugeridas" })).toBeInTheDocument();
    const follow = await dialog.findByRole("button", { name: "Seguir Rita Plays" });
    fireEvent.click(follow);
    expect(await dialog.findByRole("heading", { name: "Quem segues em live" })).toBeInTheDocument();
    fireEvent.click(dialog.getByRole("button", { name: "Ver live de Rita Plays" }));
    expect(navigateMock).toHaveBeenCalledWith({
      to: "/ao-vivo",
      search: { live: streamRecord.id },
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("shows a clear explanation for every unavailable menu action", () => {
    render(<Arcade />);
    fireEvent.click(screen.getByRole("button", { name: "Abrir menu" }));
    for (const label of [
      "Missões",
      "Estatísticas das lives",
      "Torneios",
      "Os meus NFTs",
      "Eventos",
      "Classificação",
      "Convidar amigos",
      "Os meus cupões",
    ]) {
      const dialog = within(screen.getByRole("dialog"));
      fireEvent.click(dialog.getByRole("button", { name: label }));
      expect(document.querySelector(".drawer-detail p")?.textContent?.length).toBeGreaterThan(15);
      fireEvent.click(dialog.getByRole("button", { name: "Voltar ao menu" }));
    }
  });
  it("links the local balance panel to the coin shop", () => {
    render(<Arcade />);
    fireEvent.click(screen.getByRole("button", { name: "Abrir menu" }));
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.click(dialog.getByRole("button", { name: "Saldo: 0 moedas" }));
    expect(document.querySelector(".drawer-detail h2")?.textContent).toBe("Moedas");
    expect(document.querySelector(".drawer-detail p")?.textContent).toContain(
      "A carteira estará disponível em breve.",
    );
    expect(
      within(screen.getByRole("dialog")).getByRole("link", { name: "Abrir loja" }),
    ).toHaveAttribute("href", "/loja");
  });
});
