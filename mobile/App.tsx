import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { AudioSession, LiveKitRoom } from "@livekit/react-native";
import type { Session } from "@supabase/supabase-js";
import { mobileSupabase } from "./supabase";

type Source = "camera" | "screen";
type LiveCredentials = { streamId: string; roomName: string; serverUrl: string; token: string };
type Quality = "720p" | "1080p";
const games = ["Minecraft", "PUBG Mobile", "Free Fire", "Mobile Legends", "Roblox"];
const streamQuality: Record<
  Quality,
  { width: number; height: number; bitrate: number; label: string }
> = {
  "720p": { width: 1280, height: 720, bitrate: 2_500_000, label: "HD · 720p" },
  "1080p": { width: 1920, height: 1080, bitrate: 4_500_000, label: "Full HD · 1080p" },
};

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [register, setRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [title, setTitle] = useState("");
  const [game, setGame] = useState(games[0]);
  const [source, setSource] = useState<Source>("camera");
  const [quality, setQuality] = useState<Quality>("720p");
  const [live, setLive] = useState<LiveCredentials | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!mobileSupabase) {
      setReady(true);
      return;
    }
    let alive = true;
    void mobileSupabase.auth.getSession().then(({ data }) => {
      if (alive) {
        setSession(data.session);
        setReady(true);
      }
    });
    const { data: listener } = mobileSupabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
    });
    void AudioSession.startAudioSession().catch(() => undefined);
    return () => {
      alive = false;
      listener.subscription.unsubscribe();
      void AudioSession.stopAudioSession();
    };
  }, []);

  async function authenticate() {
    if (!mobileSupabase) return;
    setBusy(true);
    setNotice("");
    try {
      if (register) {
        const { data, error } = await mobileSupabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { display_name: displayName.trim() } },
        });
        if (error) throw error;
        if (!data.session)
          setNotice("Conta criada. Confirma o endereço de email e depois inicia sessão.");
      } else {
        const { error } = await mobileSupabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Não foi possível autenticar.");
    } finally {
      setBusy(false);
    }
  }

  async function startLive() {
    if (!mobileSupabase || !session) return;
    if (!title.trim()) {
      setNotice("Escreve um título para a live.");
      return;
    }
    if (Platform.OS === "ios" && source === "screen") {
      setNotice(
        "No iPhone, a transmissão do ecrã necessita da extensão ReplayKit do iOS. A configuração nativa ainda está pendente.",
      );
      return;
    }
    setBusy(true);
    setNotice("A preparar a transmissão…");
    try {
      const name =
        displayName.trim() ||
        String(session.user.user_metadata.display_name ?? email.split("@")[0]);
      const { data, error } = await mobileSupabase.functions.invoke("live-session", {
        body: { action: "start", creatorName: name, title: title.trim(), game, source },
      });
      if (error) throw new Error(error.message || "Não foi possível iniciar a transmissão.");
      if (!data?.token || !data?.serverUrl || !data?.streamId)
        throw new Error(data?.error || "Resposta inválida do serviço de live.");
      setLive(data as LiveCredentials);
      setNotice("A ligar ao LiveKit…");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Não foi possível iniciar a transmissão.");
    } finally {
      setBusy(false);
    }
  }

  async function stopLive() {
    if (!mobileSupabase || !live) {
      setLive(null);
      return;
    }
    setBusy(true);
    try {
      await mobileSupabase.functions.invoke("live-session", {
        body: { action: "end", streamId: live.streamId },
      });
    } finally {
      setLive(null);
      setBusy(false);
      setNotice("A transmissão foi terminada.");
    }
  }

  async function markStarted() {
    if (!mobileSupabase || !live) return;
    const { error } = await mobileSupabase.functions.invoke("live-session", {
      body: { action: "started", streamId: live.streamId },
    });
    setNotice(
      error
        ? "Ligação estabelecida; não foi possível atualizar o feed."
        : "Estás ao vivo no Egg Arcade.",
    );
  }

  const selectedQuality = streamQuality[quality];

  if (!ready)
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#62c8ff" />
        <Text style={styles.subtle}>A carregar Egg Arcade…</Text>
      </View>
    );
  if (!mobileSupabase)
    return (
      <View style={styles.center}>
        <Text style={styles.logo}>EGG ARCADE</Text>
        <Text style={styles.title}>Configuração necessária</Text>
        <Text style={styles.subtle}>
          Define EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY no ficheiro .env.
        </Text>
      </View>
    );

  return (
    <SafeAreaView style={styles.safe}>
      {live ? (
        <LiveKitRoom
          serverUrl={live.serverUrl}
          token={live.token}
          connect
          audio
          video={
            source === "camera"
              ? {
                  resolution: {
                    width: selectedQuality.width,
                    height: selectedQuality.height,
                    frameRate: 30,
                  },
                }
              : false
          }
          screen={
            source === "screen"
              ? {
                  resolution: {
                    width: selectedQuality.width,
                    height: selectedQuality.height,
                    frameRate: 30,
                  },
                  audio: true,
                }
              : false
          }
          options={{
            adaptiveStream: { pixelDensity: "screen" },
            dynacast: true,
            publishDefaults: {
              videoEncoding: { maxBitrate: selectedQuality.bitrate, maxFramerate: 30 },
              screenShareEncoding: { maxBitrate: selectedQuality.bitrate, maxFramerate: 30 },
              simulcast: false,
            },
          }}
          onConnected={() => {
            void markStarted();
          }}
          onDisconnected={() => {
            if (live) setNotice("A ligação terminou.");
          }}
          onError={(error) => setNotice(`Erro de transmissão: ${error.message}`)}
        >
          <View style={styles.liveStage}>
            <View style={styles.liveMark}>
              <View style={styles.dot} />
              <Text style={styles.liveMarkText}>AO VIVO NO EGG ARCADE</Text>
            </View>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.subtle}>
              {game} · {source === "camera" ? "Câmara e microfone" : "Ecrã do jogo e microfone"}
            </Text>
            <Text style={styles.notice}>{notice}</Text>
            <Pressable
              style={[styles.button, styles.stopButton]}
              onPress={() => void stopLive()}
              disabled={busy}
            >
              <Text style={styles.buttonText}>{busy ? "A terminar…" : "Terminar transmissão"}</Text>
            </Pressable>
          </View>
        </LiveKitRoom>
      ) : (
        <KeyboardAvoidingView
          style={styles.fill}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text style={styles.logo}>EGG ARCADE</Text>
            <Text style={styles.kicker}>TRANSMISSÃO MÓVEL</Text>
            <Text style={styles.title}>
              {session ? "Começar uma live" : register ? "Criar conta" : "Iniciar sessão"}
            </Text>
            <Text style={styles.subtle}>
              {session
                ? "A live será publicada no feed da Egg Arcade."
                : "Usa a tua conta Egg Arcade para publicar uma transmissão."}
            </Text>

            {!session ? (
              <View style={styles.card}>
                {register && (
                  <Field
                    label="Nome de jogador"
                    value={displayName}
                    onChangeText={setDisplayName}
                    placeholder="O teu nome"
                  />
                )}
                <Field
                  label="Email"
                  value={email}
                  onChangeText={setEmail}
                  placeholder="nome@email.com"
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
                <Field
                  label="Palavra-passe"
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Pelo menos 6 caracteres"
                  secureTextEntry
                />
                <Pressable
                  style={[styles.button, busy && styles.disabled]}
                  onPress={() => void authenticate()}
                  disabled={busy}
                >
                  {busy ? (
                    <ActivityIndicator color="#07131f" />
                  ) : (
                    <Text style={styles.buttonText}>{register ? "Criar conta" : "Entrar"}</Text>
                  )}
                </Pressable>
                <Pressable
                  onPress={() => {
                    setRegister(!register);
                    setNotice("");
                  }}
                >
                  <Text style={styles.link}>
                    {register ? "Já tens conta? Inicia sessão" : "Ainda não tens conta? Regista-te"}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.card}>
                <Text style={styles.account}>Sessão iniciada como {session.user.email}</Text>
                <Field
                  label="Nome na transmissão"
                  value={displayName || String(session.user.user_metadata.display_name ?? "")}
                  onChangeText={setDisplayName}
                  placeholder="Nome de jogador"
                />
                <Field
                  label="Título da live"
                  value={title}
                  onChangeText={setTitle}
                  placeholder="A minha partida ao vivo"
                  maxLength={100}
                />
                <Text style={styles.fieldLabel}>Jogo</Text>
                <View style={styles.chips}>
                  {games.map((item) => (
                    <Pressable
                      key={item}
                      onPress={() => setGame(item)}
                      style={[styles.chip, game === item && styles.chipSelected]}
                    >
                      <Text style={[styles.chipText, game === item && styles.chipTextSelected]}>
                        {item}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.fieldLabel}>O que vais transmitir?</Text>
                <View style={styles.modeRow}>
                  <Pressable
                    style={[styles.mode, source === "camera" && styles.modeSelected]}
                    onPress={() => setSource("camera")}
                  >
                    <Text style={styles.modeTitle}>Câmara</Text>
                    <Text style={styles.modeSub}>Câmara + microfone</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.mode, source === "screen" && styles.modeSelected]}
                    onPress={() => setSource("screen")}
                  >
                    <Text style={styles.modeTitle}>Ecrã do jogo</Text>
                    <Text style={styles.modeSub}>Captura nativa</Text>
                  </Pressable>
                </View>
                <Text style={styles.fieldLabel}>Qualidade da transmissão</Text>
                <View style={styles.qualityRow}>
                  {(Object.keys(streamQuality) as Quality[]).map((item) => (
                    <Pressable
                      key={item}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: quality === item }}
                      style={[
                        styles.qualityOption,
                        quality === item && styles.qualityOptionSelected,
                      ]}
                      onPress={() => setQuality(item)}
                    >
                      <Text
                        style={[
                          styles.qualityTitle,
                          quality === item && styles.qualityTitleSelected,
                        ]}
                      >
                        {streamQuality[item].label}
                      </Text>
                      <Text style={styles.qualitySub}>
                        {item === "720p" ? "Recomendado · ~2,5 Mbps" : "Mais detalhe · ~4,5 Mbps"}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.qualityHint}>
                  A rede e o dispositivo podem limitar a resolução efetiva. 1080p consome mais dados
                  e bateria.
                </Text>
                {source === "screen" && Platform.OS === "ios" && (
                  <Text style={styles.warning}>
                    A captura do ecrã no iPhone precisa de uma extensão ReplayKit nativa antes de
                    poder ser usada.
                  </Text>
                )}
                <Pressable
                  style={[styles.button, busy && styles.disabled]}
                  onPress={() => void startLive()}
                  disabled={busy}
                >
                  {busy ? (
                    <ActivityIndicator color="#07131f" />
                  ) : (
                    <Text style={styles.buttonText}>Iniciar live no Egg Arcade</Text>
                  )}
                </Pressable>
                <Pressable onPress={() => void mobileSupabase?.auth.signOut()}>
                  <Text style={styles.link}>Terminar sessão</Text>
                </Pressable>
              </View>
            )}
            {!!notice && (
              <Text accessibilityRole="alert" style={styles.notice}>
                {notice}
              </Text>
            )}
            <Text style={styles.footer}>As chaves LiveKit ficam no backend, nunca nesta app.</Text>
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

function Field(props: React.ComponentProps<typeof TextInput> & { label: string }) {
  const { label, ...inputProps } = props;
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput {...inputProps} style={styles.input} placeholderTextColor="#8097a9" />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#07131f" },
  fill: { flex: 1 },
  center: {
    flex: 1,
    backgroundColor: "#07131f",
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
    gap: 12,
  },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 24,
    paddingTop: 34,
    paddingBottom: 36,
  },
  logo: { color: "#63caff", fontSize: 13, fontWeight: "900", letterSpacing: 3, marginBottom: 28 },
  kicker: { color: "#7fd5ff", fontSize: 10, fontWeight: "900", letterSpacing: 2, marginBottom: 8 },
  title: { color: "#f3f8fc", fontSize: 27, fontWeight: "900", marginBottom: 8 },
  subtle: { color: "#9bb2c3", fontSize: 13, lineHeight: 20, marginBottom: 20 },
  card: {
    backgroundColor: "#0e2030",
    borderWidth: 1,
    borderColor: "#23445b",
    borderRadius: 18,
    padding: 18,
    gap: 14,
  },
  field: { gap: 7 },
  fieldLabel: { color: "#cfe0ec", fontSize: 12, fontWeight: "800", marginBottom: 7 },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: "#355268",
    backgroundColor: "#081724",
    color: "#f3f8fc",
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  button: {
    minHeight: 48,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#66ceff",
    borderRadius: 11,
    marginTop: 6,
  },
  disabled: { opacity: 0.6 },
  buttonText: { color: "#07131f", fontWeight: "900", fontSize: 14 },
  link: {
    color: "#82d5ff",
    fontSize: 12,
    textAlign: "center",
    paddingVertical: 8,
    fontWeight: "700",
  },
  account: { color: "#9fb8c9", fontSize: 12, marginBottom: 2 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  chip: {
    borderWidth: 1,
    borderColor: "#355268",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#091825",
  },
  chipSelected: { borderColor: "#62caff", backgroundColor: "#12344a" },
  chipText: { color: "#a9bdcb", fontSize: 11, fontWeight: "700" },
  chipTextSelected: { color: "#a3e2ff" },
  modeRow: { flexDirection: "row", gap: 9 },
  mode: {
    flex: 1,
    padding: 12,
    borderWidth: 1,
    borderColor: "#355268",
    borderRadius: 11,
    backgroundColor: "#091825",
    gap: 4,
  },
  modeSelected: { borderColor: "#62caff", backgroundColor: "#12344a" },
  modeTitle: { color: "#f1f7fb", fontSize: 12, fontWeight: "900" },
  modeSub: { color: "#99b1c1", fontSize: 10, lineHeight: 14 },
  qualityRow: { flexDirection: "row", gap: 9 },
  qualityOption: {
    flex: 1,
    padding: 12,
    borderWidth: 1,
    borderColor: "#355268",
    borderRadius: 11,
    backgroundColor: "#091825",
    gap: 5,
  },
  qualityOptionSelected: { borderColor: "#62caff", backgroundColor: "#12344a" },
  qualityTitle: { color: "#a9bdcb", fontSize: 11, fontWeight: "900" },
  qualityTitleSelected: { color: "#a3e2ff" },
  qualitySub: { color: "#99b1c1", fontSize: 9, lineHeight: 13 },
  qualityHint: { color: "#829aaa", fontSize: 10, lineHeight: 15, marginTop: -8 },
  warning: {
    color: "#f6d38b",
    fontSize: 11,
    lineHeight: 16,
    padding: 10,
    borderRadius: 8,
    backgroundColor: "#382d1833",
  },
  notice: { color: "#c9d9e4", fontSize: 12, lineHeight: 18, textAlign: "center", marginTop: 13 },
  footer: { color: "#6f8798", fontSize: 10, textAlign: "center", marginTop: 24 },
  liveStage: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 12,
    backgroundColor: "#07131f",
  },
  liveMark: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderWidth: 1,
    borderColor: "#28516a",
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 11,
    marginBottom: 7,
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#35d68c" },
  liveMarkText: { color: "#a6ddf5", fontSize: 9, fontWeight: "900", letterSpacing: 1 },
  stopButton: { backgroundColor: "#ec6883", marginTop: 16 },
});
