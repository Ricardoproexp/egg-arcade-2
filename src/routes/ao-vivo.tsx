import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/ao-vivo")({
  validateSearch: (search: Record<string, unknown>): { live?: string } => {
    const live = search["live"];
    return typeof live === "string" ? { live } : {};
  },
  head: () => ({
    meta: [
      { title: "Ao vivo · Egg Arcade" },
      {
        name: "description",
        content: "Egg Arcade — o teu espaço para jogos, conversas e comunidade.",
      },
      { property: "og:title", content: "Ao vivo · Egg Arcade" },
      {
        property: "og:description",
        content: "Egg Arcade — o teu espaço para jogos, conversas e comunidade.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => null,
});
