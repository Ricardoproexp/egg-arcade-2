import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("@/features/arcade/back-link", () => ({
  BackLink: ({ children, className }: { children?: React.ReactNode; className?: string }) => (
    <a className={className} href="/">
      {children ?? "Voltar"}
    </a>
  ),
}));

vi.mock("@/lib/supabase", () => ({ supabase: null, supabaseConfigured: false }));

import { AdminPage } from "./admin-page";

afterEach(cleanup);

describe("AdminPage", () => {
  it("renders the admin gate with a clear message when Supabase is not configured", () => {
    render(<AdminPage />);
    expect(screen.getByRole("heading", { name: "Painel administrativo" })).toBeInTheDocument();
    expect(screen.getByText(/Supabase não está configurado/)).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});
