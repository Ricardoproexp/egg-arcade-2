import { useRef, useState, type FormEvent } from "react";
import { ImagePlus, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChatMedia, attachmentTypes, validChatAttachment } from "./chat-attachments";

/**
 * Message composer kept in its own component so typing re-renders only the composer instead of the
 * whole chat page (conversation list, message log and header). Mount it with `key={threadId}` so a
 * new draft starts empty when the conversation changes.
 */
export function ChatComposer({
  onSend,
}: {
  onSend: (text: string, attachment: File | null) => Promise<"sent" | "failed" | "stale">;
}) {
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState("");
  const [sending, setSending] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  function chooseAttachment(file?: File) {
    if (!file) return;
    if (!validChatAttachment(file)) {
      setUploadError("Escolhe uma imagem JPEG, PNG, WebP ou GIF, ou um vídeo MP4/WebM, até 25 MB.");
      return;
    }
    setAttachment(file);
    setUploadError("");
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (sending || (!text && !attachment)) return;
    setSending(true);
    setUploadError("");
    try {
      const result = await onSend(text, attachment);
      if (result === "sent") {
        setDraft("");
        setAttachment(null);
      } else if (result === "failed") {
        setUploadError(
          "Não foi possível guardar o anexo. Verifica o espaço disponível e tenta novamente.",
        );
      }
    } finally {
      setSending(false);
    }
  }
  return (
    <>
      {attachment && (
        <div className="chat-attachment-preview">
          <ChatMedia file={attachment} />
          <span>{attachment.name}</span>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Remover anexo"
            disabled={sending}
            onClick={() => setAttachment(null)}
          >
            <X />
          </Button>
        </div>
      )}
      {uploadError && (
        <p className="chat-upload-error" role="alert">
          {uploadError}
        </p>
      )}
      <form className="message-form" onSubmit={submit}>
        <input
          ref={fileInput}
          type="file"
          accept={attachmentTypes}
          aria-label="Selecionar imagem ou vídeo"
          hidden
          onChange={(e) => {
            chooseAttachment(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Adicionar imagem ou vídeo"
          disabled={sending}
          onClick={() => fileInput.current?.click()}
        >
          <ImagePlus />
        </Button>
        <input
          aria-label="Mensagem"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Escreve uma mensagem…"
          maxLength={1000}
        />
        <Button
          type="submit"
          size="icon"
          aria-label="Enviar mensagem"
          disabled={sending || (!draft.trim() && !attachment)}
        >
          <Send />
        </Button>
      </form>
    </>
  );
}
