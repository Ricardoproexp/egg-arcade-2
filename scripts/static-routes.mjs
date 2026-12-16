import { mkdir, copyFile } from "node:fs/promises";
for (const route of [
  "ao-vivo",
  "chat",
  "comunidades",
  "descobrir",
  "perfil",
  "publicacao",
  "loja",
  "pesquisar",
  "admin",
]) {
  await mkdir(`dist/${route}`, { recursive: true });
  await copyFile("dist/index.html", `dist/${route}/${route}.html`);
}
