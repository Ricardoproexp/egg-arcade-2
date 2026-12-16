import { isMessageRequest } from "./chat-model";
import { EggLogo } from "./egg-logo";
import { usePublishPresence } from "./presence";
import { UserSearch } from "./user-search";
import { publicPost } from "./user-directory";
import { BackLink } from "./back-link";
import { PublicationPage, CommentThread } from "./publication-page";
import { ProfilePreview, type PreviewTarget } from "./profile-preview";
import { ShopPage } from "./shop-page";
import { useGiftWallet, GIFTS } from "./gifts";
import { PostMenu } from "./post-menu";
import { ProfileEditor } from "./profile-editor";
import { followLabel, followAction } from "./relationships";
import { ProfilePage } from "./profile-page";
import { ProfileContext, UserLink, UserAvatar } from "./profile-links";
import { LivePage } from "./live-page";
import { submitModerationReport } from "../admin/admin-service";
import { ChatPage } from "./chat-page";
import { SideMenu, useMenuSettings } from "./side-menu";
import { rankLives, usePopularity } from "./popularity";
import { listLiveStreams, type LiveStreamRecord } from "./live-service";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useRouterState, useNavigate, useRouter } from "@tanstack/react-router";
import {
  Home,
  Radio,
  Gamepad2,
  Users,
  MessageCircle,
  Plus,
  Search,
  Bell,
  Heart,
  Bookmark,
  Share2,
  Eye,
  ChevronRight,
  Send,
  ImagePlus,
  Video,
  Camera,
  Settings,
  Check,
  Flame,
  ArrowLeft,
  Trophy,
  MoreHorizontal,
  Compass,
  Menu,
  Store,
  Gift,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { banner, images, streams } from "./media";
import {
  deleteOwnPost,
  games,
  toggle,
  uid,
  validImage,
  writeState,
  useArcadeStore,
  type Post,
  type Message,
} from "./store";
import { Studio } from "./studio";
import { Recorder } from "./recorder";
const navigation = [
  { to: "/", label: "Feed", icon: Home },
  { to: "/ao-vivo", label: "Ao vivo", icon: Radio },
  { to: "/descobrir", label: "Descobrir", icon: Compass },
  { to: "/comunidades", label: "Comunidades", icon: Users },
  { to: "/chat", label: "Chat", icon: MessageCircle },
  { to: "/perfil", label: "O meu perfil", icon: Gamepad2 },
] as const;
export function Mascot() {
  return <EggLogo className="mascot" aria-hidden="true" />;
}
export function Arcade() {
  usePublishPresence();
  const { paused, setPaused } = useMenuSettings();
  const navigate = useNavigate();
  const router = useRouter();
  const chatCreate = useRouterState({
    select: (s) => (s.location.search as { create?: "direct" | "group" }).create,
  });
  const postId = useRouterState({ select: (s) => (s.location.search as { post?: string }).post });
  const profileUser = useRouterState({
    select: (s) => (s.location.search as { user?: string }).user,
  });
  const liveId = useRouterState({ select: (s) => (s.location.search as { live?: string }).live });
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { state, setState, storageError } = useArcadeStore();
  const [liveRecords, setLiveRecords] = useState<LiveStreamRecord[]>([]);
  const [liveLoaded, setLiveLoaded] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const records = await listLiveStreams();
      if (!cancelled) {
        setLiveRecords(records);
        setLiveLoaded(true);
      }
    };
    void load();
    const timer = setInterval(() => void load(), 10000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);
  const remoteStreams = useMemo(
    () =>
      liveRecords.map(
        (record) =>
          ({
            id: record.id,
            avatar: "",
            description:
              record.source === "screen" ? "Transmissão do ecrã do jogo" : "Transmissão da câmara",
            audience: 0,
            popularity: 0,
            game: record.game,
            creator: record.creator_name,
            title: record.title,
            viewers: "0",
            image: images[record.game] ?? banner,
            isRemote: true,
            liveSource: record.source,
          }) as const,
      ),
    [liveRecords],
  );
  const allStreams = useMemo(() => [...streams, ...remoteStreams], [remoteStreams]);
  const search = "";
  const userQuery = useRouterState({
    select: (s) => (s.location.search as { q?: string }).q ?? "",
  });
  const [game, setGame] = useState("Todos");
  const [tab, setTab] = useState("Para ti");
  const [modal, setModal] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [postText, setPostText] = useState("");
  const [postGame, setPostGame] = useState("Geral");
  const [postImage, setPostImage] = useState("");
  const [room, setRoom] = useState("r0");
  const [chatText, setChatText] = useState("");
  const [community, setCommunity] = useState<string | null>(null);
  const chatEnd = useRef<HTMLDivElement>(null);
  const [searchDraft, setSearchDraft] = useState(userQuery);
  useEffect(() => {
    setSearchDraft(userQuery);
  }, [userQuery, path]);
  useEffect(() => {
    if (path !== "/pesquisar" || searchDraft === userQuery) return;
    const timer = setTimeout(() => {
      void navigate({
        to: "/pesquisar",
        search: { q: searchDraft },
        replace: true,
        resetScroll: false,
      });
    }, 200);
    return () => clearTimeout(timer);
  }, [searchDraft, userQuery, path, navigate]);
  async function openSearchProfile(user: string | undefined) {
    await navigate({
      to: "/pesquisar",
      search: { q: searchDraft },
      replace: true,
      resetScroll: false,
    });
    await navigate({ to: "/perfil", search: { user } });
  }
  useEffect(() => {
    setGame("Todos");
  }, [path]);
  const lastModal = useRef<string | null>(null);
  if (modal) lastModal.current = modal;
  const menuSurface = modal === "menu" || (!modal && lastModal.current === "menu");
  const [chatView, setChatView] = useState<{
    tab: "messages" | "channels" | "requests";
    selected: string | null;
  }>({ tab: "messages", selected: null });
  const [pendingUnfollow, setPendingUnfollow] = useState<string | null>(null);
  useEffect(() => {
    const t = notice ? setTimeout(() => setNotice(""), 4000) : undefined;
    return () => {
      if (t) clearTimeout(t);
    };
  }, [notice]);
  useEffect(() => {
    chatEnd.current?.scrollIntoView({ block: "nearest" });
  }, [room, state.messages]);
  const [preview, setPreview] = useState<PreviewTarget | null>(null);
  function openProfileChat(name: string) {
    if (state.blockedChatUsers.includes(name)) {
      setNotice("Este utilizador está bloqueado.");
      return;
    }
    const existing = state.conversations.find((t) => t.kind === "private" && t.members[0] === name);
    const id = existing?.id ?? uid();
    if (!existing)
      setState((s) => ({
        ...s,
        conversations: [
          ...s.conversations,
          {
            id,
            name,
            kind: "private",
            members: [name],
            accepted: true,
            hasHistory: false,
            followsMe: s.followers.includes(name),
            messages: [],
          },
        ],
      }));
    setChatView({
      tab: existing && isMessageRequest(existing, state.followed) ? "requests" : "messages",
      selected: id,
    });
    setPreview(null);
    setModal(null);
    void navigate({ to: "/chat" });
  }

  const wallet = useGiftWallet();
  const { extra: activityExtra, award, saveError: popularitySaveError } = usePopularity();
  const extra = Object.fromEntries(
    allStreams.map((s) => [s.id, (activityExtra[s.id] ?? 0) + (wallet.popularity[s.id] ?? 0)]),
  );
  const popularity = (s: (typeof streams)[number]) => s.popularity + (extra[s.id] ?? 0);
  const q = search.trim().toLocaleLowerCase("pt-PT");
  const matches = (...texts: string[]) =>
    !q || texts.join(" ").toLocaleLowerCase("pt-PT").includes(q);
  const filteredPosts = state.posts.filter(
    (p) => (game === "Todos" || p.game === game) && matches(p.text, p.author, p.handle, p.game),
  );
  const selectedCommunity = state.communities.find((c) => c.id === community);
  const filteredStreams = allStreams.filter(
    (s) => (game === "Todos" || s.game === game) && matches(s.title, s.creator, s.game),
  );
  const featuredLives = rankLives(filteredStreams, extra)
    .filter((s) => tab !== "Seguindo" || state.followed.includes(s.creator))
    .slice(0, 2);
  const followedLives = allStreams.filter((s) => state.followed.includes(s.creator));
  const suggestedLives = state.followed.length === 0;
  const headerLives = suggestedLives ? allStreams : followedLives;
  const activeLive =
    path === "/ao-vivo" && liveId ? allStreams.find((s) => s.id === liveId) : undefined;
  const isLivePage = path === "/ao-vivo" && !!liveId;
  function openLive(id: string) {
    setModal(null);
    void navigate({ to: "/ao-vivo", search: { live: id } });
  }
  const pagePost = state.posts.find((p) => p.id === postId);
  function removePost(id: string) {
    setState((s) => deleteOwnPost(s, id));
    setNotice("Publicação eliminada.");
  }
  function reportPost(p: Post, reason: string) {
    if (p.own) return;
    setState((s) => ({
      ...s,
      reports: [
        ...s.reports.filter((r) => r.postId !== p.id),
        { postId: p.id, reason, createdAt: new Date().toISOString() },
      ],
    }));
    void submitModerationReport({
      targetKind: "post",
      targetId: p.id,
      targetLabel: `${p.author} · ${p.game} · ${p.text.slice(0, 180)}`,
      reason,
      details: p.text.slice(0, 500),
    }).then((sent) =>
      setNotice(
        sent
          ? "Denúncia enviada para moderação."
          : "Registo guardado. O serviço de moderação está indisponível.",
      ),
    );
  }
  const selectedPost = state.posts.find((p) => modal === `comments:${p.id}`);
  const updateList = (key: "liked" | "saved" | "followed" | "joined", id: string) =>
    setState((s) => ({ ...s, [key]: toggle(s[key], id) }));
  const toggleFollow = (name: string) => {
    if (state.followed.includes(name)) setPendingUnfollow(name);
    else
      setState((s) => ({
        ...s,
        followed: s.followed.includes(name) ? s.followed : [...s.followed, name],
      }));
  };
  const confirmUnfollow = () => {
    if (pendingUnfollow)
      setState((s) => ({ ...s, followed: s.followed.filter((name) => name !== pendingUnfollow) }));
    setPendingUnfollow(null);
  };
  async function sendLiveGift(streamId: string, giftId: string) {
    const result = await wallet.sendGift(streamId, giftId);
    const gift = GIFTS.find((g) => g.id === giftId);
    if (result.ok && gift) {
      const message: Message = {
        id: uid(),
        author: state.profile.name,
        own: true,
        text: `enviou x1 ${gift.name}!`,
        gift: { name: gift.name, handle: state.profile.handle.replace(/^@+/, "") },
      };
      setState((s) => ({
        ...s,
        messages: { ...s.messages, [streamId]: [...(s.messages[streamId] ?? []), message] },
      }));
    }
    return result;
  }
  const addMessage = (key: "comments" | "messages", id: string, text: string) => {
    if (!text.trim()) return;
    if (key === "messages" && allStreams.some((s) => s.id === id)) award(id, "comment");
    const m: Message = {
      id: uid(),
      text: text.trim().slice(0, 1000),
      own: true,
      author: state.profile.name,
    };
    setState((s) => ({ ...s, [key]: { ...s[key], [id]: [...(s[key][id] ?? []), m] } }));
  };
  async function share(p: Post) {
    const url = new URL(window.location.href);
    url.pathname = "/publicacao";
    url.search = "";
    url.searchParams.set("post", p.id);
    url.hash = "";
    try {
      if (navigator.share) {
        await navigator.share({ title: p.author, text: p.text, url: url.href });
        setNotice("Publicação partilhada.");
      } else {
        await navigator.clipboard.writeText(url.href);
        setNotice("Ligação copiada.");
      }
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return;
      setNotice("Não foi possível partilhar. O navegador não permite copiar a ligação.");
    }
  }
  async function chooseImage(file?: File) {
    if (!file) return;
    if (!validImage(file)) {
      setNotice("Escolhe uma imagem JPEG, PNG ou WebP até 2 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setPostImage(reader.result);
    };
    reader.onerror = () => setNotice("Não foi possível ler a imagem.");
    reader.readAsDataURL(file);
  }
  function publish(e: FormEvent) {
    e.preventDefault();
    if (!postText.trim()) return;
    const draft = {
      id: uid(),
      author: state.profile.name,
      handle: state.profile.handle,
      game: postGame,
      text: postText.trim(),
      likes: 0,
      time: "agora",
      own: true,
    };
    const p: Post = postImage ? { ...draft, image: postImage } : draft;
    setState((s) => ({ ...s, posts: [p, ...s.posts] }));
    setPostText("");
    setPostImage("");
    setModal(null);
    setGame("Todos");
    setTab("Para ti");
    setNotice("Publicação adicionada ao teu feed.");
  }
  const empty = (text = "Não encontrámos resultados. Experimenta outro jogo ou pesquisa.") => (
    <div className="empty">
      <Gamepad2 />
      <h3>Nada por aqui… ainda!</h3>
      <p>{text}</p>
    </div>
  );
  const filters = (
    <div className="game-filters">
      {["Todos", ...games].map((g) => (
        <Button
          key={g}
          size="sm"
          variant={game === g ? "default" : "secondary"}
          onClick={() => setGame(g)}
        >
          {g === "Todos" ? <Gamepad2 /> : <span className="game-dot" />}
          {g}
        </Button>
      ))}
    </div>
  );
  function StreamCard({ s }: { s: (typeof streams)[number] }) {
    return (
      <article key={s.id} className="stream-card">
        <div className="stream-card-header">
          <UserAvatar name={s.creator} />
          <div>
            <strong title={s.creator}>
              <UserLink name={s.creator} />
            </strong>
            <span className="stream-now">
              <i />
              Live Now
            </span>
          </div>
        </div>
        <button
          className="stream-watch"
          aria-label={`Ver live de ${s.creator}: ${s.title}`}
          onClick={() => openLive(s.id)}
        >
          <div className="stream-thumb">
            <img src={s.image} alt={`Pré-visualização de ${s.game}`} loading="lazy" />
            <span className="live-badge">
              <span />
              Ao vivo
            </span>
            <span className="live-metrics">
              <span className="metric" title="Espectadores em simultâneo">
                <Eye />
                {s.viewers}
              </span>
              <span
                className="metric popularity"
                title="Popularidade: comentários + minutos vistos + presentes"
              >
                <Flame />
                {popularity(s).toLocaleString("pt-PT")}
              </span>
            </span>
          </div>
          <div className="stream-card-copy">
            <h3 title={s.title}>{s.title}</h3>
            <p title={s.description}>{s.description}</p>
          </div>
        </button>
      </article>
    );
  }

  function PostCard({
    p,
    detail = false,
    onImage,
    onComment,
    onText,
  }: {
    p: Post;
    detail?: boolean;
    onImage?: () => void;
    onComment?: () => void;
    onText?: () => void;
  }) {
    return (
      <article
        key={p.id}
        className={`post ${detail ? "post-detail" : "post-clickable"}`}
        id={`publicacao-${p.id}`}
        onClick={(e) => {
          if (
            !detail &&
            !(e.target as HTMLElement).closest(
              'a,button,input,select,textarea,[role="menuitem"],[role="dialog"]',
            ) &&
            !window.getSelection()?.toString()
          )
            void navigate({ to: "/publicacao", search: { post: p.id } });
        }}
      >
        <header>
          <UserAvatar own={!!p.own} name={p.own ? state.profile.name : p.author} />
          <div className="author">
            <strong>
              <UserLink name={p.author} own={!!p.own} />
              <span className="level">Nv. 1</span>
            </strong>
            <small>
              {p.time} · {p.game}{" "}
            </small>
          </div>
          {!p.own && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={followAction(state, p.author)}
              aria-pressed={state.followed.includes(p.author)}
              onClick={() => toggleFollow(p.author)}
              className="follow"
            >
              {state.followed.includes(p.author) ? <Check /> : <Plus />}
              {followLabel(state, p.author)}
            </Button>
          )}
          <PostMenu
            post={p}
            onDelete={() => removePost(p.id)}
            onReport={(reason) => reportPost(p, reason)}
          />
        </header>
        {!detail && (
          <Link
            className="post-open-link"
            to="/publicacao"
            search={{ post: p.id }}
            aria-label={`Abrir publicação de ${p.author}`}
          >
            Ver publicação
            <ChevronRight size={14} />
          </Link>
        )}
        <p className="post-text">{p.text}</p>
        {detail && (
          <button className="publication-read-more" onClick={onText}>
            Ler texto completo
          </button>
        )}
        {p.image &&
          (detail ? (
            <button
              className="publication-image-open"
              onClick={onImage}
              aria-label={`Abrir foto de ${p.author} em ecrã inteiro`}
            >
              <img
                className="post-image"
                src={images[p.image] ?? p.image}
                alt={`Publicação de ${p.author} sobre ${p.game}`}
              />
            </button>
          ) : (
            <img
              className="post-image"
              src={images[p.image] ?? p.image}
              alt={`Publicação de ${p.author} sobre ${p.game}`}
              loading="lazy"
            />
          ))}
        <div className="post-actions">
          <Button
            aria-label={`Gostar da publicação de ${p.author}`}
            aria-pressed={state.liked.includes(p.id)}
            variant="ghost"
            onClick={() => updateList("liked", p.id)}
            className={state.liked.includes(p.id) ? "liked" : ""}
          >
            <Heart />
            {p.likes + (state.liked.includes(p.id) ? 1 : 0)}
          </Button>
          <Button
            aria-label={`Comentar publicação de ${p.author}`}
            variant="ghost"
            onClick={() => {
              if (detail) {
                onComment?.();
                return;
              }
              setModal(`comments:${p.id}`);
            }}
          >
            <MessageCircle />
            {state.comments[p.id]?.length ?? 0}
          </Button>
          <Button
            aria-label="Partilhar publicação"
            title="Partilhar publicação"
            variant="ghost"
            onClick={() => share(p)}
          >
            <Share2 />
            <span>Partilhar</span>
          </Button>
          <Button
            aria-label={`Guardar publicação de ${p.author}`}
            aria-pressed={state.saved.includes(p.id)}
            title="Guardar publicação"
            variant="ghost"
            className={`save ${state.saved.includes(p.id) ? "saved" : ""}`}
            onClick={() => updateList("saved", p.id)}
          >
            <Bookmark />
          </Button>
        </div>
      </article>
    );
  }
  function CommunityCards() {
    return (
      <div className="community-grid">
        {state.communities
          .filter(
            (c) => matches(c.name, c.game, c.description) && (game === "Todos" || c.game === game),
          )
          .map((c) => (
            <article className="community-card" key={c.id}>
              <img src={images[c.game]} alt={c.game} />
              <div>
                <Button
                  variant="ghost"
                  className="community-title"
                  onClick={() => setCommunity(c.id)}
                >
                  {c.name}
                  <ChevronRight />
                </Button>
                <p>{c.members} membros</p>
                <small>Comunidade</small>
                <Button
                  variant={state.joined.includes(c.id) ? "secondary" : "default"}
                  onClick={() => updateList("joined", c.id)}
                >
                  {state.joined.includes(c.id) ? <Check /> : <Plus />}
                  {state.joined.includes(c.id) ? "Sair" : "Entrar"}
                </Button>
              </div>
            </article>
          ))}
      </div>
    );
  }
  return (
    <ProfileContext.Provider
      value={{
        name: state.profile.name,
        avatar: state.profile.avatar,
        visit: () => {
          setModal(null);
          setPreview(null);
        },
      }}
    >
      <div
        className={`arcade-app ${path === "/publicacao" ? "publication-mode" : ""} ${path === "/pesquisar" ? "user-search-mode" : ""}`}
      >
        <header className="topbar arcade-topbar">
          {path === "/pesquisar" ? (
            <BackLink className="header-menu search-back">
              <ArrowLeft />
            </BackLink>
          ) : (
            <Button
              className="header-menu"
              aria-label="Abrir menu"
              title="Menu"
              aria-haspopup="dialog"
              aria-expanded={modal === "menu"}
              variant="ghost"
              size="icon"
              onClick={() => setModal("menu")}
            >
              <Menu />
            </Button>
          )}
          <div className="searchbox header-search" role="search">
            <Search />
            <input
              type="search"
              autoFocus={path === "/pesquisar"}
              aria-label="Pesquisar utilizadores"
              placeholder="Pesquisar"
              value={path === "/pesquisar" ? searchDraft : ""}
              onFocus={() => {
                if (path !== "/pesquisar") void navigate({ to: "/pesquisar", search: { q: "" } });
              }}
              onChange={(e) => setSearchDraft(e.target.value.slice(0, 100))}
            />
            {path === "/pesquisar" && searchDraft && (
              <Button
                size="icon"
                variant="ghost"
                aria-label="Limpar pesquisa"
                onClick={() => setSearchDraft("")}
              >
                ×
              </Button>
            )}
          </div>
          {path !== "/pesquisar" && (
            <div className="top-actions header-actions">
              <Button
                aria-label="Loja"
                title="Loja"
                variant="ghost"
                size="icon"
                onClick={() => {
                  setModal(null);
                  void navigate({ to: "/loja" });
                }}
              >
                <Store />
              </Button>
              <Button
                aria-label="Notificações"
                title="Notificações"
                variant="ghost"
                size="icon"
                onClick={() => setModal("notifications")}
                className="bell"
              >
                <Bell />
              </Button>
              <Button
                aria-label="Pessoas em live"
                title="Pessoas em live"
                variant="ghost"
                size="icon"
                onClick={() => setModal("lives")}
              >
                <Users />
              </Button>
            </div>
          )}
        </header>
        {isLivePage ? (
          activeLive ? (
            <LivePage
              key={activeLive.id}
              stream={activeLive}
              onPreview={(name, own) => setPreview({ name: own ? state.profile.name : name, own })}
              following={state.followed.includes(activeLive.creator)}
              followText={followLabel(state, activeLive.creator)}
              popularity={popularity(activeLive)}
              messages={state.messages[activeLive.id] ?? []}
              onFollow={() => toggleFollow(activeLive.creator)}
              onSend={(text) => addMessage("messages", activeLive.id, text)}
              coinBalance={wallet.balance}
              onGift={(id) => sendLiveGift(activeLive.id, id)}
              onMinute={() => award(activeLive.id, "minute")}
              storageError={storageError || popularitySaveError}
            />
          ) : (
            <main className="live-not-found">
              <h1>{liveLoaded ? "Live não encontrada" : "A carregar transmissão…"}</h1>
              <BackLink fallback="/ao-vivo">Voltar</BackLink>
            </main>
          )
        ) : (
          <>
            <div className="app-layout">
              <aside className="left-sidebar">
                <nav>
                  {navigation.map((n) => (
                    <Link
                      key={n.to}
                      to={n.to}
                      className={`nav-item ${path === n.to ? "active" : ""}`}
                    >
                      <n.icon />
                      <span>{n.label}</span>
                    </Link>
                  ))}
                </nav>
                <Button className="create-button" onClick={() => setModal("create")}>
                  <Plus />
                  Criar
                </Button>
                <div className="sidebar-divider" />
                <h4>OS TEUS JOGOS</h4>
                {games.slice(0, 4).map((g) => (
                  <Link
                    to="/descobrir"
                    className="sidebar-game"
                    key={g}
                    onClick={() => setTimeout(() => setGame(g), 0)}
                  >
                    <img src={images[g]} alt="" />
                    {g}
                  </Link>
                ))}
                <div className="sidebar-bottom">
                  <div className="mini-profile">
                    <UserAvatar own name={state.profile.name} small />
                    <div>
                      <strong>
                        <UserLink name={state.profile.name} own />
                      </strong>
                      <small>@{state.profile.handle}</small>
                    </div>
                    <Link to="/perfil" aria-label="Editar perfil">
                      <Settings size={17} />
                    </Link>
                  </div>
                </div>
              </aside>
              <main className="main-content">
                {storageError && (
                  <p role="alert" className="storage-warning">
                    Não foi possível guardar as alterações. Tenta novamente antes de fechar a
                    aplicação.
                  </p>
                )}
                {search && <p className="search-summary">Resultados para “{search}”</p>}
                {path === "/pesquisar" && (
                  <UserSearch query={searchDraft} onOpenProfile={openSearchProfile} />
                )}
                {path === "/" && (
                  <>
                    <div className="content-tabs">
                      {["Para ti", "Seguindo"].map((t) => (
                        <Button
                          key={t}
                          variant="ghost"
                          onClick={() => setTab(t)}
                          className={tab === t ? "selected" : ""}
                        >
                          {t}
                        </Button>
                      ))}
                    </div>
                    {filters}
                    <section className="community-banner">
                      <img
                        src={banner}
                        alt="Mascote Egg Arcade em tons de azul e personagens de jogos"
                      />
                      <div>
                        <span>A TUA MALTA ESTÁ AQUI 🎮</span>
                        <h1>
                          O jogo é melhor
                          <br />
                          em comunidade.
                        </h1>
                        <p>Partilha a tua próxima aventura.</p>
                        <Button onClick={() => setModal("publish")}>
                          Bora jogar <ChevronRight />
                        </Button>
                      </div>
                    </section>
                    <section>
                      <div className="section-heading">
                        <h2>
                          <Radio />
                          {tab === "Para ti" ? "Lives em destaque" : "Lives de quem segues"}{" "}
                        </h2>
                        <Link to="/ao-vivo">
                          Ver tudo <ChevronRight />
                        </Link>
                      </div>
                      <div className="streams-grid">
                        {featuredLives.map((s) => StreamCard({ s }))}
                      </div>
                      {!featuredLives.length &&
                        empty(
                          tab === "Seguindo"
                            ? "Ainda não há transmissões de quem segues."
                            : "Ainda não há transmissões disponíveis.",
                        )}
                    </section>
                    {
                      <>
                        <div className="composer-bar">
                          <UserAvatar own name={state.profile.name} small />
                          <Button variant="ghost" onClick={() => setModal("publish")}>
                            O que se passa no teu jogo, {state.profile.name.split(" ")[0]}?
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label="Publicar com imagem"
                            onClick={() => setModal("publish")}
                          >
                            <ImagePlus />
                          </Button>
                        </div>
                        <div className="section-heading">
                          <h2>
                            <Flame />
                            Na comunidade
                          </h2>
                          <span>As tuas histórias de jogo</span>
                        </div>
                        {filteredPosts
                          .filter(
                            (p) => tab !== "Seguindo" || p.own || state.followed.includes(p.author),
                          )
                          .map((p) => PostCard({ p }))}
                        {!filteredPosts.filter(
                          (p) => tab !== "Seguindo" || p.own || state.followed.includes(p.author),
                        ).length &&
                          empty(
                            tab === "Seguindo"
                              ? "Segue um criador para veres aqui as suas publicações."
                              : undefined,
                          )}
                      </>
                    }
                  </>
                )}
                {path === "/ao-vivo" && (
                  <>
                    <div className="page-heading">
                      <div>
                        <h1>Ao vivo </h1>
                        <p>As transmissões da comunidade aparecem aqui.</p>
                      </div>
                      <Radio />
                    </div>
                    {filters}
                    <div className="streams-grid">
                      {filteredStreams.map((s) => StreamCard({ s }))}
                    </div>
                    {!filteredStreams.length &&
                      empty("Ainda não há transmissões disponíveis.")}{" "}
                  </>
                )}
                {path === "/descobrir" && (
                  <>
                    <div className="page-heading">
                      <div>
                        <h1>Descobrir</h1>
                        <p>Encontra o teu próximo jogo e a tua malta.</p>
                      </div>
                      <Compass />
                    </div>
                    {filters}
                    <div className="section-heading">
                      <h2>Jogos populares</h2>
                    </div>
                    <div className="games-grid">
                      {games
                        .filter((g) => matches(g) && (game === "Todos" || g === game))
                        .map((g) => (
                          <Button
                            variant="ghost"
                            className="game-card"
                            key={g}
                            onClick={() => setGame(g)}
                          >
                            <img src={images[g]} alt={`Arte de ${g}`} />
                            <strong>{g}</strong>
                            <small>
                              Explorar comunidade <ChevronRight size={13} />
                            </small>
                          </Button>
                        ))}
                    </div>
                    <div className="section-heading">
                      <h2>Criadores em destaque</h2>
                    </div>
                    {allStreams
                      .filter(
                        (s) => matches(s.creator, s.game) && (game === "Todos" || game === s.game),
                      )
                      .map((s) => (
                        <div className="creator-row" key={s.id}>
                          <UserAvatar name={s.creator} />
                          <div>
                            <strong>
                              <UserLink name={s.creator} />
                            </strong>
                            <p>{s.game}</p>
                          </div>
                          <Button
                            variant={state.followed.includes(s.creator) ? "secondary" : "default"}
                            onClick={() => toggleFollow(s.creator)}
                          >
                            {followLabel(state, s.creator)}
                          </Button>
                        </div>
                      ))}
                    <div className="section-heading">
                      <h2>Publicações</h2>
                    </div>
                    {filteredPosts.map((p) => PostCard({ p }))}
                    {!filteredPosts.length && empty()}
                  </>
                )}
                {path === "/comunidades" && (
                  <>
                    {selectedCommunity ? (
                      <>
                        <Button variant="ghost" onClick={() => setCommunity(null)}>
                          <ArrowLeft />
                          Comunidades
                        </Button>
                        <div className="community-cover">
                          <img src={images[selectedCommunity.game]} alt={selectedCommunity.game} />
                        </div>
                        <div className="page-heading">
                          <div>
                            <h1>{selectedCommunity.name}</h1>
                            <p>{selectedCommunity.description}</p>
                          </div>
                          <Button onClick={() => updateList("joined", selectedCommunity.id)}>
                            {state.joined.includes(selectedCommunity.id) ? "Sair" : "Entrar"}
                          </Button>
                        </div>
                        <p className="local-note">{selectedCommunity.members} membros</p>
                        {filteredPosts
                          .filter((p) => p.game === selectedCommunity.game)
                          .map((p) => PostCard({ p }))}
                        {!filteredPosts.some((p) => p.game === selectedCommunity.game) && empty()}
                      </>
                    ) : (
                      <>
                        <div className="page-heading">
                          <div>
                            <h1>Comunidades</h1>
                            <p>Encontra jogadores que partilham a tua paixão.</p>
                          </div>
                          <Button
                            aria-label="Criar comunidade"
                            onClick={() => setModal("community")}
                          >
                            <Plus />
                            Criar
                          </Button>
                        </div>
                        <p className="local-note"></p>
                        {filters}
                        {CommunityCards()}
                      </>
                    )}
                  </>
                )}
                {path === "/publicacao" && (
                  <PublicationPage
                    key={postId ?? "missing"}
                    post={pagePost ?? publicPost(postId)}
                    state={state}
                    setState={setState}
                    renderPost={(p, onImage, onComment, onText) =>
                      PostCard({ p, detail: true, onImage, onComment, onText })
                    }
                  />
                )}
                {path === "/loja" && (
                  <ShopPage balance={wallet.balance} onBuy={wallet.buyLocalCoins} />
                )}
                {path === "/chat" && (
                  <ChatPage
                    state={state}
                    setState={setState}
                    search={search}
                    initialView={chatView}
                    rememberView={setChatView}
                    createMode={chatCreate ?? null}
                    onCreateMode={(mode) =>
                      void navigate({
                        to: "/chat",
                        search: mode ? { create: mode } : {},
                        replace: !!chatCreate,
                      })
                    }
                    onCreateBack={() => {
                      if (router.history.canGoBack()) router.history.back();
                      else void navigate({ to: "/chat", search: {}, replace: true });
                    }}
                    storageError={storageError}
                  />
                )}
                {path === "/perfil" && (
                  <ProfilePage
                    key={profileUser ?? "own"}
                    user={profileUser}
                    state={state}
                    coinBalance={wallet.balance}
                    diamondBalance={wallet.diamonds["me"] ?? 0}
                    edit={() => setModal("profile")}
                    message={openProfileChat}
                    follow={toggleFollow}
                    renderPost={(p) => PostCard({ p })}
                  />
                )}
              </main>
              <aside className="right-sidebar">
                <div className="right-heading">
                  <h3>
                    <Users />
                    Comunidades populares
                  </h3>
                  <Link to="/comunidades" aria-label="Ver comunidades">
                    <ChevronRight />
                  </Link>
                </div>
                {state.communities
                  .filter((c) => matches(c.name, c.game))
                  .slice(0, 4)
                  .map((c) => (
                    <div className="side-community" key={c.id}>
                      <img src={images[c.game]} alt="" />
                      <div>
                        <strong>{c.name}</strong>
                        <small>{c.members}</small>
                      </div>
                      <Button
                        aria-label={`${state.joined.includes(c.id) ? "Sair de" : "Entrar em"} ${c.name}`}
                        title={state.joined.includes(c.id) ? "Sair" : "Entrar"}
                        size="icon"
                        variant="ghost"
                        className="text-primary"
                        onClick={() => updateList("joined", c.id)}
                      >
                        {state.joined.includes(c.id) ? <Check /> : <Plus />}
                      </Button>
                    </div>
                  ))}
                <Link to="/comunidades" className="side-more">
                  Explorar comunidades <ChevronRight />
                </Link>
                <div className="sidebar-divider" />
                <div className="right-heading">
                  <h3>
                    <Flame />
                    Quem seguir
                  </h3>
                </div>
                {allStreams
                  .filter((s) => matches(s.creator, s.game))
                  .slice(0, 3)
                  .map((s) => (
                    <div className="side-community" key={s.id}>
                      <UserAvatar name={s.creator} small />
                      <div>
                        <strong>
                          <UserLink name={s.creator} />
                          <span className="creator-check"> ✓</span>
                        </strong>
                        <small>{s.game}</small>
                      </div>
                      <Button
                        aria-label={followAction(state, s.creator)}
                        title={followLabel(state, s.creator)}
                        aria-pressed={state.followed.includes(s.creator)}
                        size="icon"
                        variant="ghost"
                        className="text-primary"
                        onClick={() => toggleFollow(s.creator)}
                      >
                        {state.followed.includes(s.creator) ? <Check /> : <Plus />}
                      </Button>
                    </div>
                  ))}
                <div className="community-callout">
                  <Trophy />
                  <h3>
                    Mais uma partida?
                    <br />
                    Mais uma história.
                  </h3>
                  <p>
                    Joga, cria e partilha
                    <br />
                    com a tua comunidade.
                  </p>
                  <Button variant="outline" onClick={() => setModal("publish")}>
                    Partilhar uma aventura <ChevronRight />
                  </Button>
                </div>
              </aside>
            </div>
            <nav className="mobile-nav">
              {navigation.slice(0, 5).map((n, i) => (
                <span key={n.to} className={i === 2 ? "with-plus" : ""}>
                  {i === 2 && (
                    <Button
                      className="mobile-plus"
                      size="icon"
                      aria-label="Criar publicação, transmissão ou gravação"
                      onClick={() => setModal("create")}
                    >
                      <Plus />
                    </Button>
                  )}
                  <Link to={n.to} className={path === n.to ? "active" : ""}>
                    <n.icon />
                    <span className={i === 2 ? "sr-only" : undefined}>
                      {n.label === "Descobrir" ? "Jogos" : n.label}
                    </span>
                  </Link>
                </span>
              ))}
            </nav>
          </>
        )}
        <Dialog
          open={!!modal}
          onOpenChange={(v) => {
            if (!v) setModal(null);
          }}
        >
          <DialogContent
            hideClose={menuSurface}
            fullScreen={menuSurface}
            {...(menuSurface ? { overlayClassName: "drawer-overlay" } : {})}
            className={
              menuSurface
                ? "arcade-dialog navigation-drawer"
                : modal === "studio"
                  ? "arcade-dialog stream-dialog studio-dialog"
                  : modal === "recorder"
                    ? "arcade-dialog stream-dialog recorder-dialog"
                    : "arcade-dialog"
            }
          >
            <DialogTitle className={modal === "menu" ? "sr-only" : undefined}>
              {modal === "menu"
                ? "Egg Arcade"
                : modal === "lives"
                  ? suggestedLives
                    ? "Lives sugeridas"
                    : "Quem segues em live"
                  : modal === "create"
                    ? "O que vamos criar?"
                    : modal === "publish"
                      ? "Partilhar uma aventura"
                      : modal === "profile"
                        ? "Editar perfil"
                        : modal === "community"
                          ? "Criar comunidade"
                          : modal === "room"
                            ? "Criar sala"
                            : modal === "notifications"
                              ? "Notificações"
                              : modal === "studio"
                                ? "Estúdio de transmissão"
                                : modal === "recorder"
                                  ? "Estúdio de gravação"
                                  : "Comentários"}
            </DialogTitle>
            <DialogDescription className={modal === "menu" ? "sr-only" : undefined}>
              {modal === "menu"
                ? "O teu cantinho gaming."
                : modal === "lives"
                  ? "Acompanha as transmissões da comunidade."
                  : modal === "notifications"
                    ? "A tua atividade num só lugar."
                    : modal === "studio"
                      ? "Prepara uma transmissão para a comunidade assistir."
                      : modal === "recorder"
                        ? "Grava e guarda o vídeo neste dispositivo."
                        : "Dá vida ao teu espaço gaming."}
            </DialogDescription>

            {modal === "menu" && (
              <div className="menu-scroll-area">
                <SideMenu
                  coinBalance={wallet.balance}
                  state={state}
                  setState={setState}
                  close={() => setModal(null)}
                  paused={paused}
                  setPaused={setPaused}
                  resetFilters={() => {
                    setGame("Todos");
                    setTab("Para ti");
                  }}
                />
              </div>
            )}
            {modal === "lives" && (
              <>
                <p className="local-note">
                  {suggestedLives
                    ? "As próximas transmissões aparecem aqui."
                    : "As transmissões dos criadores que segues aparecem aqui."}
                </p>
                <div className="live-directory">
                  {headerLives.map((s) => (
                    <article className="live-directory-row" key={s.id}>
                      <div className="live-open">
                        <UserAvatar name={s.creator} />
                        <span>
                          <strong>
                            <UserLink name={s.creator} />
                          </strong>
                          <small>{s.game}</small>
                          <span className="directory-metrics">
                            <span className="metric">
                              <Eye />
                              {s.viewers}
                            </span>
                            <span className="metric popularity">
                              <Flame />
                              {popularity(s).toLocaleString("pt-PT")}
                            </span>
                          </span>
                        </span>
                        <button
                          aria-label={`Ver live de ${s.creator}`}
                          onClick={() => openLive(s.id)}
                        >
                          <ChevronRight />
                        </button>
                      </div>
                      <Button
                        variant={state.followed.includes(s.creator) ? "secondary" : "default"}
                        aria-label={followAction(state, s.creator)}
                        title={followLabel(state, s.creator)}
                        aria-pressed={state.followed.includes(s.creator)}
                        onClick={() => toggleFollow(s.creator)}
                      >
                        {followLabel(state, s.creator)}
                      </Button>
                    </article>
                  ))}
                </div>
                {!headerLives.length &&
                  empty(
                    suggestedLives
                      ? "Ainda não há transmissões disponíveis neste momento."
                      : "Nenhum dos criadores que segues tem uma transmissão disponível neste momento.",
                  )}
              </>
            )}
            {modal === "create" && (
              <div className="create-menu">
                <Button variant="secondary" onClick={() => setModal("publish")}>
                  <ImagePlus />
                  <span>
                    <strong>Publicar</strong>
                    <small>Partilha uma aventura no feed</small>
                  </span>
                  <ChevronRight />
                </Button>
                <Button variant="secondary" onClick={() => setModal("studio")}>
                  <Radio />
                  <span>
                    <strong>Transmitir Ao Vivo</strong>
                    <small>Prepara a tua live no Egg Arcade</small>
                  </span>
                  <ChevronRight />
                </Button>
                <Button variant="secondary" onClick={() => setModal("recorder")}>
                  <Camera />
                  <span>
                    <strong>Gravar</strong>
                    <small>Grava e guarda um vídeo neste dispositivo</small>
                  </span>
                  <ChevronRight />
                </Button>
              </div>
            )}
            {modal === "publish" && (
              <form className="arcade-form" onSubmit={publish}>
                <label>
                  O que queres partilhar?
                  <textarea
                    required
                    maxLength={2000}
                    rows={5}
                    placeholder="Conta-nos a tua próxima aventura…"
                    value={postText}
                    onChange={(e) => setPostText(e.target.value)}
                  />
                </label>
                <label>
                  Categoria
                  <select value={postGame} onChange={(e) => setPostGame(e.target.value)}>
                    {["Geral", ...games].map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                  </select>
                </label>
                <label className="file-label">
                  <ImagePlus />
                  Adicionar imagem (JPEG, PNG ou WebP · até 2 MB)
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => chooseImage(e.target.files?.[0])}
                  />
                </label>
                {postImage && (
                  <>
                    <img className="upload-preview" src={postImage} alt="Imagem escolhida" />
                    <Button type="button" variant="ghost" onClick={() => setPostImage("")}>
                      Remover imagem
                    </Button>
                  </>
                )}
                <Button type="submit" disabled={!postText.trim()}>
                  Publicar
                </Button>
              </form>
            )}
            {selectedPost && (
              <CommentThread
                key={selectedPost.id}
                postId={selectedPost.id}
                state={state}
                setState={setState}
                inputLabel="Comentário"
              />
            )}
            {modal === "profile" && (
              <ProfileEditor
                profile={state.profile}
                save={(profile) => {
                  const next = { ...state, profile };
                  if (!writeState(next)) return false;
                  setState(next);
                  setModal(null);
                  setNotice("Perfil atualizado.");
                  return true;
                }}
              />
            )}
            {(modal === "community" || modal === "room") && (
              <form
                className="arcade-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const d = new FormData(e.currentTarget);
                  const name = String(d.get("name")).trim();
                  if (!name) return;
                  const g = String(d.get("game"));
                  const id = uid();
                  if (modal === "community") {
                    setState((s) => ({
                      ...s,
                      communities: [
                        ...s.communities,
                        {
                          id,
                          name,
                          game: g,
                          description:
                            String(d.get("description")).trim() || "O espaço da tua comunidade.",
                          members: "0",
                        },
                      ],
                      joined: [...s.joined, id],
                    }));
                  } else {
                    setState((s) => ({ ...s, rooms: [...s.rooms, { id, name, game: g }] }));
                    setRoom(id);
                  }
                  setModal(null);
                  setNotice("Criado com sucesso.");
                }}
              >
                <label>
                  Nome
                  <input
                    name="name"
                    required
                    maxLength={60}
                    pattern=".*\S.*"
                    placeholder={modal === "community" ? "A nossa equipa" : "Sala da equipa"}
                  />
                </label>
                <label>
                  Jogo
                  <select name="game">
                    {games.map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                  </select>
                </label>
                {modal === "community" && (
                  <label>
                    Descrição
                    <textarea name="description" maxLength={500} />
                  </label>
                )}
                <Button type="submit">Criar {modal === "community" ? "comunidade" : "sala"}</Button>
              </form>
            )}
            {modal === "notifications" && (
              <div className="launch-empty">
                <Bell />
                <h3>Notificações indisponíveis</h3>
                <p>
                  Esta versão ainda não recebe alertas de outros utilizadores. A entrega de
                  notificações requer backend e sincronização entre contas.
                </p>
              </div>
            )}
            {modal === "studio" && <Studio creatorName={state.profile.name} />}
            {modal === "recorder" && <Recorder />}
          </DialogContent>
        </Dialog>
        <Dialog
          open={pendingUnfollow !== null}
          onOpenChange={(open) => {
            if (!open) setPendingUnfollow(null);
          }}
        >
          <DialogContent className="arcade-dialog unfollow-confirm-dialog">
            <DialogTitle>Deixar de seguir {pendingUnfollow}?</DialogTitle>
            <DialogDescription>
              Tens a certeza que queres deixar de seguir {pendingUnfollow}? Podes voltar a seguir
              este perfil mais tarde.
            </DialogDescription>
            <div className="unfollow-confirm-actions">
              <Button variant="destructive" onClick={() => setPendingUnfollow(null)}>
                Cancelar
              </Button>
              <Button onClick={confirmUnfollow}>Deixar de seguir</Button>
            </div>
          </DialogContent>
        </Dialog>
        {preview && (
          <ProfilePreview
            key={`${preview.name}:${preview.compose}`}
            target={preview}
            state={state}
            setState={setState}
            close={() => setPreview(null)}
            follow={toggleFollow}
            storageError={storageError}
          />
        )}
        {notice && (
          <div className="toast" role="status">
            <Check />
            {notice}
          </div>
        )}
      </div>
    </ProfileContext.Provider>
  );
}
