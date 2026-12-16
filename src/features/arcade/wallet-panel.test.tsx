import React from "react";
import { it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { WalletPanel } from "./wallet-panel";
import { diamondValue } from "./gifts";
vi.mock("@tanstack/react-router", () => ({
  useRouter: () => ({
    history: { canGoBack: () => false, back: vi.fn() },
    options: { context: {} },
  }),
  Link: ({
    children,
    to,
    ...props
  }: {
    children?: React.ReactNode;
    to: string;
    [key: string]: unknown;
  }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));
afterEach(cleanup);
it("explains that the wallet is not available yet and formats diamond values in euros", () => {
  render(<WalletPanel open setOpen={vi.fn()} coins={7} diamonds={250} />);
  expect(screen.getByRole("heading", { name: "A tua carteira" })).toBeInTheDocument();
  expect(
    screen.getByText(/Carregamentos, presentes e levantamentos ainda não estão disponíveis\./),
  ).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Disponível em breve" })).toBeDisabled();
  expect(diamondValue(1).replace(/\s/g, "")).toBe("0,01€");
  expect(diamondValue(10000).replace(/\s/g, "")).toBe("100,00€");
});
