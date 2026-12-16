# Egg Arcade

Base de código copiada do repositório público fornecido pelo utilizador e adaptada à identidade **Egg Arcade**: interface preto/azul, logótipo original de ovo estrelado e arte de comunidade própria.

## Executar localmente

```bash
npm install
npm run dev -- --host 0.0.0.0
```

Testes: `npm test` · Build: `npm run build`.

## Funcionalidades presentes

- Navegação por Feed, Ao vivo, Descobrir, Comunidades, Chat, Perfil, Pesquisa e Publicação.
- Registo e login guardados no browser atual; perfis e preferências no armazenamento do browser.
- Publicações, pesquisa, seguir, comentários, guardados, comunidades e conversas locais.
- Estúdio de transmissão no browser: câmara/microfone ou partilha do ecrã, seleção de qualidade 720p/1080p e pré-visualização da live.
- App móvel Expo para transmitir do telemóvel, também com seleção de 720p/1080p; feed público e emissão segura de tokens LiveKit pelo Edge Function.
- Loja com preços por pacote: 100 moedas por 1,99 €, até 10 000 moedas, com 500 moedas adicionais nesse pacote. O saldo não tem valor monetário e não há cobrança.

## Limites atuais

Contas, perfis, publicações, conversas, seguimentos e saldo da loja ainda são guardados localmente; não sincronizam entre utilizadores nem dispositivos. O estúdio de live usa autenticação Supabase separada da conta local do site. As mensagens não são entregues ao destinatário e as notificações recebidas ainda não estão implementadas. A loja apresenta preços, mas não aceita pagamentos reais; o saldo só existe neste browser. As credenciais LiveKit estão configuradas, mas ainda falta validar uma transmissão ponta a ponta em dispositivo e browser. A captura de ecrã no iOS ainda exige uma extensão ReplayKit. O chat da live e a contagem de espectadores também não estão sincronizados. Ver `LIVE-STREAMING.md` para o estado e configuração.
