import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Shield,
  ShieldCheck,
  Users,
  Flag,
  Radio,
  Store,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  Ban,
  UserCheck,
  Trash2,
  Check,
  X,
  AlertTriangle,
  Coins,
  Save,
  LoaderCircle,
  Lock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import { BackLink } from "@/features/arcade/back-link";
import {
  DEFAULT_SHOP_PRICING,
  MAX_COINS,
  MIN_COINS,
  euroPrice,
  sanitizeShopPricing,
  type ShopPricing,
} from "@/features/arcade/coin-pricing";
import { SHOP_PRICING_SETTING_KEY } from "@/features/arcade/shop-settings";
import { useAdminAccess } from "@/features/arcade/admin-access";
import {
  adminErrorMessage,
  bootstrapAdmin,
  deleteLiveStreamAsAdmin,
  deleteModerationReport,
  endLiveStreamAsAdmin,
  hasAnyAdmin,
  listAdminUsers,
  listAllLiveStreams,
  listLocalAccountBalances,
  listModerationReports,
  loadAppSettings,
  resolveModerationReport,
  saveAppSetting,
  setUserBan,
  setUserRole,
  writeLocalAccountBalance,
  readLocalCoinBalance,
  type AdminLiveStream,
  type AdminRole,
  type AdminUser,
  type ModerationReport,
  type ModerationStatus,
} from "./admin-service";

type Tab = "overview" | "users" | "moderation" | "lives" | "shop";

const TABS: { id: Tab; label: string; icon: typeof Users }[] = [
  { id: "overview", label: "Visão geral", icon: LayoutDashboard },
  { id: "users", label: "Utilizadores", icon: Users },
  { id: "moderation", label: "Moderação", icon: Flag },
  { id: "lives", label: "Lives", icon: Radio },
  { id: "shop", label: "Loja", icon: Store },
];

const ROLE_LABEL: Record<AdminRole, string> = { admin: "Administrador", moderator: "Moderador" };
const TARGET_LABEL: Record<string, string> = {
  post: "Publicação",
  group: "Grupo",
  live: "Live",
  user: "Utilizador",
};
const STATUS_LABEL: Record<ModerationStatus, string> = {
  open: "Aberta",
  resolved: "Resolvida",
  dismissed: "Arquivada",
};

const dateFormat = (value: string | null | undefined) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("pt-PT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

function AuthPanel() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!supabase || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (mode === "signup") {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (authError) throw authError;
        if (!data.session) {
          setNotice("Conta criada. Confirma o email e volta a iniciar sessão.");
          return;
        }
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (authError) throw authError;
      }
      setPassword("");
    } catch (authError) {
      const message = authError instanceof Error ? authError.message : "";
      setError(
        /invalid login credentials/i.test(message)
          ? "Email ou palavra-passe incorretos."
          : message || "Não foi possível autenticar. Tenta novamente.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="admin-gate-card">
      <span className="admin-kicker">
        <Lock size={14} /> ACESSO RESTRITO
      </span>
      <h1 id="admin-title">Painel administrativo</h1>
      <p>
        Entra com uma conta Supabase autorizada para gerir utilizadores, moderação, lives e a loja
        do Egg Arcade.
      </p>
      <form className="admin-auth-form" onSubmit={(event) => void submit(event)}>
        <label>
          Email
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="admin@email.com"
          />
        </label>
        <label>
          Palavra-passe
          <input
            type="password"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            required
            minLength={6}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Pelo menos 6 caracteres"
          />
        </label>
        {error && (
          <p className="admin-alert" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="admin-notice" role="status">
            {notice}
          </p>
        )}
        <Button type="submit" disabled={busy || !supabaseConfigured}>
          {busy ? "A validar…" : mode === "signup" ? "Criar conta" : "Iniciar sessão"}
        </Button>
      </form>
      <button
        type="button"
        className="admin-link-button"
        onClick={() => {
          setMode(mode === "signin" ? "signup" : "signin");
          setError("");
          setNotice("");
        }}
      >
        {mode === "signin" ? "Criar conta de administrador" : "Já tenho conta. Iniciar sessão"}
      </button>
    </section>
  );
}

function NoPermissionPanel() {
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);
  const [canBootstrap, setCanBootstrap] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const check = useCallback(async () => {
    setChecking(true);
    setCanBootstrap(!(await hasAnyAdmin()));
    setChecking(false);
  }, []);
  useEffect(() => {
    void check();
  }, [check]);

  async function claim() {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await bootstrapAdmin();
      setNotice("Conta promovida a administrador. A carregar o painel…");
      window.location.reload();
    } catch (bootstrapError) {
      setError(adminErrorMessage(bootstrapError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="admin-gate-card">
      <span className="admin-kicker">
        <Shield size={14} /> SEM PERMISSÕES
      </span>
      <h1>A tua conta ainda não é da equipa de administração.</h1>
      <p>
        Pede a um administrador para te dar acesso de <strong>moderador</strong> ou{" "}
        <strong>administrador</strong>.
      </p>
      {checking ? (
        <p className="admin-muted">
          <LoaderCircle className="admin-spin" size={16} /> A verificar o estado do painel…
        </p>
      ) : canBootstrap ? (
        <div className="admin-bootstrap">
          <p>
            <strong>Ainda não existe administrador.</strong> Como estás na primeira conta
            autenticada, podes ativar o painel agora.
          </p>
          <Button onClick={() => void claim()} disabled={busy}>
            {busy ? "A ativar…" : "Tornar-me administrador"}
          </Button>
        </div>
      ) : null}
      {error && (
        <p className="admin-alert" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="admin-notice" role="status">
          {notice}
        </p>
      )}
      <div className="admin-gate-actions">
        <Button variant="secondary" onClick={() => void supabase?.auth.signOut()}>
          Terminar sessão
        </Button>
        <BackLink fallback="/" className="admin-back-link">
          Voltar ao Egg Arcade
        </BackLink>
      </div>
    </section>
  );
}

function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="admin-stat">
      <small>{label}</small>
      <strong>{value}</strong>
      {hint && <span>{hint}</span>}
    </div>
  );
}

export function AdminPage() {
  const access = useAdminAccess();
  const [tab, setTab] = useState<Tab>("overview");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [reportFilter, setReportFilter] = useState<ModerationStatus | "all">("open");
  const [lives, setLives] = useState<AdminLiveStream[]>([]);
  const [savedPricing, setSavedPricing] = useState<ShopPricing | null>(null);
  const [priceInput, setPriceInput] = useState(
    (DEFAULT_SHOP_PRICING.pricePer100Cents / 100).toFixed(2).replace(".", ","),
  );
  const [bonusInput, setBonusInput] = useState(String(DEFAULT_SHOP_PRICING.bonusCoins));
  const [bonusMinInput, setBonusMinInput] = useState(String(DEFAULT_SHOP_PRICING.bonusMinCoins));
  const [localBalances, setLocalBalances] = useState(listLocalAccountBalances);
  const [balanceDraft, setBalanceDraft] = useState<Record<string, string>>({});

  const isAdmin = access.role === "admin";

  const applyPricingFields = useCallback((pricing: ShopPricing | null) => {
    const active = pricing ?? DEFAULT_SHOP_PRICING;
    setPriceInput((active.pricePer100Cents / 100).toFixed(2).replace(".", ","));
    setBonusInput(String(active.bonusCoins));
    setBonusMinInput(String(active.bonusMinCoins));
  }, []);

  const loadAll = useCallback(async () => {
    if (!access.role) return;
    setBusy(true);
    setError("");
    try {
      const [nextUsers, nextReports, nextLives, settings] = await Promise.all([
        listAdminUsers(),
        listModerationReports("all"),
        listAllLiveStreams(),
        loadAppSettings(),
      ]);
      setUsers(nextUsers);
      setReports(nextReports);
      setLives(nextLives);
      const parsed = sanitizeShopPricing(settings[SHOP_PRICING_SETTING_KEY]);
      setSavedPricing(parsed);
      applyPricingFields(parsed);
      setLocalBalances(listLocalAccountBalances());
    } catch (loadError) {
      setError(adminErrorMessage(loadError));
    } finally {
      setBusy(false);
    }
  }, [access.role, applyPricingFields]);

  useEffect(() => {
    if (!access.role) return;
    void loadAll();
    const timer = setInterval(() => void loadAll(), 15000);
    return () => clearInterval(timer);
  }, [access.role, loadAll]);

  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(timeout);
  }, [notice]);

  const activeLives = useMemo(
    () => lives.filter((live) => live.status === "live" || live.status === "starting"),
    [lives],
  );
  const openReports = useMemo(
    () => reports.filter((report) => report.status === "open"),
    [reports],
  );
  const visibleReports = useMemo(
    () =>
      reportFilter === "all" ? reports : reports.filter((report) => report.status === reportFilter),
    [reports, reportFilter],
  );
  const adminsCount = users.filter((user) => user.role === "admin").length;
  const moderatorsCount = users.filter((user) => user.role === "moderator").length;
  const bannedCount = users.filter((user) => user.banned_at).length;
  const activePricing = savedPricing ?? DEFAULT_SHOP_PRICING;

  async function run(action: () => Promise<void>, success: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      setNotice(success);
      await loadAll();
    } catch (actionError) {
      setError(adminErrorMessage(actionError));
    } finally {
      setBusy(false);
    }
  }

  function changeRole(user: AdminUser, role: AdminRole | null) {
    if (!isAdmin) return;
    if (user.role === role) return;
    const label =
      role === null
        ? "remover a função de administração"
        : `definir como ${ROLE_LABEL[role].toLowerCase()}`;
    if (typeof window !== "undefined" && !window.confirm(`Queres ${label} para ${user.email}?`))
      return;
    void run(() => setUserRole(user.id, role), "Função atualizada.");
  }

  function toggleBan(user: AdminUser) {
    if (user.banned_at) {
      void run(() => setUserBan(user.id, false), `Suspensão de ${user.email} removida.`);
      return;
    }
    const reason =
      typeof window !== "undefined"
        ? window.prompt(`Motivo da suspensão de ${user.email} (opcional):`, "")
        : "";
    if (reason === null) return;
    void run(() => setUserBan(user.id, true, reason), `${user.email} foi suspenso.`);
  }

  function savePricing(event: FormEvent) {
    event.preventDefault();
    if (!isAdmin) return;
    const price = Number(priceInput.replace(",", "."));
    const bonus = Number(bonusInput);
    const bonusMin = Number(bonusMinInput);
    if (!Number.isFinite(price) || price <= 0 || price > 1000) {
      setError("Indica um preço válido entre 0,01 € e 1000 € por 100 moedas.");
      return;
    }
    if (!Number.isSafeInteger(bonus) || bonus < 0 || bonus > 100_000) {
      setError("Indica um bónus válido em moedas.");
      return;
    }
    if (
      bonus > 0 &&
      (!Number.isSafeInteger(bonusMin) ||
        (bonusMin !== 0 && (bonusMin < MIN_COINS || bonusMin > MAX_COINS || bonusMin % 100 !== 0)))
    ) {
      setError("O pacote mínimo do bónus deve ser 0 ou um múltiplo de 100 entre 100 e 10 000.");
      return;
    }
    const pricing: ShopPricing = {
      pricePer100Cents: Math.round(price * 100),
      bonusCoins: bonus,
      bonusMinCoins: bonus > 0 ? bonusMin : 0,
    };
    void run(async () => {
      await saveAppSetting(SHOP_PRICING_SETTING_KEY, pricing);
      setSavedPricing(pricing);
    }, "Preços da loja guardados. Já estão a ser aplicados na loja.");
  }

  function resetPricing() {
    if (!isAdmin) return;
    void run(async () => {
      await saveAppSetting(SHOP_PRICING_SETTING_KEY, DEFAULT_SHOP_PRICING);
      setSavedPricing(DEFAULT_SHOP_PRICING);
      applyPricingFields(DEFAULT_SHOP_PRICING);
    }, "Preços repostos para os valores originais.");
  }

  function updateLocalBalance(accountId: string, username: string) {
    const raw = Number((balanceDraft[accountId] ?? "").replace(",", "."));
    if (!Number.isSafeInteger(raw) || raw < 0 || raw > 10_000_000) {
      setError("Indica um saldo válido (número inteiro de moedas).");
      return;
    }
    if (!writeLocalAccountBalance(accountId, raw)) {
      setError("Não foi possível guardar o saldo local.");
      return;
    }
    setLocalBalances(listLocalAccountBalances());
    setNotice(
      `Saldo de ${username} atualizado para ${raw.toLocaleString("pt-PT")} moedas (apenas neste browser).`,
    );
  }

  if (!supabaseConfigured) {
    return (
      <main className="admin-page" aria-labelledby="admin-title">
        <div className="admin-shell">
          <BackLink fallback="/" className="admin-back-link">
            Voltar
          </BackLink>
          <section className="admin-gate-card">
            <span className="admin-kicker">
              <AlertTriangle size={14} /> INDISPONÍVEL
            </span>
            <h1 id="admin-title">Painel administrativo</h1>
            <p>
              O Supabase não está configurado neste site. Define as variáveis{" "}
              <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> para
              ativar o painel.
            </p>
          </section>
        </div>
      </main>
    );
  }

  if (!access.ready) {
    return (
      <main className="admin-page" aria-labelledby="admin-title">
        <div className="admin-shell">
          <p className="admin-loading" role="status">
            <LoaderCircle className="admin-spin" size={18} /> A verificar acesso…
          </p>
        </div>
      </main>
    );
  }

  if (!access.userId) {
    return (
      <main className="admin-page" aria-labelledby="admin-title">
        <div className="admin-shell">
          <BackLink fallback="/" className="admin-back-link">
            Voltar
          </BackLink>
          <AuthPanel />
        </div>
      </main>
    );
  }

  if (!access.role) {
    return (
      <main className="admin-page" aria-labelledby="admin-title">
        <div className="admin-shell">
          <NoPermissionPanel />
        </div>
      </main>
    );
  }

  return (
    <main className="admin-page" aria-labelledby="admin-title">
      <div className="admin-shell">
        <header className="admin-head">
          <div>
            <span className="admin-kicker">
              <ShieldCheck size={14} /> EGG ARCADE · ADMINISTRAÇÃO
            </span>
            <h1 id="admin-title">Painel administrativo</h1>
            <p className="admin-session-info">
              Sessão: <strong>{access.email ?? "conta autenticada"}</strong> ·{" "}
              {ROLE_LABEL[access.role as AdminRole]}
            </p>
          </div>
          <div className="admin-head-actions">
            <Button variant="secondary" size="sm" onClick={() => void loadAll()} disabled={busy}>
              {busy ? <LoaderCircle className="admin-spin" /> : <RefreshCw />}Atualizar
            </Button>
            <Button variant="ghost" size="sm" onClick={() => void supabase?.auth.signOut()}>
              <LogOut />
              Sair
            </Button>
          </div>
        </header>

        <nav className="admin-tabs" aria-label="Secções do painel">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={`admin-tab ${tab === id ? "active" : ""}`}
              aria-current={tab === id ? "page" : undefined}
              onClick={() => setTab(id)}
            >
              <Icon size={17} />
              <span>{label}</span>
              {id === "moderation" && openReports.length > 0 && <em>{openReports.length}</em>}
              {id === "lives" && activeLives.length > 0 && <em>{activeLives.length}</em>}
            </button>
          ))}
        </nav>

        {error && (
          <p className="admin-alert" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="admin-notice" role="status">
            {notice}
          </p>
        )}

        {tab === "overview" && (
          <section className="admin-section" aria-label="Visão geral">
            <div className="admin-stats">
              <StatCard
                label="Contas Supabase"
                value={users.length}
                hint={`${adminsCount} admin · ${moderatorsCount} moderador${moderatorsCount === 1 ? "" : "es"}`}
              />
              <StatCard label="Contas suspensas" value={bannedCount} />
              <StatCard
                label="Denúncias abertas"
                value={openReports.length}
                hint={`${reports.length} no total`}
              />
              <StatCard
                label="Lives ativas"
                value={activeLives.length}
                hint={`${lives.length} registos`}
              />
              <StatCard
                label="Loja"
                value={euroPrice(100, activePricing).replace(/\s/g, "")}
                hint={`por 100 moedas · bónus +${activePricing.bonusCoins.toLocaleString("pt-PT")}`}
              />
            </div>
            <div className="admin-quick">
              <Button variant="secondary" onClick={() => setTab("users")}>
                <Users />
                Gerir utilizadores
              </Button>
              <Button variant="secondary" onClick={() => setTab("moderation")}>
                <Flag />
                Ver moderação{openReports.length ? ` (${openReports.length})` : ""}
              </Button>
              <Button variant="secondary" onClick={() => setTab("lives")}>
                <Radio />
                Gerir lives
              </Button>
              <Button variant="secondary" onClick={() => setTab("shop")}>
                <Store />
                Configurar loja
              </Button>
            </div>
            <p className="admin-muted">
              As ações de administração ficam registadas na base de dados Supabase do projeto Egg
              Arcade.
            </p>
          </section>
        )}

        {tab === "users" && (
          <section className="admin-section" aria-label="Utilizadores">
            <div className="admin-section-head">
              <div>
                <h2>Utilizadores</h2>
                <p>Contas autenticadas no Supabase (site de lives e administração).</p>
              </div>
              <span className="admin-count">
                {users.length} conta{users.length === 1 ? "" : "s"}
              </span>
            </div>
            {users.length === 0 ? (
              <div className="admin-empty">
                <Users />
                <p>
                  Ainda não existem contas Supabase. As contas são criadas no estúdio de transmissão
                  (Ao vivo) ou no formulário do painel.
                </p>
              </div>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Email</th>
                      <th>Função</th>
                      <th>Estado</th>
                      <th>Criada</th>
                      <th>Último acesso</th>
                      <th>Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((user) => (
                      <tr key={user.id} className={user.banned_at ? "is-banned" : ""}>
                        <td>
                          <strong>{user.email || "—"}</strong>
                          {user.id === access.userId && <small className="admin-self"> (tu)</small>}
                        </td>
                        <td>
                          {user.role ? (
                            <span className={`admin-badge role-${user.role}`}>
                              <ShieldCheck size={12} />
                              {ROLE_LABEL[user.role]}
                            </span>
                          ) : (
                            <span className="admin-badge">Membro</span>
                          )}
                        </td>
                        <td>
                          {user.banned_at ? (
                            <span
                              className="admin-badge danger"
                              title={user.ban_reason ?? undefined}
                            >
                              <Ban size={12} />
                              Suspenso
                            </span>
                          ) : (
                            <span className="admin-badge ok">Ativo</span>
                          )}
                        </td>
                        <td>{dateFormat(user.created_at)}</td>
                        <td>{dateFormat(user.last_sign_in_at)}</td>
                        <td>
                          <div className="admin-row-actions">
                            {isAdmin && user.id !== access.userId && (
                              <select
                                aria-label={`Função de ${user.email}`}
                                value={user.role ?? ""}
                                disabled={busy}
                                onChange={(event) => {
                                  const value = event.target.value;
                                  changeRole(
                                    user,
                                    value === "admin" || value === "moderator" ? value : null,
                                  );
                                }}
                              >
                                <option value="">Membro</option>
                                <option value="moderator">Moderador</option>
                                <option value="admin">Administrador</option>
                              </select>
                            )}
                            {user.id !== access.userId && !(user.role && !isAdmin) && (
                              <Button
                                size="sm"
                                variant={user.banned_at ? "secondary" : "destructive"}
                                disabled={busy}
                                onClick={() => toggleBan(user)}
                              >
                                {user.banned_at ? (
                                  <>
                                    <UserCheck />
                                    Reativar
                                  </>
                                ) : (
                                  <>
                                    <Ban />
                                    Suspender
                                  </>
                                )}
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="admin-muted">
              Funções e suspensões são guardadas no Supabase e fazem parte das políticas de
              segurança (RLS). Os moderadores não podem alterar funções nem suspender
              administradores.
            </p>
          </section>
        )}

        {tab === "moderation" && (
          <section className="admin-section" aria-label="Moderação">
            <div className="admin-section-head">
              <div>
                <h2>Moderação de conteúdo</h2>
                <p>Denúncias de publicações e grupos enviadas pelos utilizadores.</p>
              </div>
              <div className="admin-filter" role="group" aria-label="Filtrar denúncias">
                {(["open", "resolved", "dismissed", "all"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={reportFilter === value ? "active" : ""}
                    aria-pressed={reportFilter === value}
                    onClick={() => setReportFilter(value)}
                  >
                    {value === "all" ? "Todas" : STATUS_LABEL[value]} (
                    {value === "all"
                      ? reports.length
                      : reports.filter((report) => report.status === value).length}
                    )
                  </button>
                ))}
              </div>
            </div>
            {visibleReports.length === 0 ? (
              <div className="admin-empty">
                <Flag />
                <p>
                  Sem denúncias nesta vista. As denúncias novas aparecem aqui em tempo quase real
                  (atualiza a cada 15 segundos).
                </p>
              </div>
            ) : (
              <ul className="admin-report-list">
                {visibleReports.map((report) => (
                  <li key={report.id} className={`admin-report status-${report.status}`}>
                    <div className="admin-report-head">
                      <span className={`admin-badge kind-${report.target_kind}`}>
                        <Flag size={12} />
                        {TARGET_LABEL[report.target_kind] ?? report.target_kind}
                      </span>
                      <strong>{report.reason}</strong>
                      <span className={`admin-badge status-${report.status}`}>
                        {STATUS_LABEL[report.status]}
                      </span>
                      <time dateTime={report.created_at}>{dateFormat(report.created_at)}</time>
                    </div>
                    {report.target_label && (
                      <p className="admin-report-target">{report.target_label}</p>
                    )}
                    {report.details && <p className="admin-report-details">“{report.details}”</p>}
                    <small className="admin-report-meta">
                      Alvo: {report.target_kind} · {report.target_id}
                      {report.resolved_at ? ` · resolvida a ${dateFormat(report.resolved_at)}` : ""}
                    </small>
                    <div className="admin-row-actions">
                      {report.status === "open" && (
                        <Button
                          size="sm"
                          disabled={busy}
                          onClick={() =>
                            void run(
                              () => resolveModerationReport(report.id, "resolved"),
                              "Denúncia marcada como resolvida.",
                            )
                          }
                        >
                          <Check />
                          Resolver
                        </Button>
                      )}
                      {report.status === "open" && (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busy}
                          onClick={() =>
                            void run(
                              () => resolveModerationReport(report.id, "dismissed"),
                              "Denúncia arquivada.",
                            )
                          }
                        >
                          <X />
                          Arquivar
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => {
                          if (
                            typeof window === "undefined" ||
                            window.confirm("Eliminar esta denúncia definitivamente?")
                          )
                            void run(
                              () => deleteModerationReport(report.id),
                              "Denúncia eliminada.",
                            );
                        }}
                      >
                        <Trash2 />
                        Eliminar
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="admin-muted">
              As denúncias dos utilizadores são enviadas para o Supabase quando o site está
              configurado; caso contrário ficam guardadas localmente no browser de quem denuncia.
            </p>
          </section>
        )}

        {tab === "lives" && (
          <section className="admin-section" aria-label="Lives">
            <div className="admin-section-head">
              <div>
                <h2>Transmissões</h2>
                <p>Todas as transmissões registadas no Supabase, incluindo terminadas.</p>
              </div>
              <span className="admin-count">
                {activeLives.length} ativa{activeLives.length === 1 ? "" : "s"}
              </span>
            </div>
            {lives.length === 0 ? (
              <div className="admin-empty">
                <Radio />
                <p>Ainda não existem transmissões registadas.</p>
              </div>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Título</th>
                      <th>Criador</th>
                      <th>Jogo</th>
                      <th>Fonte</th>
                      <th>Estado</th>
                      <th>Início</th>
                      <th>Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lives.map((live) => (
                      <tr key={live.id}>
                        <td>
                          <strong>{live.title}</strong>
                          <small className="admin-sub">{live.room_name}</small>
                        </td>
                        <td>{live.creator_name}</td>
                        <td>{live.game}</td>
                        <td>{live.source === "screen" ? "Ecrã" : "Câmara"}</td>
                        <td>
                          <span className={`admin-badge status-${live.status}`}>
                            {live.status === "live"
                              ? "Ao vivo"
                              : live.status === "starting"
                                ? "A iniciar"
                                : "Terminada"}
                          </span>
                        </td>
                        <td>{dateFormat(live.started_at ?? live.created_at)}</td>
                        <td>
                          <div className="admin-row-actions">
                            {(live.status === "live" || live.status === "starting") && (
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={busy}
                                onClick={() =>
                                  void run(async () => {
                                    await endLiveStreamAsAdmin(live.id);
                                  }, "Transmissão terminada.")
                                }
                              >
                                <Ban />
                                Terminar
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy}
                              onClick={() => {
                                if (
                                  typeof window === "undefined" ||
                                  window.confirm(`Eliminar o registo da live “${live.title}”?`)
                                )
                                  void run(
                                    () => deleteLiveStreamAsAdmin(live.id),
                                    "Registo da live eliminado.",
                                  );
                              }}
                            >
                              <Trash2 />
                              Eliminar
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="admin-muted">
              Terminar uma transmissão marca-a como terminada imediatamente; o estúdio do criador
              deixa de conseguir entrar na sala.
            </p>
          </section>
        )}

        {tab === "shop" && (
          <section className="admin-section" aria-label="Loja">
            <div className="admin-section-head">
              <div>
                <h2>Loja de moedas</h2>
                <p>
                  Preços da loja aplicados a todo o site (guardados em <code>app_settings</code>).
                </p>
              </div>
            </div>
            <div className="admin-shop-grid">
              <form className="admin-card admin-pricing-form" onSubmit={savePricing}>
                <h3>
                  <Coins size={17} /> Tabela de preços
                </h3>
                <label>
                  Preço por 100 moedas (€)
                  <input
                    inputMode="decimal"
                    value={priceInput}
                    disabled={!isAdmin}
                    onChange={(event) => setPriceInput(event.target.value)}
                    aria-label="Preço por 100 moedas em euros"
                  />
                  <small>
                    Ex.: 1,99 € → o pacote de 10 000 moedas custa{" "}
                    {euroPrice(MAX_COINS, {
                      pricePer100Cents: Math.round(
                        (Number(priceInput.replace(",", ".")) || 0) * 100,
                      ),
                      bonusCoins: Number(bonusInput) || 0,
                      bonusMinCoins: Number(bonusMinInput) || 0,
                    })}
                    .
                  </small>
                </label>
                <label>
                  Bónus no pacote máximo (moedas)
                  <input
                    inputMode="numeric"
                    value={bonusInput}
                    disabled={!isAdmin}
                    onChange={(event) => setBonusInput(event.target.value)}
                    aria-label="Bónus em moedas"
                  />
                </label>
                <label>
                  A partir de quantas moedas (0 = desativar bónus)
                  <select
                    value={bonusMinInput}
                    disabled={!isAdmin}
                    onChange={(event) => setBonusMinInput(event.target.value)}
                    aria-label="Pacote mínimo para bónus"
                  >
                    <option value="0">Sem bónus</option>
                    {[100, 200, 500, 1000, 2500, 5000, 10000].map((coins) => (
                      <option key={coins} value={coins}>
                        {coins.toLocaleString("pt-PT")} moedas
                      </option>
                    ))}
                  </select>
                </label>
                {!isAdmin && (
                  <p className="admin-muted">
                    <Lock size={13} /> Só administradores podem alterar a tabela de preços.
                  </p>
                )}
                <div className="admin-row-actions">
                  <Button type="submit" disabled={!isAdmin || busy}>
                    <Save />
                    Guardar preços
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={!isAdmin || busy}
                    onClick={resetPricing}
                  >
                    Repor originais
                  </Button>
                </div>
                <p className="admin-muted">
                  Preços atuais em vigor: 100 moedas por {euroPrice(100, activePricing)} · bónus de{" "}
                  {activePricing.bonusCoins.toLocaleString("pt-PT")} moedas em pacotes ≥{" "}
                  {activePricing.bonusMinCoins === 0
                    ? "0"
                    : activePricing.bonusMinCoins.toLocaleString("pt-PT")}
                  .
                </p>
              </form>
              <div className="admin-card">
                <h3>
                  <Coins size={17} /> Saldo local (este browser)
                </h3>
                <p className="admin-muted">
                  Os saldos de moedas dos utilizadores do site são guardados apenas neste browser.
                  Podes ajustar o saldo da conta com sessão ativa agora.
                </p>
                <div className="admin-local-wallet">
                  <span>
                    Saldo da sessão atual:{" "}
                    <strong>{readLocalCoinBalance().toLocaleString("pt-PT")} moedas</strong>
                  </span>
                  <div className="admin-row-actions">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setLocalBalances(listLocalAccountBalances());
                        setNotice("Saldos locais atualizados.");
                      }}
                    >
                      <RefreshCw />
                      Atualizar saldos
                    </Button>
                  </div>
                </div>
                {localBalances.length === 0 ? (
                  <p className="admin-muted">Sem contas locais registadas neste browser.</p>
                ) : (
                  <ul className="admin-local-list">
                    {localBalances.map((account) => (
                      <li key={account.id}>
                        <span>
                          <strong>{account.username}</strong>
                          <small>{account.email || account.id}</small>
                        </span>
                        <span className="admin-local-balance">
                          {account.balance === null
                            ? "—"
                            : `${account.balance.toLocaleString("pt-PT")} moedas`}
                          <input
                            aria-label={`Novo saldo de ${account.username}`}
                            inputMode="numeric"
                            placeholder="novo saldo"
                            value={balanceDraft[account.id] ?? ""}
                            onChange={(event) =>
                              setBalanceDraft((draft) => ({
                                ...draft,
                                [account.id]: event.target.value,
                              }))
                            }
                          />
                          <Button
                            size="sm"
                            onClick={() => updateLocalBalance(account.id, account.username)}
                          >
                            Aplicar
                          </Button>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
