import { useEffect, useRef, useState } from "react";
import { Camera, Circle, Download, Monitor, Square, Video } from "lucide-react";
import { Button } from "@/components/ui/button";

type Source = "camera" | "screen";
type Quality = "720p" | "1080p";
const presets: Record<Quality, { width: number; height: number; label: string }> = {
  "720p": { width: 1280, height: 720, label: "HD · 720p" },
  "1080p": { width: 1920, height: 1080, label: "Full HD · 1080p" },
};
function captureMessage(error: unknown, source: Source) {
  const name = error && typeof error === "object" && "name" in error ? String(error.name) : "";
  if (name === "NotAllowedError")
    return source === "screen"
      ? "A partilha foi recusada ou cancelada. Permite a partilha no navegador e tenta novamente."
      : "A permissão de câmara/microfone foi recusada. Permite o acesso nas definições do navegador.";
  if (name === "NotFoundError")
    return source === "camera"
      ? "Não foi encontrada uma câmara ou um microfone neste dispositivo."
      : "Não foi encontrada uma janela ou ecrã para partilhar.";
  if (name === "NotReadableError")
    return "A câmara ou o microfone já estão a ser usados por outra aplicação. Fecha-a e tenta novamente.";
  return source === "screen"
    ? "Não foi possível partilhar o ecrã. Verifica a compatibilidade e as permissões do navegador."
    : "Não foi possível aceder à câmara/microfone. Verifica as permissões do navegador.";
}

export function Recorder() {
  const [source, setSource] = useState<Source>("camera");
  const [quality, setQuality] = useState<Quality>("720p");
  const [active, setActive] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");
  const [downloadUrl, setDownloadUrl] = useState("");
  const [resolution, setResolution] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const objectUrl = useRef("");
  const mediaDevices = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
  const cameraSupported = typeof mediaDevices?.getUserMedia === "function";
  const screenSupported = typeof mediaDevices?.getDisplayMedia === "function";
  const recorderSupported = typeof MediaRecorder !== "undefined";

  function stopCapture() {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    setActive(false);
    setResolution("");
  }

  useEffect(
    () => () => {
      stream.current?.getTracks().forEach((track) => track.stop());
      if (recorder.current?.state === "recording") recorder.current.stop();
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    },
    [],
  );

  async function preview(nextSource: Source) {
    setError("");
    setDownloadUrl("");
    if (objectUrl.current) {
      URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = "";
    }
    stopCapture();
    try {
      if (!mediaDevices)
        throw new Error(
          "Este navegador não disponibiliza captura de vídeo. Atualiza o navegador e abre o Egg Arcade numa página segura (HTTPS).",
        );
      if (nextSource === "screen" && !screenSupported)
        throw new Error(
          "Este navegador ou esta janela não permite partilhar o ecrã. Abre o Egg Arcade num separador completo num computador com Chrome, Edge ou Firefox, ou usa a app móvel para transmitir o ecrã do jogo.",
        );
      if (nextSource === "camera" && !cameraSupported)
        throw new Error(
          "Este navegador não permite aceder à câmara. Atualiza o navegador e verifica as permissões do site.",
        );
      const preset = presets[quality];
      const nextStream =
        nextSource === "camera"
          ? await mediaDevices.getUserMedia({
              video: {
                width: { ideal: preset.width },
                height: { ideal: preset.height },
                frameRate: { ideal: 30 },
              },
              audio: true,
            })
          : await mediaDevices.getDisplayMedia({ video: true, audio: true });
      if (nextSource === "screen") {
        try {
          await nextStream.getVideoTracks()[0]?.applyConstraints({
            width: { ideal: preset.width },
            height: { ideal: preset.height },
            frameRate: { ideal: 30 },
          });
        } catch {
          /* The browser or shared display may provide a different resolution. */
        }
      }
      stream.current = nextStream;
      setSource(nextSource);
      if (video.current) {
        video.current.srcObject = nextStream;
        void video.current.play().catch(() => undefined);
      }
      const settings = nextStream.getVideoTracks()[0]?.getSettings();
      if (settings?.width && settings.height)
        setResolution(`${settings.width} × ${settings.height}`);
      setActive(true);
      nextStream.getVideoTracks()[0]?.addEventListener(
        "ended",
        () => {
          setActive(false);
          if (recorder.current?.state === "recording") recorder.current.stop();
        },
        { once: true },
      );
    } catch (captureError) {
      stopCapture();
      setError(captureMessage(captureError, nextSource));
    }
  }

  function startRecording() {
    if (!stream.current) {
      setError("Escolhe primeiro a câmara ou o ecrã para iniciar a pré-visualização.");
      return;
    }
    if (typeof MediaRecorder === "undefined") {
      setError("A gravação não é suportada neste navegador.");
      return;
    }
    try {
      chunks.current = [];
      const mimeType = [
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp8,opus",
        "video/webm",
      ].find((type) => MediaRecorder.isTypeSupported(type));
      const nextRecorder = new MediaRecorder(stream.current, mimeType ? { mimeType } : undefined);
      recorder.current = nextRecorder;
      nextRecorder.ondataavailable = (event) => {
        if (event.data.size) chunks.current.push(event.data);
      };
      nextRecorder.onstop = () => {
        if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
        const blob = new Blob(chunks.current, { type: nextRecorder.mimeType || "video/webm" });
        objectUrl.current = URL.createObjectURL(blob);
        setDownloadUrl(objectUrl.current);
        setRecording(false);
      };
      nextRecorder.start(1000);
      setRecording(true);
      setError("");
    } catch {
      setError("Não foi possível começar a gravação neste navegador.");
    }
  }

  return (
    <div className="recorder-studio">
      <div className="studio-intro">
        <span className="studio-kicker">
          <Video size={14} /> GRAVAÇÃO LOCAL
        </span>
        <h2>Grava os teus melhores momentos</h2>
        <p>
          Escolhe a câmara ou o ecrã, revê a captura e guarda o vídeo neste dispositivo. A gravação
          não é transmitida.
        </p>
      </div>
      <div className="recorder-settings">
        <label>
          Qualidade
          <select
            value={quality}
            disabled={recording}
            onChange={(event) => {
              stopCapture();
              setQuality(event.target.value as Quality);
            }}
          >
            <option value="720p">{presets["720p"].label}</option>
            <option value="1080p">{presets["1080p"].label}</option>
          </select>
        </label>
        <div className="recorder-source" role="group" aria-label="Fonte da gravação">
          <Button
            type="button"
            variant={source === "camera" ? "default" : "secondary"}
            disabled={recording || !cameraSupported}
            title={
              cameraSupported ? "Pré-visualizar câmara" : "Câmara indisponível neste navegador"
            }
            onClick={() => void preview("camera")}
          >
            <Camera />
            Câmara
          </Button>
          <Button
            type="button"
            variant={source === "screen" ? "default" : "secondary"}
            disabled={recording || !screenSupported}
            title={
              screenSupported
                ? "Pré-visualizar ecrã"
                : "Partilha de ecrã indisponível neste navegador ou janela"
            }
            onClick={() => void preview("screen")}
          >
            <Monitor />
            Ecrã
          </Button>
        </div>
      </div>
      {!screenSupported && (
        <p className="recorder-compatibility" role="note">
          Este navegador ou janela não disponibiliza partilha de ecrã. Tenta num separador completo
          de um computador com Chrome, Edge ou Firefox. Para transmitir o ecrã de um jogo no
          telemóvel, usa a app nativa Egg Arcade.
        </p>
      )}
      {!cameraSupported && (
        <p className="recorder-compatibility" role="note">
          A captura de câmara não está disponível neste navegador. Abre o Egg Arcade num navegador
          atualizado e permite o acesso à câmara.
        </p>
      )}
      <div className="preview recorder-preview">
        <video ref={video} autoPlay muted playsInline aria-label="Pré-visualização da gravação" />
        {!active && (
          <span>
            <Video />
            <strong>Sem pré-visualização</strong>
            <small>Escolhe uma fonte para começar.</small>
          </span>
        )}
        {active && (
          <div className="studio-quality-badge">
            {presets[quality].label}
            {resolution ? ` · ${resolution}` : ""}
          </div>
        )}
        {recording && (
          <div className="studio-live-badge recorder-badge">
            <i /> A GRAVAR
          </div>
        )}
      </div>
      {!recorderSupported && (
        <p className="recorder-compatibility" role="note">
          Este navegador não suporta gravação local de vídeo. Atualiza o navegador ou usa outro
          compatível.
        </p>
      )}
      <div className="studio-action-row recorder-actions">
        {recording ? (
          <Button variant="destructive" onClick={() => recorder.current?.stop()}>
            <Square />
            Parar gravação
          </Button>
        ) : (
          <Button disabled={!active || !recorderSupported} onClick={startRecording}>
            <Circle />
            Gravar
          </Button>
        )}
        {downloadUrl && (
          <Button variant="secondary" asChild>
            <a href={downloadUrl} download="egg-arcade-gravacao.webm">
              <Download />
              Descarregar vídeo
            </a>
          </Button>
        )}
      </div>
      <p className="studio-local-note">
        O ficheiro é criado no browser e não fica publicado no feed.
      </p>
      {error && (
        <p role="alert" className="studio-error">
          {error}
        </p>
      )}
    </div>
  );
}
