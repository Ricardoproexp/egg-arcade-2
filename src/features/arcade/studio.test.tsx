import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  createVideo: vi.fn(),
  createAudio: vi.fn(),
  publishTrack: vi.fn(),
  connect: vi.fn(),
  disconnect: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: { functions: { invoke: mocks.invoke } },
}));

vi.mock("livekit-client", () => ({
  createLocalVideoTrack: mocks.createVideo,
  createLocalAudioTrack: mocks.createAudio,
  createLocalScreenTracks: vi.fn(),
  Room: class {
    localParticipant = { publishTrack: mocks.publishTrack };
    connect = mocks.connect;
    disconnect = mocks.disconnect;
  },
  Track: {
    Kind: { Video: "video", Audio: "audio" },
    Source: {
      Camera: "camera",
      ScreenShare: "screen_share",
      ScreenShareAudio: "screen_share_audio",
      Microphone: "microphone",
    },
  },
}));

import { Studio } from "./studio";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

beforeEach(() => {
  mocks.invoke.mockReset();
  mocks.createVideo.mockReset();
  mocks.createAudio.mockReset();
  mocks.publishTrack.mockReset().mockResolvedValue(undefined);
  mocks.connect.mockReset().mockResolvedValue(undefined);
  mocks.disconnect.mockReset();
  mocks.invoke.mockImplementation(async (_name, { body }) => {
    if (body.action === "start")
      return {
        data: {
          streamId: "stream-1",
          roomName: "egg-stream-1",
          serverUrl: "wss://live.example",
          token: "livekit-token",
          controlToken: "a".repeat(64),
        },
        error: null,
      };
    return { data: { ok: true }, error: null };
  });
  mocks.createVideo.mockResolvedValue({
    kind: "video",
    source: "camera",
    mediaStreamTrack: { getSettings: () => ({ width: 1280, height: 720 }) },
    stop: vi.fn(),
  });
  mocks.createAudio.mockResolvedValue({
    kind: "audio",
    source: "microphone",
    stop: vi.fn(),
  });
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: {} });
  vi.stubGlobal(
    "MediaStream",
    class {
      constructor(_tracks: unknown[]) {}
    },
  );
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
});

it("starts a transmission from the signed-in app without the extra Egg Arcade login page", async () => {
  render(<Studio creatorName="Player One" />);
  expect(screen.queryByText("CONTA EGG ARCADE")).not.toBeInTheDocument();
  expect(screen.queryByText("Inicia sessão para transmitir")).not.toBeInTheDocument();

  fireEvent.change(screen.getByLabelText("Título da live"), {
    target: { value: "Ranked de hoje" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Iniciar transmissão" }));

  expect(
    await screen.findByText("A tua transmissão está ao vivo no Egg Arcade."),
  ).toBeInTheDocument();
  expect(mocks.invoke).toHaveBeenCalledWith(
    "live-session",
    expect.objectContaining({
      body: expect.objectContaining({
        action: "start",
        creatorName: "Player One",
        title: "Ranked de hoje",
      }),
    }),
  );
  expect(mocks.invoke).toHaveBeenCalledWith(
    "live-session",
    expect.objectContaining({
      body: expect.objectContaining({
        action: "started",
        streamId: "stream-1",
        controlToken: "a".repeat(64),
      }),
    }),
  );

  fireEvent.click(screen.getByRole("button", { name: "Terminar transmissão" }));
  await waitFor(() =>
    expect(mocks.invoke).toHaveBeenCalledWith(
      "live-session",
      expect.objectContaining({
        body: expect.objectContaining({
          action: "end",
          streamId: "stream-1",
          controlToken: "a".repeat(64),
        }),
      }),
    ),
  );
});
