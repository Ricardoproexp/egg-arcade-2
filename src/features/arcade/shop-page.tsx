import { useState } from "react";
import { ArrowLeft, Check, ChevronRight, Coins, LockKeyhole, Sparkles, Wallet } from "lucide-react";
import { BackLink } from "./back-link";
import hero from "@/assets/coin-shop-hero.jpg";
import {
  COIN_PACKS,
  MAX_COINS,
  MIN_COINS,
  DEFAULT_SHOP_PRICING,
  coinBonus,
  coinPriceCents,
  euroPrice,
  isValidCoinPack,
  type ShopPricing,
} from "./coin-pricing";
import { useShopPricing } from "./shop-settings";

export { COIN_PACKS, coinBonus, coinPriceCents, euroPrice, isValidCoinPack } from "./coin-pricing";

const amount = (n: number) => n.toLocaleString("pt-PT");

function CoinArt({ level = 1 }: { level?: number }) {
  return (
    <span className={`coin-pack-art coin-pack-art-${level}`} aria-hidden="true">
      <i />
      <i />
      <i />
      <b>✦</b>
    </span>
  );
}

/** Local coin balance; real payment processing is not connected. */
export function ShopPage({
  balance,
  onBuy,
  pricing,
}: {
  balance: number;
  onBuy: (coins: number) => Promise<{ ok: boolean; message: string }>;
  pricing?: ShopPricing;
}) {
  const livePricing = useShopPricing();
  const activePricing = pricing ?? livePricing ?? DEFAULT_SHOP_PRICING;
  const [selected, setSelected] = useState<number>(100);
  const [custom, setCustom] = useState("100");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const bonus = coinBonus(selected, activePricing);
  const topBonus = coinBonus(MAX_COINS, activePricing);
  const topBonusPct = topBonus > 0 ? Math.round((topBonus / MAX_COINS) * 100) : 0;

  function select(coins: number) {
    setSelected(coins);
    setCustom(String(coins));
    setConfirming(false);
    setError("");
    setMessage("");
  }
  function applyCustom() {
    const n = Number(custom);
    if (!isValidCoinPack(n)) {
      setError("Escolhe entre 100 e 10 000 moedas, em múltiplos de 100.");
      return;
    }
    select(n);
  }
  async function addCoins() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await onBuy(selected);
      if (result.ok) {
        setMessage(result.message);
        setConfirming(false);
      } else setError(result.message);
    } catch {
      setError("Não foi possível guardar o carregamento. Nenhuma moeda foi adicionada.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="coin-shop coin-shop-v2" aria-labelledby="shop-title">
      <BackLink className="shop-return">
        <ArrowLeft size={16} /> Voltar
      </BackLink>
      <header className="shop-page-title">
        <div>
          <span className="shop-kicker">A TUA LOJA</span>
          <h1 id="shop-title">
            Moedas Egg Arcade <span aria-hidden="true">✦</span>
          </h1>
          <p>Mais maneiras de viver o jogo com a tua comunidade.</p>
        </div>
        <div className="shop-current">
          <span>
            <Wallet size={15} /> SALDO DE MOEDAS
          </span>
          <strong>
            <span aria-hidden="true">🪙</span> {amount(balance)} <small>moedas</small>
          </strong>
        </div>
      </header>

      <div className="shop-hero-v2">
        <img src={hero} alt="" />
        <div>
          <span className="shop-hero-pill">
            <Sparkles size={13} /> O TEU JOGO, AINDA MELHOR
          </span>
          <h2>
            Pequenas moedas.
            <br />
            <em>Grandes momentos.</em>
          </h2>
          <p>Prepara-te para apoiar os teus criadores favoritos e fazer parte de cada jogada.</p>
          <span className="shop-hero-caption">
            100 MOEDAS A PARTIR DE {euroPrice(100, activePricing)} <ChevronRight size={15} />
          </span>
        </div>
      </div>

      <div className="shop-payment-note">
        <LockKeyhole size={17} />
        <span>
          <strong>Pagamentos indisponíveis.</strong> Os valores apresentados ainda não são cobrados.
          O saldo fica apenas neste browser.
        </span>
      </div>

      <div className="shop-columns">
        <div className="shop-options">
          <div className="shop-section-heading">
            <div>
              <h2>Escolhe o teu pacote</h2>
              <p>Seleciona uma quantidade para continuar.</p>
            </div>
            <span>PREÇOS EM EUR</span>
          </div>
          <div className="shop-pack-grid" role="group" aria-label="Pacotes de moedas">
            {COIN_PACKS.map((coins, index) => (
              <button
                type="button"
                className={`shop-pack ${selected === coins ? "is-selected" : ""}`}
                key={coins}
                aria-pressed={selected === coins}
                onClick={() => select(coins)}
              >
                {coins === MAX_COINS && topBonus > 0 && (
                  <span className="shop-bonus-badge">+{topBonusPct}% EXTRA</span>
                )}
                <span className="shop-pack-check">{selected === coins && <Check size={12} />}</span>
                <CoinArt level={Math.min(4, Math.floor(index / 2) + 1)} />
                <strong>{amount(coins)}</strong>
                <small>moedas</small>
                {coins === MAX_COINS && topBonus > 0 && (
                  <span className="shop-pack-bonus">+ {amount(topBonus)} de bónus</span>
                )}
                <span className="shop-pack-price">{euroPrice(coins, activePricing)}</span>
              </button>
            ))}
          </div>

          <div className="shop-custom">
            <div>
              <strong>Outra quantidade?</strong>
              <small>De 100 a 10 000, em passos de 100.</small>
            </div>
            <div className="shop-custom-field">
              <label className="sr-only" htmlFor="custom-coins">
                Quantidade personalizada de moedas
              </label>
              <input
                id="custom-coins"
                type="number"
                min={MIN_COINS}
                max={MAX_COINS}
                step="100"
                value={custom}
                onChange={(e) => {
                  setCustom(e.target.value);
                  setError("");
                }}
              />
              <button type="button" onClick={applyCustom}>
                Aplicar
              </button>
            </div>
          </div>
        </div>

        <aside className="shop-summary" role="region" aria-label="Resumo do pacote selecionado">
          <div className="shop-summary-title">
            <div className="shop-summary-icon">
              <Coins size={19} />
            </div>
            <div>
              <strong>Resumo do pacote</strong>
              <small>A tua seleção</small>
            </div>
          </div>
          <div className="shop-summary-line">
            <span>Moedas</span>
            <b>{amount(selected)}</b>
          </div>
          <div className="shop-summary-line">
            <span>Bónus</span>
            <b className={bonus ? "shop-positive" : ""}>{bonus ? `+ ${amount(bonus)}` : "—"}</b>
          </div>
          <div className="shop-summary-line shop-received">
            <span>Total a receber</span>
            <b>
              <span aria-hidden="true">🪙</span> {amount(selected + bonus)}
            </b>
          </div>
          <div className="shop-summary-total">
            <span>Total</span>
            <strong>{euroPrice(selected, activePricing)}</strong>
          </div>
          {!confirming ? (
            <button
              className="shop-checkout"
              type="button"
              onClick={() => {
                setConfirming(true);
                setError("");
                setMessage("");
              }}
            >
              Rever carregamento <ChevronRight size={17} />
            </button>
          ) : (
            <div className="shop-confirm">
              <p>
                Adicionar {amount(selected + bonus)} moedas <strong>no saldo local</strong>? Os
                pagamentos ainda não estão disponíveis; não haverá cobrança.
              </p>
              <button
                className="shop-checkout"
                type="button"
                disabled={busy}
                onClick={() => void addCoins()}
              >
                {busy ? "A guardar…" : "Confirmar carregamento local"}
              </button>
              <button className="shop-cancel" type="button" onClick={() => setConfirming(false)}>
                Cancelar
              </button>
            </div>
          )}
          <p className="shop-summary-hint">
            <LockKeyhole size={13} /> Sem cobrança · Saldo apenas neste browser
          </p>
          {error && (
            <p className="shop-alert" role="alert">
              {error}
            </p>
          )}
          {message && (
            <p className="shop-success" role="status">
              {message}
            </p>
          )}
        </aside>
      </div>

      <div className="shop-info-row">
        <div>
          <span aria-hidden="true">✦</span>
          <p>
            <strong>Feito para a comunidade</strong>
            <small>Moedas para tornar cada momento especial.</small>
          </p>
        </div>
        <div>
          <span aria-hidden="true">✓</span>
          <p>
            <strong>Tudo transparente</strong>
            <small>Vê o valor e o total antes de confirmar.</small>
          </p>
        </div>
        <div>
          <span aria-hidden="true">♡</span>
          <p>
            <strong>Feito para jogar</strong>
            <small>Novidades a caminho do Egg Arcade.</small>
          </p>
        </div>
      </div>
    </section>
  );
}
