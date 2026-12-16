import { createFileRoute } from "@tanstack/react-router";
import { AdminPage } from "../features/admin/admin-page";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Painel administrativo · Egg Arcade" },
      {
        name: "description",
        content: "Gestão de utilizadores, moderação, lives e loja do Egg Arcade.",
      },
      { property: "og:title", content: "Painel administrativo · Egg Arcade" },
      {
        property: "og:description",
        content: "Gestão de utilizadores, moderação, lives e loja do Egg Arcade.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AdminPage,
});
