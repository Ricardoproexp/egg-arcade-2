import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

// Tests must never reach the real network, even when a local .env enables Supabase.
vi.mock("@/lib/supabase", () => ({ supabase: null, supabaseConfigured: false }));

Object.defineProperty(window, "scrollTo", {
  writable: true,
  value: () => {},
});

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});
