import { useEffect, useRef, useState, type FormEvent } from "react";
import { Camera, Check, LogIn, Monitor, Radio, Square, Video } from "lucide-react";
import {
  createLocalAudioTrack,
  createLocalScreenTracks,
  createLocalVideoTrack,
  Room,
  Track,
  type LocalTrack,
} from "livekit-client";
import type { Session } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/lib/supabase";
import { games } from "./store";

type Source = "camera" | "screen";
type Quality = "720p" | "1080p";
type StreamCredentials = { streamId: string; roomName: string; serverUrl: string; token: string };
const qualityOptions: Record<
  Quality,
  { width: number; height: number; frameRate: number; bitrate: number; label: string }
> = {
  "720p": {
    width: 1280,
    height: 720,
    frameRate: 30,
    bitrate: 2_500_000,
    label: "HD · 720p · ~2,5 Mbps",
  },
  "1080p": {
    width: 1920,
    height: 1080,
    frameRate: 30,
    bitrate: 4_500_000,
    label: "Full HD · 1080p · ~4,5 Mbps",
  },
};

export function Studio({ creatorName = "" }: { creatorName?: string }) {
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [source, setSource] = useState<Source>("camera");
  const [quality, setQuality] = useState<Quality>("720p");
  const [title, setTitle] = useState("");
  const [game, setGame] = useState<string>(games[0]);
  const [displayName, setDisplayName] = useState(creatorName);
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [register, setRegister] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(false);
  const [isLive, setIsLive] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authFeedback, setAuthFeedback] = useState("");
  const [liveCredentials, setLiveCredentials] = useState<StreamCredentials | null>(null);
  const [actualResolution, setActualResolution] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const previewTracks = useRef<LocalTrack[]>([]);
  const room = useRef<Room | null>(null);
  const liveId = useRef<string | null>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (alive) {
        setSession(data.session);
        const userName = data.session?.user.user_metadata["display_name"];
        if (typeof userName === "string" && userName.trim()) setDisplayName(userName);
      }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      const userName = next?.user.user_metadata["display_name"];
      if (typeof userName === "string" && userName.trim()) setDisplayName(userName);
    });
    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    return () => {
      room.current?.disconnect();
      for (const track of previewTracks.current) track.stop();
      if (liveId.current && supabase) {
        void supabase.functions.invoke("live-session", {
          body: { action: "end", streamId: liveId.current },
        });
      }
    };
  }, []);

  function releaseCapture() {
    for (const track of previewTracks.current) track.stop();
    previewTracks.current = [];
    if (video.current) video.current.srcObject = null;
    setActive(false);
    setActualResolution("");
  }

  async function captureTracks(nextSource: Source, nextQuality: Quality) {
    if (!navigator.mediaDevices)
      throw new Error(
        "Este navegador não permite captar câmara ou ecrã. Experimenta num navegador atualizado.",
      );
    const preset = qualityOptions[nextQuality];
    const resolution = { width: preset.width, height: preset.height, frameRate: preset.frameRate };
    let tracks: LocalTrack[];
    if (nextSource === "screen") {
      tracks = await createLocalScreenTracks({
        video: true,
        audio: true,
        resolution,
        contentHint: "motion",
        selfBrowserSurface: "exclude",
        surfaceSwitching: "include",
        systemAudio: "include",
      });
      try {
        tracks.push(
          await createLocalAudioTrack({ echoCancellation: true, noiseSuppression: true }),
        );
      } catch {
        /* system audio may still be available even if no microphone is connected */
      }
    } else {
      const videoTrack = await createLocalVideoTrack({ resolution, facingMode: "user" });
      tracks = [videoTrack];
      try {
        tracks.push(
          await createLocalAudioTrack({ echoCancellation: true, noiseSuppression: true }),
        );
      } catch (audioError) {
        videoTrack.stop();
        throw audioError;
      }
    }
    if (!tracks.some((track) => track.kind === Track.Kind.Video)) {
      for (const track of tracks) track.stop();
      throw new Error("A fonte escolhida não forneceu vídeo.");
    }
    return tracks;
  }

  function attachPreview(tracks: LocalTrack[]) {
    const videoTrack = tracks.find((track) => track.kind === Track.Kind.Video);
    if (video.current && videoTrack) {
      video.current.srcObject = new MediaStream([videoTrack.mediaStreamTrack]);
      void video.current.play().catch(() => undefined);
      const settings = videoTrack.mediaStreamTrack.getSettings();
      if (settings.width && settings.height)
        setActualResolution(`${settings.width} × ${settings.height}`);
    }
    setActive(true);
  }

  async function authenticate(event: FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setAuthBusy(true);
    setAuthFeedback("");
    try {
      if (register) {
        const name = displayName.trim() || creatorName.trim();
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { display_name: name } },
        });
        if (authError) throw authError;
        if (!data.session) {
          setAuthFeedback("Conta criada. Confirma o email; depois volta aqui para iniciar sessão.");
          return;
        }
        setSession(data.session);
        setAuthOpen(false);
        setNotice("Conta criada. Clica em Iniciar transmissão quando estiveres pronto.");
      } else {
        const { data, error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (authError) throw authError;
        setSession(data.session);
        setAuthOpen(false);
        setNotice("Sessão iniciada. Clica em Iniciar transmissão para publicar a live.");
      }
    } catch (authError) {
      const message = authError instanceof Error ? authError.message : "";
      setAuthFeedback(
        /invalid login credentials/i.test(message)
          ? "Email ou palavra-passe incorretos."
          : message || "Não foi possível autenticar. Tenta novamente.",
      );
    } finally {
      setAuthBusy(false);
    }
  }

  async function startLive() {
    if (busyRef.current || isLive) return;
    if (!supabase) {
      setError("A autenticação do serviço de lives não está configurada neste site.");
      return;
    }
    if (!session) {
      setAuthFeedback("");
      setAuthOpen(true);
      return;
    }
    if (!title.trim()) {
      setError("Escreve um título para a transmissão.");
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setError("");
    setNotice("A preparar vídeo e áudio…");
    let credentials: StreamCredentials | null = null;
    try {
      let tracks = previewTracks.current;
      if (!active || !tracks.length) {
        tracks = await captureTracks(source, quality);
        previewTracks.current = tracks;
        attachPreview(tracks);
      }
      const { data, error: startError } = await supabase.functions.invoke("live-session", {
        body: {
          action: "start",
          creatorName:
            displayName.trim() ||
            creatorName.trim() ||
            session.user.email?.split("@")[0] ||
            "Jogador",
          title: title.trim(),
          game,
          source,
        },
      });
      if (startError)
        throw new Error(
          data?.error || startError.message || "O servidor não conseguiu iniciar a live.",
        );
      if (!data?.streamId || !data?.serverUrl || !data?.token)
        throw new Error(
          data?.error || "O servidor devolveu uma configuração de transmissão inválida.",
        );
      credentials = data as StreamCredentials;
      liveId.current = credentials.streamId;
      const activeRoom = new Room({ adaptiveStream: true, dynacast: true });
      room.current = activeRoom;
      await activeRoom.connect(credentials.serverUrl, credentials.token);
      const preset = qualityOptions[quality];
      for (const track of tracks) {
        const isVideo = track.kind === Track.Kind.Video;
        const trackSource = isVideo
          ? source === "screen"
            ? Track.Source.ScreenShare
            : Track.Source.Camera
          : track.source === Track.Source.ScreenShareAudio
            ? Track.Source.ScreenShareAudio
            : Track.Source.Microphone;
        await activeRoom.localParticipant.publishTrack(track, {
          source: trackSource,
          name: isVideo
            ? source === "screen"
              ? "ecrã"
              : "câmara"
            : trackSource === Track.Source.ScreenShareAudio
              ? "áudio do jogo"
              : "microfone",
          ...(isVideo && source === "screen"
            ? {
                screenShareEncoding: { maxBitrate: preset.bitrate, maxFramerate: preset.frameRate },
                simulcast: false,
              }
            : {}),
          ...(isVideo && source === "camera"
            ? {
                videoEncoding: { maxBitrate: preset.bitrate, maxFramerate: preset.frameRate },
                simulcast: false,
              }
            : {}),
        });
      }
      const { data: startedData, error: startedError } = await supabase.functions.invoke(
        "live-session",
        { body: { action: "started", streamId: credentials.streamId } },
      );
      if (startedError)
        throw new Error(
          startedData?.error || "O vídeo ligou, mas não foi possível publicar a live no feed.",
        );
      setLiveCredentials(credentials);
      setIsLive(true);
      setNotice("A tua transmissão está ao vivo no Egg Arcade.");
    } catch (startError) {
      if (credentials && supabase) {
        try {
          await supabase.functions.invoke("live-session", {
            body: { action: "end", streamId: credentials.streamId },
          });
        } catch {
          /* best-effort cleanup */
        }
      }
      liveId.current = null;
      room.current?.disconnect();
      room.current = null;
      releaseCapture();
      setError(
        startError instanceof Error
          ? startError.message
          : "Não foi possível iniciar a transmissão.",
      );
      setNotice("");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function stopLive() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    const streamId = liveId.current;
    room.current?.disconnect();
    room.current = null;
    releaseCapture();
    liveId.current = null;
    setLiveCredentials(null);
    setIsLive(false);
    try {
      if (supabase && streamId) {
        const { error: endError } = await supabase.functions.invoke("live-session", {
          body: { action: "end", streamId },
        });
        if (endError) setError("A ligação terminou, mas o servidor não confirmou o fecho da live.");
      }
      setNotice("Transmissão terminada.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="studio">
      <div className="studio-intro">
        <span className="studio-kicker">
          <Radio size={14} /> ESTÚDIO DE TRANSMISSÃO
        </span>
        <h2>Prepara a tua live</h2>
        <p>
          Escolhe o jogo, a fonte e a qualidade. A transmissão é publicada no Egg Arcade quando
          iniciares a live.
        </p>
      </div>
      <div className="studio-settings">
        <label>
          Título da live
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Ex.: A subir de rank esta noite"
            maxLength={100}
          />
        </label>
        <label>
          Jogo
          <select value={game} onChange={(event) => setGame(event.target.value)}>
            {games.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label>
          Qualidade da transmissão
          <select
            value={quality}
            disabled={isLive || busy}
            onChange={(event) => {
              releaseCapture();
              setQuality(event.target.value as Quality);
            }}
          >
            <option value="720p">{qualityOptions["720p"].label}</option>
            <option value="1080p">{qualityOptions["1080p"].label}</option>
          </select>
          <small>Qualidade máxima pretendida; o dispositivo e a ligação podem ajustá-la.</small>
        </label>
      </div>
      <div className="studio-source-row" role="group" aria-label="Fonte da transmissão">
        <button
          type="button"
          className={`studio-source ${source === "camera" ? "selected" : ""}`}
          onClick={() => {
            releaseCapture();
            setSource("camera");
          }}
          disabled={isLive || busy}
        >
          <Camera />
          <span>
            <strong>Câmara e microfone</strong>
            <small>Transmite a tua câmara</small>
          </span>
          {source === "camera" && <Check className="source-check" />}
        </button>
        <button
          type="button"
          className={`studio-source ${source === "screen" ? "selected" : ""}`}
          onClick={() => {
            releaseCapture();
            setSource("screen");
          }}
          disabled={isLive || busy}
        >
          <Monitor />
          <span>
            <strong>Ecrã e áudio do jogo</strong>
            <small>Partilha uma janela ou ecrã</small>
          </span>
          {source === "screen" && <Check className="source-check" />}
        </button>
      </div>
      <div className={`preview studio-preview ${isLive ? "is-live" : ""}`}>
        <video
          ref={video}
          autoPlay
          muted
          playsInline
          aria-label="Pré-visualização da transmissão"
        />
        {!active && (
          <span>
            <Video />
            <strong>Pré-visualização</strong>
            <small>O vídeo aparecerá aqui quando a transmissão começar.</small>
          </span>
        )}
        {isLive && (
          <div className="studio-live-badge">
            <i /> AO VIVO
          </div>
        )}
        {active && !isLive && (
          <div className="studio-quality-badge">
            {quality === "720p" ? "HD 720p" : "Full HD 1080p"}
            {actualResolution ? ` · ${actualResolution}` : ""}
          </div>
        )}
      </div>
      <div className="studio-action-row">
        {isLive ? (
          <Button variant="destructive" disabled={busy} onClick={() => void stopLive()}>
            <Square />
            {busy ? "A terminar…" : "Terminar transmissão"}
          </Button>
        ) : (
          <Button disabled={busy || !title.trim()} onClick={() => void startLive()}>
            <Radio />
            {busy ? "A iniciar…" : "Iniciar transmissão"}
          </Button>
        )}
      </div>
      {isLive && liveCredentials && (
        <div className="studio-live-info">
          <span>
            <i /> Live a decorrer · {game} · {quality === "720p" ? "720p HD" : "1080p Full HD"}
          </span>
          <span className="studio-live-actions">
            <code>{liveCredentials.roomName}</code>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                window.open(
                  `/ao-vivo?live=${encodeURIComponent(liveCredentials.streamId)}`,
                  "_blank",
                  "noopener,noreferrer",
                )
              }
            >
              Abrir página da live
            </Button>
          </span>
        </div>
      )}
      {notice && (
        <p role="status" className="studio-notice">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="studio-error">
          {error}
        </p>
      )}
      <Dialog open={authOpen} onOpenChange={setAuthOpen}>
        <DialogContent className="arcade-dialog studio-auth-dialog">
          <span className="studio-kicker">
            <LogIn size={14} /> CONTA EGG ARCADE
          </span>
          <DialogTitle>
            {register ? "Criar conta para transmitir" : "Inicia sessão para transmitir"}
          </DialogTitle>
          <DialogDescription>
            Inicia sessão para publicar a tua transmissão no Egg Arcade.
          </DialogDescription>
          <form className="studio-auth-form" onSubmit={(event) => void authenticate(event)}>
            {register && (
              <label>
                Nome de jogador
                <input
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  maxLength={48}
                  placeholder="O teu nome"
                />
              </label>
            )}
            <label>
              Email
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="nome@email.com"
              />
            </label>
            <label>
              Palavra-passe
              <input
                type="password"
                autoComplete={register ? "new-password" : "current-password"}
                required
                minLength={6}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Pelo menos 6 caracteres"
              />
            </label>
            {authFeedback && (
              <p className="studio-error" role="alert">
                {authFeedback}
              </p>
            )}
            <Button type="submit" disabled={authBusy || !supabase}>
              {authBusy ? "A validar…" : register ? "Criar conta" : "Iniciar sessão"}
            </Button>
          </form>
          <button
            className="studio-auth-switch"
            type="button"
            disabled={authBusy}
            onClick={() => {
              setRegister(!register);
              setAuthFeedback("");
            }}
          >
            {register ? "Já tenho conta? Iniciar sessão" : "Criar conta"}
          </button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
