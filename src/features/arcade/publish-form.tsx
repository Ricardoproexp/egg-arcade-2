import { useRef, useState, type FormEvent } from "react";
import { ImagePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { games, validImage } from "./store";

export type PublishDraft = { text: string; game: string; image: string };

/**
 * Post composer kept in its own component so typing only re-renders this form instead of the
 * whole arcade shell (every keystroke used to re-render the entire page tree).
 */
export function PublishForm({
  initialDraft = { text: "", game: "Geral", image: "" },
  onDraftChange,
  onNotice,
  onPublish,
}: {
  initialDraft?: PublishDraft;
  onDraftChange?: (draft: PublishDraft) => void;
  onNotice: (message: string) => void;
  onPublish: (draft: PublishDraft) => void;
}) {
  const [text, setText] = useState(initialDraft.text);
  const [game, setGame] = useState(initialDraft.game);
  const [image, setImage] = useState(initialDraft.image);
  const draftRef = useRef<PublishDraft>(initialDraft);
  function commit(next: PublishDraft) {
    draftRef.current = next;
    onDraftChange?.(next);
  }
  function chooseImage(file?: File) {
    if (!file) return;
    if (!validImage(file)) {
      onNotice("Escolhe uma imagem JPEG, PNG ou WebP até 2 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      setImage(reader.result);
      commit({ ...draftRef.current, image: reader.result });
    };
    reader.onerror = () => onNotice("Não foi possível ler a imagem.");
    reader.readAsDataURL(file);
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    onPublish({ text: text.trim(), game, image });
  }
  return (
    <form className="arcade-form" onSubmit={submit}>
      <label>
        O que queres partilhar?
        <textarea
          required
          maxLength={2000}
          rows={5}
          placeholder="Conta-nos a tua próxima aventura…"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            commit({ ...draftRef.current, text: e.target.value });
          }}
        />
      </label>
      <label>
        Categoria
        <select
          value={game}
          onChange={(e) => {
            setGame(e.target.value);
            commit({ ...draftRef.current, game: e.target.value });
          }}
        >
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
      {image && (
        <>
          <img className="upload-preview" src={image} alt="Imagem escolhida" />
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setImage("");
              commit({ ...draftRef.current, image: "" });
            }}
          >
            Remover imagem
          </Button>
        </>
      )}
      <Button type="submit" disabled={!text.trim()}>
        Publicar
      </Button>
    </form>
  );
}
