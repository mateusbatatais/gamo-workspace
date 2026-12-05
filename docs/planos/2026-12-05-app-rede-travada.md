# Plano: app não fica carregando para sempre em rede travada (2026-12-05)

> Plano para executar no Antigravity. O Claude conferiu no código em 2026-12-05 e vai **revisar** a
> entrega. Tarefa no admin: **#287**.

## Contexto

- **Caso de hoje:** um usuário Android tentou entrar no app com e-mail e senha e recebeu
  `Firebase: Error (auth/network-request-failed)`. No PC funcionou. Desligou e religou a internet do
  celular e o app voltou a funcionar.
- **Caso de 2026-11-10:** o app não carregava nada no Wi-Fi de casa. O site funcionava no PC e no
  celular, e o app funcionava no 4G. A causa era o IPv6 instável daquele Wi-Fi: o app Android ficava
  preso tentando IPv6, enquanto o navegador passava para IPv4 sozinho. Na época desligamos o IPv6 da
  zona `gamo.games` no Cloudflare. O login, porém, vai para o servidor do Google (Firebase), cujo IPv6
  não controlamos.
- **Já feito** (gamo-app `89d4898`): o login mostra uma mensagem clara quando falta rede e registra o
  evento `login_error` no Analytics. Isso **não** faz parte desta tarefa e não deve ser refeito.

## Como está hoje (conferido)

- `services/apiClient.ts` e `services/api/client.ts` (são dois clientes, mantidos em sincronia):
  `timeout: 60000`, adapter `fetch`, e até **4 novas tentativas** quando a falha é de rede, com
  espera de 300/600/900/1200 ms entre elas.
  - **Pior caso:** 5 × 60 s ≈ **5 minutos** carregando antes de o usuário ver qualquer erro.
- `services/auth/session.ts`: renovação do token com timeout de 60 s.
- Firebase JS SDK 12 (`firebase/auth`): usa o `fetch` do React Native e desiste sozinho após cerca de
  30 s, com `auth/network-request-failed`.
- Versões: React Native 0.88.1, Expo 58, app 1.0.103.

**Hipótese a confirmar antes de codar (Etapa 0):** no Android, o `fetch` do React Native passa pelo
OkHttp do próprio RN, que vem **sem timeout de conexão** (`connectTimeout = 0`). O OkHttp sabe tentar
o próximo endereço (IPv4) quando a conexão com o primeiro (IPv6) falha, mas sem timeout ele fica
esperando o IPv6 para sempre, até o timeout de fora (do axios ou do Firebase) cancelar tudo. Se for
isso, um timeout de conexão de cerca de 10 s no OkHttp resolve a causa, para a API e para o login do
Firebase de uma vez, porque os dois usam o mesmo OkHttp.

## Regras (obrigatórias)

- Ler `AGENTS.md` (raiz), `COMECE-AQUI.md` e `gamo-app/AGENTS.md`.
- Uma etapa por vez, com teste junto. **Mostre o desenho de cada etapa ao Mateus e espere o ok.**
- Suíte inteira do gamo-app ao fim de cada etapa (`npx jest`), mais `npx tsc --noEmit`.
- Commit seletivo (nunca `git add -A`), sem `--no-verify`, **sem push**, **sem OTA**, **sem build**.
- Sem `any`; código em inglês, comentários e textos em português; i18n em pt-BR e en.
- No app, nunca `.test.tsx` dentro de `app/`.
- Não mexer no que já foi feito no `89d4898` (mensagens de erro do login).

---

## Etapa 0: confirmar a causa (sem código de produção)

1. No código do React Native 0.88.1 (`node_modules/react-native/ReactAndroid/...`), conferir:
   - `OkHttpClientProvider`: quais timeouts o cliente padrão usa;
   - `NetworkingModule`: o `timeout` de uma requisição vira timeout de conexão do OkHttp? E o
     `fetch`, que não manda `timeout`, fica com 0?
   - se existe `OkHttpClientProvider.setOkHttpClientFactory(...)` para trocar o cliente.
2. Conferir no axios 1.x como o adapter `fetch` aplica o `timeout` (AbortController?) e se o abort
   realmente cancela a chamada no OkHttp.
3. **Entregar ao Mateus:** um resumo curto do que foi confirmado ou descartado, com arquivo e linha.
   Se a hipótese cair, parar e propor outro caminho antes de seguir.

## Etapa 1: parte nativa (vai junto com o próximo build das lojas)

- Criar um config plugin `plugins/withOkHttpTimeouts.js`, no mesmo padrão dos plugins que já existem
  em `plugins/`, e registrá-lo no `app.config.ts`. Ele instala, no `MainApplication`, uma
  `OkHttpClientFactory` que **parte do cliente padrão do RN** (mantendo cookie jar e o que mais o RN
  configura) e só define:
  - `connectTimeout`: cerca de 10 s;
  - `retryOnConnectionFailure(true)`, que já é o padrão; não deixar desligado.
  - **Não** mexer em `readTimeout`/`writeTimeout`: upload de vídeo e ROM é longo.
- Comentário no plugin explicando o porquê: os casos de 2026-11-10 e 2026-12-05, o IPv6 e o fato de
  isso servir também para o Firebase.
- iOS: só conferir se é preciso algo (a URLSession já tenta IPv4 e IPv6 em paralelo, o "happy
  eyeballs"). Se não for, registrar isso num comentário e não mexer.
- **Teste:** rodar `npx expo prebuild --platform android --no-install` numa cópia temporária, ou no
  modo que o projeto já usa, e mostrar o trecho gerado do `MainApplication`. Não commitar a pasta
  `android/` se ela não for versionada hoje.
- Isso **não vai por OTA**: só chega com o build seguinte ao 1.0.103.

## Etapa 2: parte JS (pode ir num OTA, quando o Mateus liberar)

Objetivo: em rede travada, o usuário vê erro em segundos, e não em minutos. Em rede lenta mas
funcionando, nada quebra.

1. **Orçamento total por requisição**, em vez de 60 s × 5 tentativas:
   - leituras (GET): timeout por tentativa de cerca de 15 s e novas tentativas só enquanto o tempo
     total não passar de cerca de 30 s;
   - escritas comuns: mesma regra (o `X-Idempotency-Key` já torna a nova tentativa segura);
   - **uploads** (imagem, vídeo, importação por planilha, ROM da Arena) mantêm timeout longo. Achar
     no código quais chamadas são upload (`grep` por `multipart`/`FormData` nos hooks e services) e
     garantir que elas passem um `timeout` próprio, ou que a regra as reconheça.
   - Os números são sugestão: proponha os seus com justificativa.
2. **Tirar a duplicação:** a lógica de novas tentativas está copiada em `services/apiClient.ts` e
   `services/api/client.ts` ("mantido em sincronia"). Extrair a política (tempos, número de
   tentativas, quando tentar de novo) para um módulo só, usado pelos dois. Não unificar os dois
   clientes nesta tarefa.
3. `services/auth/session.ts`: a renovação do token segue a mesma lógica? Ajustar só se fizer sentido,
   sem mudar a regra de "falha de rede não desloga".
4. **Testes Jest:** a política (cálculo do orçamento, upload com timeout longo, sem nova tentativa
   depois de estourar o tempo) e os dois clientes usando o mesmo módulo. Atualizar os testes que já
   existem em `services/apiClient.test.ts` e `services/api/client.test.ts` se os números mudarem.

## Etapa 3: o usuário vê que é a rede (opcional; perguntar ao Mateus antes)

- Hoje, quando as novas tentativas acabam, o `services/api/client.ts` avisa o `MaintenanceContext`.
  Conferir o que o usuário vê nesse caso. Se for "manutenção" quando na verdade a internet dele está
  ruim, propor um texto que diga para conferir a conexão. É o mesmo texto do login: "desligue e
  ligue o Wi-Fi ou use os dados móveis".

---

## Entrega

- Commits por etapa no gamo-app (e o plano atualizado, se mudar algo).
- Uma mensagem final ao Mateus com:
  - o resultado da Etapa 0 (causa confirmada ou não);
  - os números escolhidos (timeouts e orçamento) e o motivo;
  - quais etapas vão por OTA e quais precisam de build;
  - **como testar à mão** num Android: por exemplo, forçar falha só no IPv6 (roteador ou hotspot com
    IPv6 quebrado), ou, se não for viável, o melhor teste que dá para fazer.
- **Não** concluir a tarefa #287 no admin: o Claude revisa antes. Depois do ok, comentar o andamento
  com `node tools/gamo-admin.mjs tasks comment 287 "..."`.
