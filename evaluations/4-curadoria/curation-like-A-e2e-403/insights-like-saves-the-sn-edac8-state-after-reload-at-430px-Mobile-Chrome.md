# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: insights.spec.ts >> like saves the snapshot and restores the liked state after reload at 430px
- Location: tests/e2e/insights.spec.ts:138:3

# Error details

```
TypeError: expect(received).toHaveLength(expected)

Matcher error: received value must have a length property whose value must be a number

Received has value: undefined
```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - generic [ref=e3]:
    - banner [ref=e4]:
      - generic [ref=e5]:
        - generic [ref=e6]:
          - generic [ref=e7]: science
          - generic [ref=e9]:
            - generic [ref=e10]: Pulsar
            - generic [ref=e11]: Beta V1
        - generic [ref=e12]:
          - button "Alternar modo discrição e siglas" [ref=e13]:
            - generic [aria-hidden] [ref=e14]: visibility_off
            - generic [ref=e15]: Siglas
          - link "person" [ref=e16] [cursor=pointer]:
            - /url: /account
    - main [ref=e19]:
      - generic [ref=e20]:
        - generic [ref=e21]:
          - generic [ref=e22]:
            - text: Laboratório pessoal
            - heading "Bem-vindo ao Pulsar" [level=1] [ref=e23]
          - generic "Sessão atual" [ref=e24]:
            - generic [ref=e26]: "#YE8M"
            - generic [aria-hidden] [ref=e27]: "| Dia 1"
        - region [ref=e28]:
          - generic [ref=e29]:
            - generic [aria-hidden] [ref=e31]: science
            - generic [ref=e32]:
              - heading "Sua rotina, seus dados, suas conclusões" [level=2] [ref=e33]
              - paragraph [ref=e34]: Escolha abaixo as variáveis iniciais para começar sua série temporal ou crie uma do zero. Você continua no controle do que registra.
        - link "Registrar agora 2 hoje" [ref=e35] [cursor=pointer]:
          - /url: /registrar
          - generic [aria-hidden] [ref=e36]: edit_note
          - generic [ref=e37]: Registrar agora
          - generic [ref=e38]: 2 hoje
        - region [ref=e39]:
          - generic [ref=e40]:
            - generic [ref=e41]:
              - generic [aria-hidden] [ref=e42]: insights
              - heading "Descobertas do algoritmo" [level=2] [ref=e43]
            - generic [ref=e44]: "5"
          - list [ref=e45]:
            - listitem [ref=e46]:
              - article [ref=e47]:
                - generic [ref=e48]:
                  - generic [ref=e49]:
                    - generic [aria-hidden] [ref=e50]: trending_up
                    - text: Tendência
                  - generic [ref=e51]: ENE
                - paragraph [ref=e52]: Sua média de ENE subiu nos últimos 7 dias em relação à semana anterior.
                - generic [ref=e53]:
                  - button "Entender a análise" [ref=e54]:
                    - generic [aria-hidden] [ref=e55]: info
                    - generic [aria-hidden] [ref=e57]: chevron_right
                  - button "Curtir e salvar insight" [ref=e58]:
                    - generic [aria-hidden] [ref=e59]: thumb_up
            - listitem [ref=e60]:
              - article [ref=e61]:
                - generic [ref=e62]:
                  - generic [ref=e63]:
                    - generic [aria-hidden] [ref=e64]: compare_arrows
                    - text: Possível associação
                  - generic [ref=e65]: EXE → ENE
                - paragraph [ref=e66]: Sua ENE tende a ser maior nos dias com EXE.
                - generic [ref=e67]:
                  - button "Entender a análise" [ref=e68]:
                    - generic [aria-hidden] [ref=e69]: info
                    - generic [aria-hidden] [ref=e71]: chevron_right
                  - button "Curtir e salvar insight" [pressed] [ref=e72]:
                    - generic [aria-hidden] [ref=e73]: thumb_up
            - listitem [ref=e74]:
              - article [ref=e75]:
                - generic [ref=e76]:
                  - generic [ref=e77]:
                    - generic [aria-hidden] [ref=e78]: check_circle
                    - text: Resumo de frequência
                  - generic [ref=e79]: EXE
                - paragraph [ref=e80]: Você registrou EXE em 14 dos 28 dias com resposta nos últimos 30 dias.
                - generic [ref=e81]:
                  - button "Entender a análise" [ref=e82]:
                    - generic [aria-hidden] [ref=e83]: info
                    - generic [aria-hidden] [ref=e85]: chevron_right
                  - button "Curtir e salvar insight" [ref=e86]:
                    - generic [aria-hidden] [ref=e87]: thumb_up
            - listitem [ref=e88]:
              - article [ref=e89]:
                - generic [ref=e90]:
                  - generic [ref=e91]:
                    - generic [aria-hidden] [ref=e92]: swap_horiz
                    - text: Comparação entre dias
                  - generic [ref=e93]: EXE
                - paragraph [ref=e94]: "Você registrou EXE: Não ontem e Sim hoje."
                - generic [ref=e95]:
                  - button "Entender a análise" [ref=e96]:
                    - generic [aria-hidden] [ref=e97]: info
                    - generic [aria-hidden] [ref=e99]: chevron_right
                  - button "Curtir e salvar insight" [ref=e100]:
                    - generic [aria-hidden] [ref=e101]: thumb_up
            - listitem [ref=e102]:
              - article [ref=e103]:
                - generic [ref=e105]:
                  - generic [aria-hidden] [ref=e106]: today
                  - text: Retrato do dia
                - paragraph [ref=e107]: "Hoje você registrou EXE: Sim e ENE 10/10."
                - generic [ref=e108]:
                  - button "Entender a análise" [ref=e109]:
                    - generic [aria-hidden] [ref=e110]: info
                    - generic [aria-hidden] [ref=e112]: chevron_right
                  - button "Curtir e salvar insight" [ref=e113]:
                    - generic [aria-hidden] [ref=e114]: thumb_up
        - navigation "Acesso rápido" [ref=e115]:
          - link "Meus indicadores Criar e organizar" [ref=e116] [cursor=pointer]:
            - /url: /indicators
            - generic [aria-hidden] [ref=e118]: tune
            - generic [ref=e119]:
              - generic [ref=e120]: Meus indicadores
              - generic [ref=e121]: Criar e organizar
          - link "Conclusões salvas Descobertas curtidas" [ref=e122] [cursor=pointer]:
            - /url: /saved-insights
            - generic [aria-hidden] [ref=e124]: auto_awesome
            - generic [ref=e125]:
              - generic [ref=e126]: Conclusões salvas
              - generic [ref=e127]: Descobertas curtidas
        - region [ref=e128]:
          - generic [ref=e129]:
            - heading "Seus indicadores" [level=2] [ref=e130]
            - generic [ref=e131]: "2"
          - list [ref=e132]:
            - listitem [ref=e133]:
              - generic [aria-hidden] [ref=e135]: input
              - generic [ref=e136]:
                - generic [ref=e137]:
                  - generic [ref=e138]: Fator
                  - generic [ref=e139]: Booleano (Sim/Não)
                - heading "EXE" [level=3] [ref=e140]
              - generic [ref=e141]: Sim
            - listitem [ref=e142]:
              - generic [aria-hidden] [ref=e144]: output
              - generic [ref=e145]:
                - generic [ref=e146]:
                  - generic [ref=e147]: Resultado
                  - generic [ref=e148]: Escala 0–10
                - heading "ENE" [level=3] [ref=e149]
              - generic [ref=e150]: 10/10
        - region [ref=e151]:
          - generic [ref=e152]:
            - generic [ref=e153]:
              - heading "Sugestões iniciais" [level=2] [ref=e154]
              - generic [ref=e155]: 4 prontas
            - generic [ref=e156]: Nenhum auto-criado
          - list [ref=e157]:
            - listitem [ref=e158]:
              - generic [ref=e159]:
                - generic [ref=e160]:
                  - generic [aria-hidden] [ref=e162]: fitness_center
                  - generic [ref=e163]:
                    - generic [ref=e164]:
                      - generic [ref=e165]: EXE
                      - generic [ref=e166]: Fator
                      - generic [ref=e167]: 1x ao dia
                    - heading "EXE" [level=3] [ref=e168]
                    - paragraph [ref=e169]: Booleano (Sim / Não)
                - button "Adicionar EXE" [ref=e170]:
                  - generic [aria-hidden] [ref=e171]: add
                  - generic [ref=e172]: Adicionar
            - listitem [ref=e173]:
              - generic [ref=e174]:
                - generic [ref=e175]:
                  - generic [aria-hidden] [ref=e177]: coffee
                  - generic [ref=e178]:
                    - generic [ref=e179]:
                      - generic [ref=e180]: CAF
                      - generic [ref=e181]: Fator
                      - generic [ref=e182]: Múltiplos registros
                    - heading "CAF" [level=3] [ref=e183]
                    - paragraph [ref=e184]: Numérico (xícaras)
                - button "Adicionar CAF" [ref=e185]:
                  - generic [aria-hidden] [ref=e186]: add
                  - generic [ref=e187]: Adicionar
            - listitem [ref=e188]:
              - generic [ref=e189]:
                - generic [ref=e190]:
                  - generic [aria-hidden] [ref=e192]: bolt
                  - generic [ref=e193]:
                    - generic [ref=e194]:
                      - generic [ref=e195]: ENE
                      - generic [ref=e196]: Resultado
                      - generic [ref=e197]: Quanto maior, melhor
                    - heading "ENE" [level=3] [ref=e198]
                    - paragraph [ref=e199]: Escala 0 a 10
                - button "Adicionar ENE" [ref=e200]:
                  - generic [aria-hidden] [ref=e201]: add
                  - generic [ref=e202]: Adicionar
            - listitem [ref=e203]:
              - generic [ref=e204]:
                - generic [ref=e205]:
                  - generic [aria-hidden] [ref=e207]: psychology
                  - generic [ref=e208]:
                    - generic [ref=e209]:
                      - generic [ref=e210]: CON
                      - generic [ref=e211]: Resultado
                      - generic [ref=e212]: "Faixa ideal: 7 a 10"
                    - heading "CON" [level=3] [ref=e213]
                    - paragraph [ref=e214]: Escala 0 a 10
                - button "Adicionar CON" [ref=e215]:
                  - generic [aria-hidden] [ref=e216]: add
                  - generic [ref=e217]: Adicionar
        - region [ref=e218]:
          - generic [ref=e219]:
            - heading "Quer rastrear algo específico?" [level=2] [ref=e220]
            - paragraph [ref=e221]: Personalize nome, unidade, tipo de resposta e frequência de coleta como preferir.
          - link "Criar meu próprio indicador" [ref=e222] [cursor=pointer]:
            - /url: /indicators/new
            - generic [aria-hidden] [ref=e223]: add_circle
        - region [ref=e225]:
          - generic [aria-hidden] [ref=e227]: lock
          - generic [ref=e228]:
            - heading "Conta anônima neste navegador" [level=2] [ref=e229]
            - paragraph [ref=e230]: Seus dados estão associados a esta sessão. Salvar a conta com Google ou e-mail mantém o mesmo identificador e evita perder o acesso ao trocar de dispositivo.
            - link "Ver opções da conta" [ref=e231] [cursor=pointer]:
              - /url: /account
              - generic [aria-hidden] [ref=e232]: manage_accounts
  - iframe [aria-hidden] [ref=e234]
```

# Test source

```ts
  57  |   }
  58  |   await commit(request, writes);
  59  | }
  60  | 
  61  | async function noOverflow(page: Page) {
  62  |   expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  63  | }
  64  | 
  65  | test('day one shows a factual portrait, and registration replaces/deletes confirmed data', async ({ page, request }) => {
  66  |   const { uid, today } = await session(page);
  67  |   await expect(page.getByRole('article')).toHaveCount(0);
  68  |   await seed(request, uid, today, 1);
  69  |   await expect(page.getByRole('article').filter({ hasText: 'Retrato do dia' })).toBeVisible();
  70  |   await expect(page.getByRole('article').filter({ hasText: 'Possível associação' })).toHaveCount(0);
  71  |   await page.getByRole('link', { name: /Registrar agora/i }).click();
  72  |   await expect(page).toHaveURL(/\/registrar$/);
  73  |   await page.getByRole('group', { name: 'Resposta de ENE' }).getByRole('button', { name: '7', exact: true }).click();
  74  |   await page.getByRole('button', { name: 'Salvar registro', exact: true }).click();
  75  |   await expect(page.getByLabel('Valor de hoje de ENE')).toHaveText('7/10');
  76  |   await expect(page.getByRole('button', { name: /Excluir registro de ENE de Hoje/i })).toHaveCount(1);
  77  |   await page.getByRole('button', { name: /Excluir registro de ENE de Hoje/i }).click();
  78  |   await expect(page.getByLabel('Valor de hoje de ENE')).toHaveText('Sem registro');
  79  |   await page.goto('/dashboard');
  80  |   await expect(page.getByRole('article').filter({ hasText: 'Retrato do dia' })).toBeVisible();
  81  |   await expect(page.getByRole('article').filter({ hasText: 'Possível associação' })).toHaveCount(0);
  82  |   await noOverflow(page);
  83  | });
  84  | 
  85  | for (const width of [390, 430]) {
  86  |   test(`historical insights, details, chart gaps and privacy at ${width}px`, async ({ page, request }) => {
  87  |     await page.setViewportSize({ width, height: 900 });
  88  |     const { uid, today } = await session(page);
  89  |     await seed(request, uid, today, 28);
  90  |     const association = page.getByRole('article').filter({ hasText: 'Possível associação' });
  91  |     await expect(association).toHaveCount(1);
  92  |     await expect(association.getByText('EXE → ENE')).toBeVisible();
  93  |     await expect(association).not.toContainText('Exercício');
  94  |     const detail = association.getByRole('button', { name: /Entender a análise/i });
  95  |     await expect(detail).toHaveAttribute('aria-expanded', 'false');
  96  |     expect((await detail.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  97  |     await detail.click();
  98  |     await expect(detail).toHaveAttribute('aria-expanded', 'true');
  99  |     await expect(association).toContainText('28 dias pareados');
  100 |     await expect(association).toContainText('8,571/10 em 14 dias');
  101 |     await expect(association).toContainText('5,429/10 em 14 dias');
  102 |     await expect(association.getByRole('img')).toBeVisible();
  103 |     await expect(association).not.toContainText('Exercício');
  104 |     await expect(association).not.toContainText('Energia');
  105 |     await page.getByRole('button', { name: /Alternar modo discrição e siglas/i }).click();
  106 |     await expect(association).toContainText('Exercício');
  107 |     await expect(association).toContainText('Energia');
  108 |     await noOverflow(page);
  109 | 
  110 |     const trend = page.getByRole('article').filter({ hasText: 'Tendência' });
  111 |     await expect(trend).toHaveCount(1);
  112 |     await trend.getByRole('button', { name: /Entender a análise/i }).click();
  113 |     await expect(trend.locator('svg circle')).toHaveCount(14);
  114 |     await expect(trend.locator('svg path')).toHaveCount(1);
  115 |     // Removing one historical pair leaves a visible chart gap, never a synthetic zero.
  116 |     const missing = localDay(today, 5);
  117 |     await commit(request, ['exe', 'ene'].map(id => ({ delete: `${root}/users/${uid}/entries/${id}_${missing}` })));
  118 |     await expect(association).toContainText('27 dias pareados');
  119 |     await expect(trend.locator('svg circle')).toHaveCount(13);
  120 |     await expect(trend.locator('svg path')).toHaveCount(2);
  121 |     await expect(association.getByRole('img')).toBeVisible();
  122 |     await noOverflow(page);
  123 | 
  124 |     // Same mounted dashboard reacts to loss of coverage; no reload or remount.
  125 |     const deletes = [];
  126 |     for (let offset = 2; offset < 28; offset += 1) for (const id of ['exe', 'ene']) deletes.push({ delete: `${root}/users/${uid}/entries/${id}_${localDay(today, offset)}` });
  127 |     await commit(request, deletes);
  128 |     await expect(page.getByRole('article').filter({ hasText: 'Possível associação' })).toHaveCount(0);
  129 |     await expect(page.getByRole('article').filter({ hasText: 'Comparação entre dias' })).toHaveCount(2);
  130 |     await expect(page.getByRole('article').filter({ hasText: 'Retrato do dia' })).toBeVisible();
  131 |     await page.reload();
  132 |     await expect(page.getByRole('region', { name: /Seus indicadores/i }).getByRole('heading', { name: 'EXE', exact: true })).toBeVisible();
  133 |     await expect(page.getByRole('heading', { name: 'Exercício', exact: true })).toHaveCount(0);
  134 |   });
  135 | }
  136 | 
  137 | for (const width of [390, 430]) {
  138 |   test(`like saves the snapshot and restores the liked state after reload at ${width}px`, async ({ page, request }) => {
  139 |     await page.setViewportSize({ width, height: 900 });
  140 |     const { uid, today } = await session(page);
  141 |     await seed(request, uid, today, 28);
  142 | 
  143 |     const association = page.getByRole('article').filter({ hasText: 'Possível associação' });
  144 |     await expect(association).toHaveCount(1);
  145 |     const like = association.getByRole('button', { name: 'Curtir e salvar insight' });
  146 |     await expect(like).toHaveAttribute('aria-pressed', 'false');
  147 |     expect((await like.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  148 |     await like.click();
  149 |     // The accessible state only turns on after the server confirms the write.
  150 |     await expect(like).toHaveAttribute('aria-pressed', 'true');
  151 | 
  152 |     const documents = (path: string) =>
  153 |       `http://127.0.0.1:${firestorePort}/v1/projects/${project}/databases/(default)/documents/users/${uid}/${path}`;
  154 |     const saved = (await (await request.get(documents('savedInsights'))).json()) as {
  155 |       documents?: Array<{ name: string; fields: Record<string, Record<string, unknown>> }>;
  156 |     };
> 157 |     expect(saved.documents).toHaveLength(1);
      |                             ^ TypeError: expect(received).toHaveLength(expected)
  158 |     expect(saved.documents![0].name).toContain('siassociation:exe:ene#');
  159 |     expect(saved.documents![0].fields.indicatorIds.arrayValue).toEqual({
  160 |       values: [{ stringValue: 'exe' }, { stringValue: 'ene' }]
  161 |     });
  162 |     expect(saved.documents![0].fields.sampleSize).toEqual({ integerValue: '28' });
  163 | 
  164 |     const feedback = (await (await request.get(documents('insightFeedback'))).json()) as {
  165 |       documents?: Array<{ fields: Record<string, Record<string, unknown>> }>;
  166 |     };
  167 |     expect(feedback.documents).toHaveLength(1);
  168 |     expect(feedback.documents![0].fields.action).toEqual({ stringValue: 'liked' });
  169 | 
  170 |     // A repeated like of the same version is idempotent: no duplicate snapshot.
  171 |     await like.click();
  172 |     await expect(like).toHaveAttribute('aria-pressed', 'true');
  173 |     const savedAgain = (await (await request.get(documents('savedInsights'))).json()) as {
  174 |       documents?: unknown[];
  175 |     };
  176 |     expect(savedAgain.documents).toHaveLength(1);
  177 | 
  178 |     // Reload: the liked state is restored from the user's own persistence.
  179 |     await page.reload();
  180 |     await expect(association.getByRole('button', { name: 'Curtir e salvar insight' })).toHaveAttribute(
  181 |       'aria-pressed',
  182 |       'true'
  183 |     );
  184 |     await noOverflow(page);
  185 |   });
  186 | }
  187 | 
```