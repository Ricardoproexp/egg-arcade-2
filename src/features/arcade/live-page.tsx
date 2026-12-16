import { BackLink } from "./back-link";
import { GiftControls } from "./gift-controls";
import type { GiftResult } from "./gifts";
import { UserLink, cleanName } from "./profile-links";
import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Share2,
  Maximize,
  Play,
  Eye,
  Flame,
  Gift,
  Send,
  Check,
  Plus,
  MessageCircle,
  ChevronUp,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { streams } from "./media";
const LiveKitViewer = lazy(() =>
  import("./livekit-viewer").then((m) => ({ default: m.LiveKitViewer })),
);
import type { Message } from "./store";
export function LivePage({
  stream,
  onPreview,
  following,
  followText,
  popularity,
  messages,
  onFollow,
  onSend,
  onGift,
  coinBalance,
  onMinute,
  storageError,
}: {
  stream: (typeof streams)[number];
  onPreview?: (name: string, own: boolean) => void;
  following: boolean;
  followText?: string;
  popularity: number;
  messages: Message[];
  onFollow: () => void;
  onSend: (text: string) => void;
  onGift: (id: string) => Promise<GiftResult>;
  coinBalance: number;
  onMinute: () => void;
  storageError: boolean;
}) {
  const [playing, setPlaying] = useState(false),
    [failed, setFailed] = useState(false),
    [draft, setDraft] = useState(""),
    [notice, setNotice] = useState(""),
    [collapsed, setCollapsed] = useState(false),
    [older, setOlder] = useState(false),
    [shortViewport, setShortViewport] = useState(false);
  const page = useRef<HTMLElement>(null),
    atBottom = useRef(true);
  useEffect(() => {
    const viewport = window.visualViewport;
    const resize = () => {
      const height = viewport?.height ?? window.innerHeight;
      page.current?.style.setProperty("--live-viewport", `${height}px`);
      setShortViewport(height < 500);
    };
    resize();
    viewport?.addEventListener("resize", resize);
    window.addEventListener("resize", resize);
    return () => {
      viewport?.removeEventListener("resize", resize);
      window.removeEventListener("resize", resize);
    };
  }, []);
  const compact = collapsed || shortViewport;
  const video = useRef<HTMLVideoElement>(null),
    player = useRef<HTMLDivElement>(null),
    chat = useRef<HTMLDivElement>(null),
    seconds = useRef(0),
    award = useRef(onMinute);
  award.current = onMinute;
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      const v = video.current;
      if (!v || v.paused || v.ended || v.readyState < 3 || document.visibilityState !== "visible")
        return;
      seconds.current++;
      if (seconds.current >= 60) {
        seconds.current -= 60;
        award.current();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [playing]);
  useEffect(() => {
    const el = chat.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
      atBottom.current = true;
      setOlder(false);
    }
  }, [stream.id, messages.at(-1)?.id, messages.length]);
  function latest() {
    const el = chat.current;
    if (el) el.scrollTop = el.scrollHeight;
    atBottom.current = true;
    setOlder(false);
  }
  async function share() {
    try {
      if (navigator.share) {
        await navigator.share({ title: stream.title, url: window.location.href });
      } else {
        await navigator.clipboard.writeText(window.location.href);
        setNotice("Ligação da live copiada. O acesso continua privado.");
      }
    } catch (e) {
      if (!(e instanceof Error && e.name === "AbortError"))
        setNotice("Não foi possível partilhar. Podes copiar a ligação na barra do navegador.");
    }
  }
  async function fullscreen() {
    try {
      if (player.current?.requestFullscreen) await player.current.requestFullscreen();
      else if (
        video.current &&
        (video.current as HTMLVideoElement & { webkitEnterFullscreen?: () => void })
          .webkitEnterFullscreen
      )
        (
          video.current as HTMLVideoElement & { webkitEnterFullscreen: () => void }
        ).webkitEnterFullscreen();
      else setNotice("Usa o botão de ecrã inteiro nos controlos do vídeo.");
    } catch {
      setNotice("O ecrã inteiro não está disponível neste navegador.");
    }
  }
  return (
    <main
      ref={page}
      className={`live-watch-page live-screen-fit ${compact ? "live-info-collapsed" : ""}`}
    >
      <div className="live-watch-toolbar">
        <BackLink fallback="/ao-vivo" className="live-back">
          <ArrowLeft />
          Voltar
        </BackLink>
        <Button
          variant="ghost"
          size="icon"
          aria-label={compact ? "Mostrar informações da live" : "Ocultar informações da live"}
          aria-expanded={!compact}
          aria-controls="live-creator-info"
          disabled={shortViewport}
          title={
            shortViewport
              ? "Informações compactadas para manter o chat acessível."
              : compact
                ? "Mostrar informações"
                : "Ocultar informações"
          }
          onClick={() => setCollapsed((v) => !v)}
        >
          {compact ? <ChevronDown /> : <ChevronUp />}
        </Button>
        <Button variant="ghost" size="icon" aria-label="Partilhar live" onClick={share}>
          <Share2 />
        </Button>
      </div>
      <div className="live-watch-layout">
        <section className="live-watch-main" aria-label="Transmissão">
          <div ref={player} className="live-watch-player">
            {stream.isRemote ? (
              <Suspense
                fallback={<div className="livekit-player-overlay">A carregar a transmissão…</div>}
              >
                <LiveKitViewer streamId={stream.id} />
              </Suspense>
            ) : playing ? (
              <video
                ref={video}
                controls
                autoPlay
                playsInline
                preload="metadata"
                poster={stream.image}
                onError={() => {
                  setFailed(true);
                  setPlaying(false);
                }}
              />
            ) : (
              <>
                <img src={stream.image} alt={`Pré-visualização de ${stream.game}`} />
                <div className="live-play-cover">
                  <Button aria-label="Transmissão indisponível" disabled>
                    <Play />
                    Transmissão indisponível
                  </Button>
                  {failed && (
                    <p role="alert">Não foi possível carregar o vídeo. Tenta novamente.</p>
                  )}
                </div>
              </>
            )}
          </div>
          <div className="live-watch-metrics">
            <span className="live-status-indicator">
              <i />
              Ao vivo
            </span>
            <span className="metric" title="Espectadores em simultâneo">
              <Eye />
              {stream.viewers}
            </span>
            <span className="metric popularity" title="Popularidade">
              <Flame />
              {popularity.toLocaleString("pt-PT")}
            </span>
            <Button variant="ghost" size="icon" aria-label="Ecrã inteiro" onClick={fullscreen}>
              <Maximize />
            </Button>
          </div>
          <section id="live-creator-info" className="live-creator-panel" hidden={compact}>
            <UserLink name={stream.creator} label={`Ver perfil de ${stream.creator}`}>
              <img className="live-creator-avatar" src={stream.avatar} alt="" />
            </UserLink>
            <div className="live-creator-details">
              <h1 title={stream.creator}>
                <UserLink name={stream.creator} />
              </h1>
              <h2 title={stream.title}>{stream.title}</h2>
              <p className="live-game-name">{stream.game}</p>
              <span className="live-language">Português</span>
            </div>
            <div className="live-creator-actions">
              <Button variant="secondary" disabled title="Subscrições ainda indisponíveis">
                Subscrever
              </Button>
              <Button
                aria-pressed={following}
                title={following ? "Clica para deixar de seguir" : followText}
                onClick={onFollow}
              >
                {following ? <Check /> : <Plus />}
                {followText ?? (following ? "A seguir" : "Seguir")}
              </Button>
            </div>
            <p className="live-compact-description" title={stream.description}>
              {stream.description}
            </p>
          </section>
        </section>
        <section className="live-watch-chat" aria-label="Chat da live">
          <header>
            <MessageCircle />
            <h2>Chat da live</h2>
          </header>
          <div
            ref={chat}
            onScroll={() => {
              const el = chat.current;
              if (!el) return;
              const bottom = el.scrollHeight - el.scrollTop - el.clientHeight < 32;
              atBottom.current = bottom;
              setOlder(!bottom);
            }}
            className="live-chat-log"
            role="log"
            aria-label="Mensagens da live"
            aria-live="polite"
          >
            <p className="live-chat-welcome">Bem-vindo ao chat de {stream.creator}!</p>
            {messages.map((m) => (
              <p className={`live-chat-line ${m.gift ? "live-chat-gift" : ""}`} key={m.id}>
                {m.gift ? (
                  <>
                    <strong>
                      <button
                        type="button"
                        className="live-chat-person"
                        aria-label={`Prévia do perfil de ${cleanName(m.author)}`}
                        onClick={() => onPreview?.(cleanName(m.author), !!m.own)}
                      >
                        {" "}
                        @{m.gift.handle}
                      </button>
                    </strong>{" "}
                    <span>enviou x1 {m.gift.name}!</span>
                  </>
                ) : (
                  <>
                    <strong>
                      <button
                        type="button"
                        className="live-chat-person"
                        aria-label={`Prévia do perfil de ${cleanName(m.author)}`}
                        onClick={() => onPreview?.(cleanName(m.author), !!m.own)}
                      >
                        {cleanName(m.author)}
                      </button>
                      :{" "}
                    </strong>
                    <span>{m.text}</span>
                  </>
                )}
              </p>
            ))}
          </div>
          <div className="live-chat-bottom">
            {older && (
              <button className="live-jump-latest" onClick={latest}>
                <ChevronDown />
                Comentários recentes
              </button>
            )}
            {notice && (
              <p role="status" className="live-action-notice">
                {notice}
              </p>
            )}
            {storageError && (
              <p role="alert" className="live-action-notice">
                Não foi possível guardar as alterações. Tenta novamente.
              </p>
            )}
            <form
              className="live-chat-compose"
              onSubmit={(e) => {
                e.preventDefault();
                if (draft.trim()) {
                  atBottom.current = true;
                  setOlder(false);
                  onSend(draft);
                  setDraft("");
                }
              }}
            >
              <input
                aria-label="Mensagem na live"
                placeholder="Escreve uma mensagem"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={1000}
                required
              />
              <Button
                variant="ghost"
                type="submit"
                size="icon"
                aria-label="Enviar mensagem na live"
                disabled={!draft.trim()}
              >
                <Send />
              </Button>
              <GiftControls
                balance={coinBalance}
                creator={stream.creator}
                send={onGift}
                notify={setNotice}
              />
            </form>
            <small className="live-points-note">
              🔥 +1 por comentário ou minuto visto · +10 por moeda enviada
            </small>
          </div>
        </section>
      </div>
    </main>
  );
}
