import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { PublishForm, type PublishDraft } from "./publish-form";
import { ChatComposer } from "./chat-composer";

afterEach(cleanup);

it("keeps the publish draft inside the form so typing does not re-render the parent", () => {
  let parentRenders = 0;
  function Parent() {
    parentRenders++;
    return <PublishForm onNotice={vi.fn()} onPublish={vi.fn()} />;
  }
  render(<Parent />);
  const textarea = screen.getByRole("textbox", { name: "O que queres partilhar?" });
  fireEvent.change(textarea, { target: { value: "A" } });
  fireEvent.change(textarea, { target: { value: "A minha aventura" } });
  expect(textarea).toHaveValue("A minha aventura");
  expect(parentRenders).toBe(1);
});

it("hands the trimmed draft to the parent only on submit", () => {
  const onPublish = vi.fn();
  render(<PublishForm onNotice={vi.fn()} onPublish={onPublish} />);
  const submit = screen.getByRole("button", { name: "Publicar" });
  expect(submit).toBeDisabled();
  fireEvent.change(screen.getByRole("textbox", { name: "O que queres partilhar?" }), {
    target: { value: "  Olá Egg Arcade  " },
  });
  fireEvent.change(screen.getByRole("combobox", { name: "Categoria" }), {
    target: { value: "Roblox" },
  });
  expect(onPublish).not.toHaveBeenCalled();
  expect(submit).toBeEnabled();
  fireEvent.click(submit);
  expect(onPublish).toHaveBeenCalledWith({
    text: "Olá Egg Arcade",
    game: "Roblox",
    image: "",
  } satisfies PublishDraft);
});

it("keeps the chat draft inside the composer so typing does not re-render the parent", async () => {
  let parentRenders = 0;
  const onSend = vi.fn(async () => "sent" as const);
  function Parent() {
    parentRenders++;
    return <ChatComposer onSend={onSend} />;
  }
  render(<Parent />);
  const input = screen.getByRole("textbox", { name: "Mensagem" });
  fireEvent.change(input, { target: { value: "O" } });
  fireEvent.change(input, { target: { value: "Olá equipa" } });
  expect(input).toHaveValue("Olá equipa");
  expect(parentRenders).toBe(1);
  fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
  await vi.waitFor(() => expect(onSend).toHaveBeenCalledWith("Olá equipa", null));
  await vi.waitFor(() => expect(input).toHaveValue(""));
});

it("retains the chat draft and attachment when sending fails", async () => {
  const onSend = vi.fn(async () => "failed" as const);
  render(<ChatComposer onSend={onSend} />);
  fireEvent.change(screen.getByLabelText("Selecionar imagem ou vídeo"), {
    target: { files: [new File(["png"], "photo.png", { type: "image/png" })] },
  });
  const input = screen.getByRole("textbox", { name: "Mensagem" });
  fireEvent.change(input, { target: { value: "Com anexo" } });
  fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível guardar");
  expect(input).toHaveValue("Com anexo");
  expect(screen.getByRole("button", { name: "Remover anexo" })).toBeInTheDocument();
});
