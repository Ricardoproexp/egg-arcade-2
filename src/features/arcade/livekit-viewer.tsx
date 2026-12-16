import { useEffect, useRef, useState } from "react";
import { Room, RoomEvent, Track } from "livekit-client";
import { Button } from "@/components/ui/button";
import { requestLiveViewerToken } from "./live-service";

export function LiveKitViewer({ streamId }: { streamId: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const roomRef = useRef<Room | null>(null);
  const [status, setStatus] = useState<"idle" | "connecting" | "connected" | "error">("idle");
  const [message, setMessage] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let room: Room | null = null;
    const attachTrack = (track: Track) => {
      if (track.kind === Track.Kind.Video && videoRef.current) {
        track.attach(videoRef.current);
        videoRef.current.muted = true;
        void videoRef.current
          .play()
          .catch(() => setMessage("Toca em “Ligar ao vídeo” para reproduzir a transmissão."));
      } else if (track.kind === Track.Kind.Audio) {
        const element = track.attach() as HTMLAudioElement;
        element.autoplay = true;
        element.muted = !soundEnabled;
        document.body.appendChild(element);
        audioRef.current = element;
        if (soundEnabled)
          void element
            .play()
            .catch(() => setMessage("O vídeo está ligado. Toca em “Ativar som” para ouvir."));
      }
    };
    const detachTrack = (track: Track) => {
      track.detach();
      if (track.kind === Track.Kind.Audio) {
        audioRef.current?.remove();
        audioRef.current = null;
      }
    };

    async function connect() {
      setStatus("connecting");
      setMessage("A ligar à transmissão…");
      try {
        const credentials = await requestLiveViewerToken(streamId);
        if (cancelled) return;
        room = new Room({ adaptiveStream: true, dynacast: true });
        roomRef.current = room;
        room.on(RoomEvent.TrackSubscribed, (track) => attachTrack(track));
        room.on(RoomEvent.TrackUnsubscribed, (track) => detachTrack(track));
        room.on(RoomEvent.Disconnected, () => {
          if (!cancelled) {
            setStatus("error");
            setMessage("A ligação à transmissão terminou.");
          }
        });
        await room.connect(credentials.serverUrl, credentials.token);
        if (cancelled) return;
        setStatus("connected");
        setMessage("Ligado à transmissão Egg Arcade.");
      } catch (error) {
        if (cancelled) return;
        setStatus("error");
        setMessage(
          error instanceof Error ? error.message : "Não foi possível reproduzir esta transmissão.",
        );
      }
    }

    void connect();
    return () => {
      cancelled = true;
      if (room) {
        room.removeAllListeners();
        void room.disconnect();
      }
      roomRef.current = null;
      audioRef.current?.remove();
      audioRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [streamId, attempt]);

  function enableSound() {
    setSoundEnabled(true);
    if (audioRef.current) {
      audioRef.current.muted = false;
      void audioRef.current
        .play()
        .catch(() => setMessage("O navegador não conseguiu ativar o som."));
    }
  }

  return (
    <div className="livekit-player" aria-label="Reprodução da transmissão">
      <video ref={videoRef} autoPlay playsInline controls muted aria-label="Vídeo ao vivo" />
      {status !== "connected" && (
        <div className="livekit-player-overlay">
          <p role={status === "error" ? "alert" : "status"}>{message}</p>
          {status === "error" && (
            <Button onClick={() => setAttempt((value) => value + 1)}>Tentar novamente</Button>
          )}
        </div>
      )}
      {status === "connected" && !soundEnabled && (
        <Button className="livekit-sound-button" onClick={enableSound}>
          Ativar som
        </Button>
      )}
    </div>
  );
}
