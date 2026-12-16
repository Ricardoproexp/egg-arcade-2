import { SessionContext } from "./session-context";
import { EggLogo } from "./egg-logo";
import {
  normalizeUsername,
  normalizeEmail,
  validUsername,
  validEmail,
  readRegistrations,
  registrationIssue,
  type Registration,
} from "./signup-availability";
import { useState, useEffect, useRef, type FormEvent, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowLeft,
  Radio,
  Users,
  Gamepad2,
  Eye,
  EyeOff,
  Check,
  Flame,
  MessageCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { banner, streams } from "./media";
import { STORAGE_KEY, parseState, defaults } from "./store";
import { ACCOUNT_SESSION } from "./account-storage";
import {
  createAccount,
  loginAccount,
  recoverAccount,
  startSession,
  readSession,
  endSession,
  ACCOUNTS_KEY,
  type Account,
} from "./accounts";
const SESSION = "arcade-preview-session-v1";
type Session = { id: string; name: string; email: string; revision: number };
export function WelcomeGate({ children }: { children: ReactNode }) {
  const [busy, setBusy] = useState(false),
    [recoveryInput, setRecoveryInput] = useState(""),
    [legacy, setLegacy] = useState<{ name: string; email: string } | null>(null);
  const [registrations, setRegistrations] = useState<Registration[]>([]),
    [registryError, setRegistryError] = useState(false);
  const [ready, setReady] = useState(false),
    [session, setSession] = useState<Session | null>(null),
    [mode, setMode] = useState<"welcome" | "signup" | "login" | "forgot">("welcome");
  const [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState(""),
    [visible, setVisible] = useState(false),
    [error, setError] = useState(""),
    [recovered, setRecovered] = useState(false),
    [signupStep, setSignupStep] = useState(0);
  useEffect(() => {
    try {
      const active = readSession();
      if (active) setSession(active);
      else {
        const saved = JSON.parse(localStorage.getItem(SESSION) ?? "null");
        if (saved && typeof saved.name === "string" && typeof saved.email === "string")
          setLegacy(saved);
      }
    } catch {
      setError("Não foi possível ler a sessão guardada.");
    }
    setReady(true);
  }, []);
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === ACCOUNTS_KEY) {
        try {
          const current = readSession();
          if (!current) {
            setSession(null);
            setMode("login");
            setError("A sessão terminou. Inicia sessão novamente.");
          }
        } catch {
          setSession(null);
        }
      }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  useEffect(() => {
    // Keep the page geometry stable while the virtual keyboard covers part of it.
    const viewport = window.visualViewport;
    let width = window.innerWidth;
    let height = viewport?.height ?? window.innerHeight;
    function resize() {
      const nextWidth = window.innerWidth;
      const nextHeight = viewport?.height ?? window.innerHeight;
      const typing = document.activeElement instanceof HTMLInputElement;
      if (Math.abs(nextWidth - width) > 80) {
        width = nextWidth;
        height = nextHeight;
      } else if (!typing && nextHeight >= height * 0.85) height = nextHeight;
      document.documentElement.style.setProperty("--entry-height", `${height}px`);
    }
    resize();
    viewport?.addEventListener("resize", resize);
    window.addEventListener("resize", resize);
    return () => {
      viewport?.removeEventListener("resize", resize);
      window.removeEventListener("resize", resize);
      document.documentElement.style.removeProperty("--entry-height");
    };
  }, []);
  useEffect(() => {
    function refresh() {
      try {
        setRegistrations(readRegistrations());
        setRegistryError(false);
      } catch {
        setRegistryError(true);
      }
    }
    refresh();
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [mode]);
  const usernameTaken = registrations.some((a) => a.username === normalizeUsername(name));
  const emailTaken = registrations.some((a) => a.email === normalizeEmail(email));
  const usernameAvailable = validUsername(name) && !usernameTaken && !registryError;
  const emailAvailable = validEmail(email) && !emailTaken && !registryError;
  const passwordsMatch = password.length >= 8 && password.length <= 128 && password === confirm;
  const modeHistory = useRef<(typeof mode)[]>([]);
  function change(next: typeof mode, remember = true) {
    if (remember && next !== mode) modeHistory.current.push(mode);
    setSignupStep(0);
    setMode(next);
    setPassword("");
    setConfirm("");
    setError("");
    setRecovered(false);
    setVisible(false);
  }
  function initializeAccount(account: Account, upgrade = false) {
    const key = `${STORAGE_KEY}:account:${account.id}`;
    const state = upgrade
      ? parseState(localStorage.getItem(STORAGE_KEY))
      : structuredClone(defaults);
    if (!upgrade) {
      state.followers = [];
      state.followed = [];
      state.conversations = [];
      state.messages = {};
      state.profile = {
        name: account.username,
        handle: account.username,
        bio: "",
        game: "Minecraft",
      };
    } else {
      state.profile.name = account.username;
      state.profile.handle = account.username;
    }
    localStorage.setItem(key, JSON.stringify(state));
    if (upgrade) localStorage.setItem(`arcade-legacy-media:account:${account.id}`, "true");
    if (upgrade)
      for (const base of [
        "omlet-gift-wallet-v1",
        "omlet-live-popularity-v1",
        "omlet-notifications-paused",
      ]) {
        const raw = localStorage.getItem(base);
        if (raw !== null) localStorage.setItem(`${base}:account:${account.id}`, raw);
      }
  }
  async function upgrade() {
    if (busy) return;
    if (password !== confirm) {
      setError("As palavras-passe não coincidem.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const profile = parseState(localStorage.getItem(STORAGE_KEY)).profile;
      const result = await createAccount(profile.handle, legacy!.email, password, true, (account) =>
        initializeAccount(account, true),
      );
      setSession(startSession(result.account));
      setLegacy(null);
      localStorage.removeItem(SESSION);
      setPassword("");
      setConfirm("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível atualizar a conta.");
    } finally {
      setBusy(false);
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError("");
    if (mode === "signup") {
      try {
        const entries = readRegistrations();
        setRegistrations(entries);
        const issue = registrationIssue(name, email, entries);
        if (issue) {
          setError(issue);
          setSignupStep(0);
          return;
        }
      } catch {
        setError("Não foi possível verificar os dados. Tenta novamente.");
        return;
      }
      if (signupStep === 0) {
        setSignupStep(1);
        return;
      }
    }
    if ((mode === "signup" || mode === "forgot") && password !== confirm) {
      setError("As palavras-passe não coincidem.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "forgot") {
        await recoverAccount(email, recoveryInput, password);
        setRecovered(true);
        setPassword("");
        setConfirm("");
        setRecoveryInput("");
        return;
      }
      if (mode === "signup") {
        const result = await createAccount(name, email, password, false, (account) =>
          initializeAccount(account),
        );
        setSession(startSession(result.account));
      } else {
        const account = await loginAccount(email, password);
        setSession(startSession(account));
      }
      setPassword("");
      setConfirm("");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Não foi possível guardar a sessão. Tenta novamente.",
      );
    } finally {
      setBusy(false);
    }
  }
  function logout() {
    try {
      endSession();
    } catch {
      setError("Não foi possível terminar a sessão. Tenta novamente.");
      return;
    }
    setSession(null);
    setPassword("");
    setConfirm("");
    setName("");
    setEmail("");
    setRecoveryInput("");
    setMode("login");
    modeHistory.current = [];
  }
  if (!ready)
    return (
      <div className="entry-loading" role="status">
        A preparar a tua próxima partida…
      </div>
    );
  if (legacy)
    return (
      <div className="entry-page account-setup">
        <section className="entry-form-card">
          <h2>Protege a tua conta</h2>
          <p>Define uma palavra-passe para proteger o perfil de {legacy.name}.</p>
          <form
            className="entry-form"
            onSubmit={(e) => {
              e.preventDefault();
              void upgrade();
            }}
          >
            <label>
              Nova palavra-passe
              <input
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <label>
              Confirmar palavra-passe
              <input
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <Button disabled={busy || !passwordsMatch}>Guardar e continuar</Button>
          </form>
        </section>
      </div>
    );
  if (session)
    return (
      <SessionContext.Provider key={session.id} value={{ logout }}>
        {children}
      </SessionContext.Provider>
    );
  return (
    <div className="entry-page">
      <header className="entry-header">
        <a
          className="entry-brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            change("welcome");
          }}
          aria-label="Egg Arcade — início"
        >
          <EggLogo />
          <span>
            egg<span>arcade</span>
            <small>PLAY. STREAM. CONNECT.</small>
          </span>
        </a>
        <div className="entry-header-action">
          <span>Já fazes parte da comunidade?</span>
          <Button variant="outline" onClick={() => change("login")}>
            Fazer login
            <ArrowRight size={16} />
          </Button>
        </div>
      </header>
      <main className={`entry-layout ${mode !== "welcome" ? "entry-form-layout" : ""}`}>
        <section className="entry-story">
          <div className="entry-eyebrow">
            <span />O TEU PRÓXIMO LOBBY COMEÇA AQUI
          </div>
          <h1>
            O teu jogo.
            <br />A tua live.
            <br />
            <em>A tua comunidade.</em>
          </h1>
          <p>
            Há sempre alguém pronto para mais uma partida. Acompanha lives, partilha as tuas jogadas
            e encontra a tua malta.
          </p>
          <div className="entry-features">
            {[
              {
                Icon: Radio,
                title: "Vive cada jogada",
                text: "Lives e momentos que merecem replay.",
              },
              {
                Icon: Users,
                title: "Encontra a tua equipa",
                text: "Criadores, amigos e comunidades.",
              },
              {
                Icon: MessageCircle,
                title: "Mantém a conversa",
                text: "Do chat da live à próxima partida.",
              },
            ].map(({ Icon, title, text }) => (
              <div key={title}>
                <span>
                  <Icon />
                </span>
                <div>
                  <strong>{title}</strong>
                  <small>{text}</small>
                </div>
              </div>
            ))}
          </div>
          <div className="entry-game-tags">
            <Gamepad2 size={16} />
            Minecraft<span>·</span>Free Fire<span>·</span>PUBG Mobile<span>·</span>e muito mais
          </div>
        </section>
        {mode === "welcome" ? (
          <section className="entry-showcase" aria-label="Descobre a comunidade">
            <div className="entry-hero-art">
              <img src={banner} alt="Universo gaming Egg Arcade em tons de azul" />
              <span className="entry-live-pill">
                <span />A COMUNIDADE ESTÁ ON
              </span>
              <div className="entry-art-caption">
                <Flame />
                <span>
                  Grandes momentos.
                  <br />
                  <strong>Melhor companhia.</strong>
                </span>
              </div>
            </div>
            <div className="entry-mini-streams">
              {streams.slice(0, 2).map((s) => (
                <div key={s.id}>
                  <img src={s.avatar} alt="" />
                  <div>
                    <strong>{s.creator}</strong>
                    <small>{s.game}</small>
                  </div>
                  <span>LIVE</span>
                </div>
              ))}
            </div>
            <div className="entry-join">
              <span>O teu lugar na comunidade está à tua espera.</span>
              <Button onClick={() => change("signup")}>
                Criar conta grátis
                <ArrowRight />
              </Button>
              <button className="entry-text-button" onClick={() => change("login")}>
                Já tenho conta. Fazer login
              </button>
            </div>
          </section>
        ) : (
          <section className="entry-form-card" aria-labelledby="entry-form-title">
            <button
              className="entry-back"
              onClick={() => {
                if (mode === "signup" && signupStep === 1) {
                  setSignupStep(0);
                  setError("");
                } else change(modeHistory.current.pop() ?? "welcome", false);
              }}
            >
              <ArrowLeft size={16} />
              {mode === "signup" && signupStep === 1 ? "Voltar aos dados" : "Voltar"}
            </button>
            <span className="entry-form-icon">
              {mode === "signup" ? <Users /> : mode === "forgot" ? <MessageCircle /> : <Gamepad2 />}
            </span>
            <h2 id="entry-form-title">
              {mode === "signup"
                ? "Entra para a equipa."
                : mode === "forgot"
                  ? "Vamos recuperar o acesso."
                  : "Bom ver-te de volta."}
            </h2>
            <p>
              {mode === "signup"
                ? "O próximo grande momento começa contigo."
                : mode === "forgot"
                  ? "Usa o email e o código de recuperação guardado ao criar a conta."
                  : "A tua comunidade está à tua espera."}
            </p>
            {recovered ? (
              <div className="entry-recovery" role="status">
                <Check />
                <h3>Palavra-passe atualizada</h3>
                <p>Já podes iniciar sessão com a nova palavra-passe.</p>
                <Button onClick={() => change("login")}>
                  Voltar ao login
                  <ArrowRight />
                </Button>
              </div>
            ) : (
              <form onSubmit={submit} className="entry-form">
                {mode === "signup" && signupStep === 0 && (
                  <label>
                    Nome de jogador
                    <div className={`entry-validated-input ${usernameAvailable ? "is-valid" : ""}`}>
                      <input
                        aria-label="Nome de jogador"
                        aria-describedby="signup-username-status"
                        aria-invalid={!!name && (!validUsername(name) || usernameTaken)}
                        autoComplete="username"
                        autoCapitalize="none"
                        spellCheck={false}
                        required
                        minLength={3}
                        maxLength={25}
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          setError("");
                        }}
                        placeholder="Escolhe o teu @username"
                      />
                      {usernameAvailable && (
                        <Check
                          className="entry-valid-check"
                          aria-label="Username disponível"
                          role="img"
                        />
                      )}
                    </div>
                    <small
                      id="signup-username-status"
                      aria-live="polite"
                      className={usernameTaken ? "entry-availability taken" : "entry-availability"}
                    >
                      {!name
                        ? "3–24 letras, números ou underscores."
                        : !validUsername(name)
                          ? "Usa 3–24 letras, números ou underscores."
                          : registryError
                            ? "Verificação indisponível."
                            : usernameTaken
                              ? "Username já registado."
                              : "Username disponível."}
                    </small>
                  </label>
                )}
                {(mode !== "signup" || signupStep === 0) && (
                  <label>
                    Email
                    <div
                      className={`entry-validated-input ${mode === "signup" && emailAvailable ? "is-valid" : ""}`}
                    >
                      <input
                        aria-label="Email"
                        aria-describedby={mode === "signup" ? "signup-email-status" : undefined}
                        aria-invalid={mode === "signup" && emailTaken}
                        autoComplete="email"
                        type="email"
                        required
                        maxLength={254}
                        value={email}
                        onInvalid={(e) =>
                          setError(
                            e.currentTarget.validity.valueMissing
                              ? "Introduz o teu email."
                              : "Introduz um email válido.",
                          )
                        }
                        onChange={(e) => {
                          setEmail(e.target.value);
                          setError("");
                        }}
                        placeholder="youremail@exemple.com"
                      />
                      {mode === "signup" && emailAvailable && (
                        <Check
                          className="entry-valid-check"
                          aria-label="Email disponível"
                          role="img"
                        />
                      )}
                    </div>
                    {mode === "signup" && (
                      <small
                        id="signup-email-status"
                        aria-live="polite"
                        className={emailTaken ? "entry-availability taken" : "entry-availability"}
                      >
                        {!email
                          ? "Introduz o teu email."
                          : !validEmail(email)
                            ? "Introduz um email válido."
                            : registryError
                              ? "Verificação indisponível."
                              : emailTaken
                                ? "Email já registado."
                                : "Email disponível."}
                      </small>
                    )}
                  </label>
                )}
                {mode === "forgot" && (
                  <>
                    <label>
                      Código de recuperação
                      <input
                        required
                        value={recoveryInput}
                        onChange={(e) => setRecoveryInput(e.target.value)}
                        autoComplete="off"
                      />
                    </label>
                    <label>
                      Nova palavra-passe
                      <input
                        required
                        type="password"
                        minLength={8}
                        maxLength={128}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                    </label>
                    <label>
                      Confirmar palavra-passe
                      <input
                        required
                        type="password"
                        minLength={8}
                        maxLength={128}
                        autoComplete="new-password"
                        value={confirm}
                        onChange={(e) => setConfirm(e.target.value)}
                      />
                    </label>
                  </>
                )}
                {mode !== "forgot" && (mode !== "signup" || signupStep === 1) && (
                  <>
                    <label>
                      Palavra-passe
                      <div
                        className={`entry-password entry-validated-input ${mode === "signup" && passwordsMatch ? "is-valid has-toggle" : ""}`}
                      >
                        <input
                          aria-label="Palavra-passe"
                          autoComplete={mode === "signup" ? "new-password" : "current-password"}
                          type={visible ? "text" : "password"}
                          required
                          minLength={mode === "signup" ? 8 : 1}
                          maxLength={128}
                          value={password}
                          onInvalid={() => setError("Introduz a tua palavra-passe.")}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            setError("");
                          }}
                          placeholder="Pelo menos 8 caracteres"
                        />
                        {mode === "signup" && passwordsMatch && (
                          <Check
                            className="entry-valid-check"
                            aria-label="Palavras-passe coincidem"
                            role="img"
                          />
                        )}
                        <button
                          type="button"
                          aria-label={visible ? "Ocultar palavra-passe" : "Mostrar palavra-passe"}
                          onClick={() => setVisible(!visible)}
                        >
                          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                      </div>
                    </label>
                    {mode === "signup" ? (
                      <label>
                        Confirmar palavra-passe
                        <div
                          className={`entry-validated-input ${passwordsMatch ? "is-valid" : ""}`}
                        >
                          <input
                            aria-label="Confirmar palavra-passe"
                            aria-describedby="signup-password-status"
                            autoComplete="new-password"
                            type={visible ? "text" : "password"}
                            required
                            minLength={8}
                            value={confirm}
                            onChange={(e) => {
                              setConfirm(e.target.value);
                              setError("");
                            }}
                            placeholder="Repete a palavra-passe"
                          />
                          {passwordsMatch && (
                            <Check
                              className="entry-valid-check"
                              aria-label="Confirmação da palavra-passe correta"
                              role="img"
                            />
                          )}
                        </div>
                        <small
                          id="signup-password-status"
                          className={`entry-password-status ${passwordsMatch ? "is-valid" : ""}`}
                          aria-live="polite"
                        >
                          {passwordsMatch
                            ? "As palavras-passe coincidem. Podes continuar."
                            : confirm
                              ? "As palavras-passe ainda não coincidem."
                              : "Repete a palavra-passe para confirmar."}
                        </small>
                      </label>
                    ) : null}
                  </>
                )}
                {error && (
                  <p role="alert" className="entry-error">
                    {error}
                  </p>
                )}
                <Button
                  type="submit"
                  aria-busy={busy}
                  disabled={
                    busy ||
                    (mode === "signup" &&
                      (usernameTaken ||
                        emailTaken ||
                        registryError ||
                        (signupStep === 1 && !passwordsMatch))) ||
                    (mode === "forgot" && !passwordsMatch)
                  }
                >
                  {busy
                    ? mode === "signup"
                      ? "A criar conta…"
                      : mode === "forgot"
                        ? "A recuperar acesso…"
                        : "A iniciar sessão…"
                    : mode === "signup"
                      ? signupStep === 0
                        ? "Continuar"
                        : "Criar conta"
                      : mode === "forgot"
                        ? "Recuperar acesso"
                        : "Fazer login"}
                  {!busy && <ArrowRight size={18} />}
                </Button>
              </form>
            )}
            {mode !== "forgot" && (
              <div className="entry-switch">
                {mode === "signup" ? "Já tens conta?" : "Ainda não tens conta?"}{" "}
                <button onClick={() => change(mode === "signup" ? "login" : "signup")}>
                  {mode === "signup" ? "Fazer login" : "Criar conta"}
                </button>
              </div>
            )}
          </section>
        )}
      </main>
      <footer className="entry-footer">
        <span>Feito para quem vive o jogo.</span>
        <span>Egg Arcade</span>
      </footer>
    </div>
  );
}
