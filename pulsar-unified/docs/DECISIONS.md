# Decisões Técnicas do Projeto Pulsar

**Data:** 25/10/2026  
**Task:** task-001 - Scaffold, design system e base mobile-only

## 1. Stack Tecnológica

### Framework e linguagem
- **React 19.0.0**: Framework principal, compatível com React Server Components futuras
- **TypeScript 5.8.x**: Tipagem estrita com modo `strict` ativado

### Build tools
- **Vite 6.4.x**: Build tool e dev server moderno com HMR rápido
- **Tailwind CSS 4.x**: Sistema de design com CSS-first configuration

### Dependências
- **Firebase 11.3.x**: Auth, Firestore, Hosting, Functions
- **React Router DOM 7.1.x**: Roteamento SPA
- **Zustand 5.0.x**: Gestão de estado leve (opcional para futuras necessidades)
- **clsx 2.1.x**: Utilitário para classes condicionais

### Testes
- **Vitest 3.x**: Testes unitários e componentes com API Jest-like
- **Playwright 1.50.x**: Testes E2E com suporte mobile simulado

### Linting e qualidade
- **ESLint 9.x**: Linting com regras estritas
- **Prettier 3.x**: Formatação de código
- **@tailwindcss/postcss**: Plugin PostCSS para Tailwind CSS v4

## 2. Estrutura de Diretórios

```
pulsar-codex/
├── src/
│   ├── assets/              # Imagens, ícones, fontes
│   │   ├── icons/
│   │   └── images/
│   ├── components/          # Componentes reutilizáveis
│   │   ├── ui/             # Componentes de UI base
│   │   │   ├── Button.tsx
│   │   │   ├── Card.tsx
│   │   │   ├── Chip.tsx
│   │   │   ├── Input.tsx
│   │   │   ├── Heading.tsx
│   │   │   ├── Text.tsx
│   │   │   ├── Skeleton.tsx
│   │   │   └── Toggle.tsx
│   │   ├── layout/         # Layouts e shells
│   │   │   ├── AppShell.tsx
│   │   │   └── Header.tsx
│   │   └── indicators/     # Componentes de indicadores (futuro)
│   ├── features/           # Feature modules (futuro)
│   │   ├── auth/
│   │   ├── indicators/
│   │   ├── dashboard/
│   │   └── entries/
│   ├── pages/              # Páginas/rotas
│   │   ├── onboarding/
│   │   │   ├── OnboardingPage.tsx
│   │   │   ├── OnboardingStep1.tsx
│   │   │   ├── OnboardingStep2.tsx
│   │   │   └── OnboardingStep3.tsx
│   │   ├── dashboard/
│   │   ├── indicators/
│   │   ├── saved-insights/
│   │   ├── account/
│   │   ├── settings/
│   │   └── install/
│   ├── hooks/              # Hooks personalizados
│   │   └── useFirebase.ts
│   ├── lib/                # Utilitários e bibliotecas
│   │   ├── firebase/       # Configuração e helpers Firebase
│   │   │   ├── config.ts
│   │   │   ├── context.tsx
│   │   │   ├── hooks.ts
│   │   │   └── utils.ts
│   │   ├── design/         # Design tokens e tipografia
│   │   │   ├── tokens.ts
│   │   │   └── typography.ts
│   │   └── utils/          # Utilitários gerais
│   │       ├── date.ts
│   │       └── validation.ts
│   └── styles/             # Estilos globais
│       └── globals.css
├── tests/
│   ├── e2e/                # Testes Playwright
│   └── setup.ts            # Configuração Vitest
├── public/                 # Arquivos estáticos
├── dist/                   # Build output
├── docs/                   # Documentação do projeto
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── vitest.config.ts
├── playwright.config.ts
└── tailwind.config.ts
```

## 3. Design System

### Cores (Theme Pulsar)
Baseado nas cores do design oficial exportado de Figma:

- **Primary (Pulsar brand)**: `#630ed4` (roxo intenso)
- **Primary Container**: `#7c3aed`
- **Secondary**: `#0051d5` (azul)
- **Tertiary**: `#005b3d` (verde)
- **Warning**: `#f59e0b` (âmbar, baixa confiança/amostras pequenas)
- **Surface Tint**: `#732ee4` · **Inverse Primary**: `#d2bbff`

**Autoridade da paleta:** o front matter do `design/pulsar_bio_analytics/DESIGN.md` é a fonte canônica dos tokens (cores, tipografia, raios e espaçamentos); cores nomeadas apenas na narrativa entram como tokens semânticos aditivos (ex.: `warning`). Valores numéricos usam algarismos tabulares (`font-variant-numeric: tabular-nums` em `.stat-display`), conforme a regra de Tabular Figures do design oficial. Raios `sm` (0.5rem) e `md` (1.5rem) do front matter também são expostos como tokens.

### Tipografia
- **Headings**: Space Grotesk (Google Fonts)
- **Body**: Geist (Google Fonts)
- **Label Code**: Geist (monoespaçado)

### Variáveis CSS

```css
:root {
  /* Cores */
  --primary: #630ed4;
  --secondary: #0051d5;
  --tertiary: #005b3d;
  --background: #faf8ff;
  --surface: #faf8ff;
  --on-surface: #131b2e;
  
  /* Tipografia */
  --font-family-headline-lg-mobile: 'Space Grotesk', sans-serif;
  --font-family-body-md: 'Geist', sans-serif;
  
  /* Espaçamento */
  --gutter: 1rem;
  --space-md: 0.75rem;
}
```

### Classes CSS utilitárias
- `.headline-lg-mobile`, `.headline-md`, `.body-lg`, `.body-md`, `.body-sm`
- `.label-lg`, `.label-md`, `.label-code`, `.stat-display`
- `.chip-primary`, `.chip-secondary`, `.chip-tertiary`, `.chip-surface`
- `.btn-primary`, `.btn-secondary`, `.btn-tertiary`, `.btn-text`
- `.card`, `.card-hover`
- `.input-field`
- `.mobile-only`, `.desktop-only`

## 4. Arquitetura Firebase

### Autenticação
- **Anonymous**: Primeiro acesso sem cadastro
- **Google**: Conversão para conta permanente
- **Email Link**: Conversão alternativa (passwordless)

### Firestore
Estrutura de coleções:

```
users/{uid}
├── indicators/{indicatorId}
├── entries/{entryId}
├── insights/{insightId}
├── savedInsights/{savedInsightId}
├── insightFeedback/{feedbackId}
├── pushSubscriptions/{deviceId}
└── dailySummaries/{yyyyMMdd}
```

### Hooks Firebase Personalizados
- `useFirebase`: Contexto global de autenticação
- `useUserDoc`: Listener em documento de usuário
- `useIsFirstVisit`: Verifica se é primeira visita
- `useOnboardingStatus`: Verifica status do onboarding
- `useNameRevealed`: Gerencia modo de discrição visual

## 5. Roteamento

```
/                     → Redirect para /onboarding
/onboarding           → OnboardingPage (página inicial)
/onboarding/1         → OnboardingStep1 (Fatores)
/onboarding/2         → OnboardingStep2 (Resultados)
/onboarding/3         → OnboardingStep3 (Privacidade)
/dashboard            → DashboardPage
/indicators           → IndicatorsPage
/indicators/new       → NewIndicatorPage
/indicators/:id/edit  → EditIndicatorPage
/saved-insights       → SavedInsightsPage
/account              → AccountPage
/settings             → SettingsPage
/install              → InstallPage
```

## 6. Responsividade

### Alvos principais
- **Mobile (390px)**: Samsung Galaxy S20, iPhone 12/13/14
- **Mobile LG (430px)**: iPhone 14 Pro Max, Pixel 7 Pro
- **Desktop (1440px)**: Laptop 14"

### Comportamento
- **Mobile**: Layout vertical exclusivo, touch targets mínimos 44px
- **Desktop**: Apenas reflow (largura fluida/máxima, empilhamento de blocos)
- **Sem navegação desktop**: Mesmo layout mobile com reflow simples

### Breakpoints CSS
```css
.mobile-only {
  display: block;
}
@media (min-width: 1024px) {
  .mobile-only { display: none !important; }
}

.desktop-only {
  display: none;
}
@media (min-width: 1024px) {
  .desktop-only { display: block !important; }
}
```

## 7. Estrutura de Testes

### Vitest
- Testes unitários de componentes e utilitários
- Suporte a React Testing Library
- Coverage report com V8

### Playwright
- Testes E2E com suporte mobile simulado
- 6 configurações: Chromium, Firefox, WebKit, Mobile Chrome, Mobile Safari
- Screenshot automático em falha

### Comandos
```bash
yarn test              # Executar todos os testes
yarn test:watch        # Testes em modo watch
yarn test:e2e          # Testes Playwright E2E
yarn test:ui           # Interface visual de testes
```

## 8. Comandos do Projeto

```bash
yarn dev        # Dev server (http://localhost:3000)
yarn build      # Build de produção
yarn preview    # Preview do build
yarn lint       # Executar ESLint
yarn lint:fix   # Corrigir erros de lint
yarn test       # Testes unitários
yarn test:e2e   # Testes E2E
```

## 9. Variáveis de Ambiente

O arquivo `.env.example` define as variáveis necessárias:

```env
VITE_FIREBASE_PROJECT_ID=pulsar-codex
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
VITE_FIREBASE_MEASUREMENT_ID=...
```

## 10. Considerações de Segurança

- Nenhuma credencial é versionada (`.gitignore` protege arquivos sensíveis)
- Firebase Auth usa regras de segurança baseadas em UID
- Security Rules em `firestore.rules` devem ser implementadas na próxima etapa
- Consentimento explícito para IA e push notifications

## 11. Próximos Passos

1. Security Rules do Firestore, isolamento por UID e testes de emulador (REQ-1-003, task-004)
2. Cadastro e gestão de indicadores (REQ-2-001, task-005)
3. Registro diário e privacidade visual (REQ-2-002, task-006)

## 12. Task-002 — Entrada anônima e conversão de conta (31/10/2026)

### Sessão e conversão
- A sessão é criada por `signInAnonymously` com `browserLocalPersistence`; a inicialização é memoizada para impedir UIDs duplicados em montagens concorrentes e não cria usuário enquanto um link mágico está pendente ou depois de logout explícito (`pulsar.auth.signedOut`).
- Google e link mágico usam somente `linkWithPopup`/`linkWithCredential` no usuário corrente. O UID é comparado antes e depois; um resultado com outro UID é interrompido (`account/uid-mismatch`). Nunca há fallback para `signInWithPopup`/`signInWithEmailLink` durante a conversão.
- O contexto do link mágico guarda e-mail, UID original, intenção (`link`, `login`, `reauthenticate`) e nonce de sessão na URL. O link só é aceito no mesmo navegador/perfil e na mesma sessão; abrir em outro dispositivo não vincula nem transfere dados.
- Conflitos de credencial (`auth/credential-already-in-use`, `auth/email-already-in-use`, `auth/account-exists-with-different-credential`) propagam o erro sem tocar em UID, sessão, dados ou credenciais. A tela explica que nada foi mesclado/substituído/apagado e oferece “Continuar nesta conta”.

### Logout, reautenticação e exclusão
- `logout` grava primeiro o marcador de saída e só então chama `signOut`; uma falha remove o marcador. A recriação anônima exige ação explícita (“Começar sem cadastro”).
- A exclusão é uma callable `deleteAccount` em `southamerica-east1`. O servidor ignora qualquer UID do cliente, exige `auth_time` recente (até 300 s) para contas permanentes, marca a exclusão, remove recursivamente `users/{uid}`, remove o usuário do Auth e limpa o marcador. Falhas preservam o marcador e nunca são reportadas como sucesso.
- O cliente só faz logout depois de receber `deleted: true` para o mesmo UID. `auth/requires-recent-login`/`functions/failed-precondition` exibem reautenticação por Google ou link mágico; a reautenticação não exclui sozinha — a confirmação é repetida.
- A tela de conta segue a referência mobile de `design/configura_es_e_conta` e reflui em largura máxima, sem navegação ou desenho exclusivo de desktop.

### Operação
- `functions/` é um pacote separado; o `postinstall` do app instala suas dependências para que `yarn install`, `yarn test`, `yarn typecheck` e `yarn build` funcionem em checkout limpo.
- O desenvolvimento local usa emuladores opt-in (`VITE_USE_FIREBASE_EMULATORS=true`); produção nunca conecta emuladores.

## 13. Task-003 — Onboarding e estado inicial (31/10/2026)

### Tutorial e persistência
- O tutorial mantém três telas (Fatores, Resultados e Associações), com Próximo e Voltar entre etapas e Pular encerrando o fluxo em qualquer tela. A terceira tela segue `design/onboarding_3_associacoes` e apresenta uma associação de exemplo com aviso explícito de que correlação não implica causalidade.
- A conclusão é gravada em `users/{uid}` com `onboardingCompleted: true` e também em marcador local por UID. A gravação local é deliberadamente anterior à remota: se o Firestore estiver indisponível ou as Security Rules ainda negarem a escrita, o tutorial continua concluído e o app não fica bloqueado.
- A rota raiz só redireciona para `/dashboard` quando a conclusão é conhecida; sem conclusão, o primeiro acesso permanece em `/onboarding`.

### Estado inicial
- O dashboard vazio oferece quatro sugestões e a ação “Criar meu próprio indicador”. Nenhuma escrita de indicador acontece na montagem; a criação é sempre disparada por um clique explícito.
- As sugestões usam o modelo estruturado (`group`, `valueType`, `frequency`, `dailyAggregation`, direção/faixa ideal) e o cache local por UID mantém a tela utilizável enquanto as regras de isolamento da task-004 não existem.
- O convite para salvar a conta é inline, aparece somente após interação útil, pode ser dispensado e não usa modal, foco preso ou bloqueio de navegação. Contas permanentes não recebem o convite.

### Correções do feedback humano (etapa 1-base)
- Cada tela do tutorial começa no topo: o hook `useScrollToTop` roda na montagem de cada etapa, de modo que avançar ou voltar nunca herda a rolagem da tela anterior.
- Os ícones das telas do tutorial e do dashboard passam pelo componente `MaterialIcon`, cujo `name` é tipado a partir de uma lista explícita de símbolos existentes na fonte Material Symbols. A lista existe porque um nome inexistente não vira ligature: o navegador imprime o texto literal, o elemento cresce e quebra o chip. O tamanho do ícone é aplicado por estilo inline, porque a folha de terceiros do Google Fonts define `font-size` fora de qualquer camada e vence as utilitárias do Tailwind.
- A última tela do tutorial tem uma única ação de saída (“Começar a Explorar”), alinhada a `design/onboarding_3_associa_es`; “Pular” e “Concluir” foram removidos por redundância. “Pular” continua disponível nas duas primeiras telas.
- O herói das telas 1 e 2 usa o mesmo envelope da referência, sem cartão adicional: o palco volta a ter 280 px e os chips flutuantes, compactados, cabem lado a lado sem sobreposição em 390, 430 e 1440 px.

---

## 14. Task-004 — Isolamento e exclusão segura

- Isolamento por UID, schemas e limites-base, recursos futuros fechados e estado sensível separado em `internal/{namespace}/{uid}/{document}`.
- Exclusão recursiva dos dados funcionais e internos antes do Auth; falhas não declaram sucesso e podem ser retomadas explicitamente.
- Diferentemente da decisão inicial da task-002, o marcador privado mínimo de exclusão é mantido após a conclusão, para impedir recriação por ID token ainda válido. Contém somente timestamps, não dados funcionais.
- Ordinais têm limite-base de 8 opções, com criação e atualização no limite testadas dentro da capacidade de avaliação das Rules.
- Suítes reais de regras, Auth/Firestore/Functions e callable emulada fazem parte de `yarn test`; E2E usa portas isoladas. Nenhuma aprovação ou deploy é feito pelo implementador.
- Contrato detalhado e limites: [`SECURITY.md`](SECURITY.md). Relato das verificações: [`IMPLEMENTATION-STATUS-TASK-004.md`](IMPLEMENTATION-STATUS-TASK-004.md).

## 15. Task-005 — Cadastro e gestão de indicadores (07/11/2026)

### Congelamento estrutural (`firstEntryAt`)

- O congelamento “após o primeiro registro” precisa de um sinal consultável pelas Rules (as Rules não consultam coleções de entradas). Cada indicador ganhou o campo `firstEntryAt` (timestamp): nulo enquanto não há registros, gravado uma única vez com o relógio do servidor no mesmo batch que cria a primeira entrada.
- O campo é um “trava de catraca” nas Rules: pode sair de nulo para `request.time`, mas nunca é removido nem regravado. Assim o congelamento é permanente a partir do primeiro registro, mesmo que as entradas sejam excluídas depois, e nenhum dado de dia anterior vira migração.
- Enquanto `firstEntryAt` for nulo, todos os campos estruturais continuam editáveis; depois dele, grupo, tipo de resposta, unidade, configuração de escala/opções, frequência e agregação só podem repetir os valores já armazenados (comparação profunda de mapas/listas das Rules). Nome, sigla, emoji, ordem, status e direção/faixa ideal permanecem editáveis, como manda a especificação.
- O contrato para a task-006 (REQ-2-002): a criação da primeira entrada de um indicador deve, no mesmo batch, gravar `firstEntryAt: serverTimestamp()` no documento do indicador quando o campo ainda for nulo. Sem isso o congelamento nunca ativa; com isso, Rules, UI e histórico ficam consistentes sem job de migração.

### Compatibilidade de agregações e validações

- Especificação 4.1.1: booleano com múltiplos registros aceita `Presença` e `Último`; ordinal aceita `Último`; escala e número aceitam `Soma`, `Média` e `Último`. As Rules anteriores só aceitavam `Presença` para booleano e foram corrigidas.
- A sugestão determinística é derivada só da configuração estruturada (fator numérico → soma; resultado numérico → último; escala → média; booleano → presença; ordinal → último), nunca do nome. A UI marca a sugerida e troca automaticamente para uma válida quando o tipo muda.
- Sigla e unidade passaram a aceitar vazio nas Rules (especificação 4.1 e 4.2.D): sigla vazia exibe as três primeiras letras do nome + `...`; unidade vazia significa “sem unidade”. A sigla é armazenada como digitada (especificação 4.4); o estilo visual em maiúsculas vem do design.
- Faixa ideal (`target_range`) passou a ser exclusiva de Resultados de escala ou número nas Rules, conforme a especificação 4.3; a UI desabilita a opção para booleano/ordinal.
- Limites de tamanho validam bytes UTF-8 no cliente (`byteLength` via `TextEncoder`) e espelham os limites das Rules, para nunca deixar o formulário aceitar algo que o servidor recusaria.

### Gestão na tela Meus Indicadores

- A lista segue `design/meus_indicadores`: seções Fatores e Resultados com rótulo/cor próprios, chips de tipo, frequência, agregação e direção, pílulas de filtro com contadores, seção Arquivados recolhível com Restaurar e o aviso de integridade. O botão informativo do cabeçalho do mock não foi incluído porque seria decorativo; o cartão de integridade já cumpre o papel.
- Reordenação: botões “mover para cima/baixo” por cartão (alvos ≥ 44 px, testáveis por teclado e leitor de tela) trocam posições dentro do grupo e gravam `sortOrder = índice × 10` em batch; o handle de arraste do design permanece como indicador visual. A ordem é editável na lista, sem campo de posição no formulário.
- Arquivar/Restaurar ficam no menu de opções do cartão e também no formulário de edição (linha de status). Erros de persistência são exibidos como erro; sucesso gera aviso discreto, nunca antes da confirmação do Firestore.
- O formulário de criação/edição segue `design/novo_indicador_modal` como página (`/indicators/new`, `/indicators/:id/edit`), com as seções numeradas 1–5, avisos de imutabilidade e trava de integridade.

---

**Status anterior à task-004:** ✅ Task-001 concluída; task-002 (entrada anônima e conversão) e task-003 (onboarding e estado inicial) prontas para verificação  
**Build:** ✅ Passando (app + functions)  
**Testes:** ✅ 61 Vitest + 9 functions; E2E 60/60 nos cinco projetos

## 16. Task-006 — Registro diário e privacidade visual (07/11/2026)

### Modelo e persistência dos registros

- `users/{uid}/entries/{entryId}` guarda uma resposta estruturada por documento: `indicatorId`, `localDate` (`YYYY-MM-DD` definida no navegador no momento do registro), `recordedAt` com relógio do servidor, `valueType`, `value` (`{ boolean }`, `{ number }` ou `{ optionId }`) e `note` opcional. Ausência é a inexistência do documento; não há conversão de falta de resposta em `false` ou `0`.
- Frequência `single_per_day` usa ID determinístico `indicatorId_localDate`: uma nova resposta no dia vigente substitui o documento daquele dia. Frequência `multiple_per_day` cria um documento novo por evento; a agregação escolhida no indicador consolida o dia. O mesmo ID determinístico é exigido pelas Rules.
- O cliente só registra o dia atual. Não há seletor de data, edição de dias anteriores nem validação de “hoje” no servidor (a especificação proíbe essa validação adicional). A exclusão é permitida para qualquer registro, inclusive passado, e não remove a trava `firstEntryAt`.
- A primeira resposta de um indicador grava `firstEntryAt: serverTimestamp()` no mesmo batch. Antes do batch, o repositório relê o documento do indicador para não depender de um snapshot local possivelmente desatualizado; assim duas abas não reescrevem a catraca.
- `saveDailyEntries` e `deleteEntry` aguardam `waitForPendingWrites`; a tela só anuncia sucesso depois da confirmação do servidor. Falha ou pendência permanece como erro/pendência explícita.
- A observação é opcional, limitada a 500 bytes UTF-8 e enviada junto dos indicadores respondidos naquele envio. Ela complementa o valor estruturado e não participa do cálculo estatístico da V1.

### Agregação diária

- A função pura `aggregateDay` aplica `sum`, `mean`, `last` ou `any` conforme o indicador e preserva `0` e `false` como respostas válidas. `last` ordena por `recordedAt` e usa o ID como desempate estável. A UI mostra o valor consolidado e, quando há mais de um evento, a contagem e o nome da agregação.
- A tela `/registrar` segue `design/preenchimento_r_pido`: Fatores e Resultados, entrada específica por tipo, observação do dia, ação de salvar e histórico. O formulário aceita qualquer subconjunto; um envio sem respostas é recusado com feedback, nunca persistido vazio.
- O histórico mostra todos os registros carregados, incluindo dias anteriores, com valor, horário, observação e ação de exclusão.

### Privacidade visual

- O estado global `isNameRevealed` vive apenas em memória (Zustand). Ele inicia em `false` em toda abertura e não é gravado em localStorage ou Firestore; recarregar o app volta às siglas.
- O olho do Header alterna globalmente a exibição. Em siglas, listas, dashboard, preenchimento e histórico mostram abreviação (ou as três primeiras letras + `...`) e ocultam emojis. Em nomes, mostram nome completo e emoji. A edição explícita de indicador continua exibindo o nome no formulário, como manda a especificação.
- Textos auxiliares, avisos, ARIA labels e o menu de opções usam o rótulo do modo corrente para não vazar nomes em leitores de tela. Valores, eixos e dados de gráficos nunca são mascarados; a demonstração de privacidade da conta também mantém os valores visíveis.
- A seção “Privacidade na Tela” foi adicionada à conta seguindo `design/configura_es_e_conta`, com demonstração e o mesmo estado global do Header.

### Testes

- Rules cobrem ownership, schema, IDs, compatibilidade com o indicador, ausência/zero/false, arquivamento, substituição do dia, exclusão passada e catraca de `firstEntryAt`.
- Vitest cobre datas locais, agregações, validações, repositório (ID determinístico, eventos, batch e confirmação), a página de registro, o olho global e a exibição mascarada.
- Playwright cobre o fluxo real com emuladores: subconjunto, observação, `0`/`Não`/ausência, soma de eventos, substituição no dia, exclusão, nomes/emoji ocultos, valores visíveis e reinício em siglas após reload.

## 17. Task-007 — Motor estatístico determinístico (07/11/2026)

### Arquitetura do motor

- O motor vive em funções puras sem Firebase (`src/features/insights`): `buildInsights({ indicators, entries, today })` devolve sempre a mesma saída para a mesma entrada. Nada é persistido pelo motor; as Rules de `insights`, `savedInsights` e `insightFeedback` seguem fechadas até a etapa 4.
- A janela é de 30 dias corridos terminando em `today` (`rollingWindowDays`), com aritmética de datas pura via UTC para não sofrer com fuso/DST. `today` vem de `useTodayLocalDate`, então a abertura de um novo dia move a janela sem job diário.
- As séries diárias reutilizam `aggregateDay` (sum/mean/last com desempate por timestamp + ID/any), então o motor enxerga exatamente o mesmo valor consolidado da tela de registro. Dias sem resposta não existem estatisticamente: nunca viram zero nem `Não`.
- Pares Fator × Resultado usam somente dias com ambas as agregações válidas. Cada par recebe `hypothesisKey` (`association:factorId:resultId`) e `evidenceVersion` (hash determinístico da evidência), prontos para o like/dislike da etapa 4 sem tocar snapshots.

### Limiares e tipagem estatística

- Todos os limiares fixos da seção 6.5.1 são predicados puros exportados e testados abaixo/igual/acima. Igualdade nos limites “quebráveis” por dados inteiros (1 ponto, 1,5 ponto, 25 p.p., 14/16 dias, 4 valores distintos, 4 dias por janela) é coberta com dados reais; a igualdade dos critérios por desvio-padrão e ρ é coberta no predicado, porque 0,8·desvio e ρ=0,55 exatos não são representáveis de forma confiável em ponto flutuante.
- Escala 0–10 é a configuração `min=0, max=10`. Escalas diferentes (ex.: 0–100) seguem o critério de valor numérico livre; `numeric` e qualquer `scale` contam como variável numérica para a associação de Spearman. Ordinais nunca entram em associações — apenas retrato e distribuição.
- Tendências são geradas apenas para Resultados (Tipo 2 da especificação). Fatores com dados de tendência não produzem cartão de tendência; continuam com retratos, comparações, presença e distribuições, além de participarem de associações.
- `desiredDirection` não participa de nenhuma decisão de elegibilidade (testado: saídas idênticas com direções diferentes). Ele só orienta o texto: `neutral` não julga, `higher`/`lower` indicam alinhamento ou contrariedade à preferência e `target_range` apresenta a faixa ideal definida pelo usuário (e “dentro/fora” nas tendências).
- Desvio-padrão é sempre amostral (n-1) sobre os dias válidos. Desvio zero ou série constante bloqueiam tendência numérica livre, associação booleana × numérica livre e Spearman (sem divisão por zero).

### Seleção, ordenação e texto

- Orçamento de 5 cartões: 1 factual primeiro (quando existe), até 2 associações, até 2 tendências e o restante preenchido pelos melhores candidatos remanescentes por força, amostra e novidade. Força = efeito ÷ limiar próprio, o que permite comparar modalidades diferentes sem mudar elegibilidade.
- Redundância: um cartão por hipótese; a comparação entre dias do mesmo indicador é descartada quando existe tendência elegível para ele (a tendência subsume a comparação com evidência mais forte). Retrato e comparação coexistem porque descrevem objetos diferentes.
- `describeInsight` gera frases determinísticas em pt-BR com período, dias válidos, tamanhos por grupo e números usados. Associações e tendências carregam ressalva fixa (“correlação não implica causalidade” / “não indica causa”); nenhuma frase menciona causalidade, “comprovado”, confiança percentual ou doses — verificado por teste com regex sobre todas as frases geradas.
- O nível de linguagem “sinal consistente” fica para etapas futuras: exigiria evidência repetida persistida. O motor emite apenas `descritivo` (fatos) e `exploratório` (tendências/associações).
- Indicadores arquivados continuam contribuindo com histórico (4.5); a seção “Seus indicadores” do dashboard continua listando apenas ativos.

### Integração e testes

- `useInsights` memoiza `buildInsights` sobre indicadores/entradas/hoje: criar, substituir ou excluir registros e a virada do dia disparam o recálculo com o estado atual, sem reescrever nada salvo. `useInsightCards` só refaz os rótulos quando o olho muda, sem recalcular estatística.
- O dashboard mostra a seção “Descobertas do algoritmo” com os cartões do design (`InsightCard`), estados de vazio/carregando/erro explícitos e o teaser metodológico apenas no estado vazio.
- 78 testes Vitest do motor/texto cobrem: todos os limiares (abaixo/igual/acima), empates de Spearman com postos médios, relações positiva e negativa, ausência de relação, dados esparsos (2 dias, janelas com 3 dias válidos), zero e `false` explícitos, janela móvel (entrada cai na virada do dia), agregações alimentando os pares, composição/redistribuição dos 5 cartões, ordenação por força/amostra/novidade, determinismo e textos sem causalidade.
