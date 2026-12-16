import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Recorder } from "./recorder";

const mediaDevicesDescriptor = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  if (mediaDevicesDescriptor)
    Object.defineProperty(navigator, "mediaDevices", mediaDevicesDescriptor);
  else Reflect.deleteProperty(navigator, "mediaDevices");
});

it("explains that screen capture is unavailable instead of throwing when getDisplayMedia is missing", () => {
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: vi.fn() },
  });
  render(<Recorder />);
  expect(screen.getByRole("button", { name: "Ecrã" })).toBeDisabled();
  expect(screen.getAllByRole("note")[0]).toHaveTextContent("não disponibiliza partilha de ecrã");
  expect(screen.getByRole("button", { name: "Câmara" })).toBeEnabled();
});
