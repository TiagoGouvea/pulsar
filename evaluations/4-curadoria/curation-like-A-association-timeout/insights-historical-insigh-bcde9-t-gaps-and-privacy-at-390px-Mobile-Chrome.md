# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: insights.spec.ts >> historical insights, details, chart gaps and privacy at 390px
- Location: tests/e2e/insights.spec.ts:86:3

# Error details

```
Error: expect(locator).toHaveCount(expected) failed

Locator:  getByRole('article').filter({ hasText: 'Possível associação' })
Expected: 0
Received: 1
Timeout:  5000ms

Call log:
  - Expect "toHaveCount" getByRole('article').filter({ hasText: 'Possível associação' }) with timeout 5000ms
  - waiting for getByRole('article').filter({ hasText: 'Possível associação' })
    11 × locator resolved to 1 element
       - unexpected value "1"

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
          - button "Alternar modo discrição e siglas" [pressed] [ref=e13]:
            - generic [aria-hidden] [ref=e14]: visibility
            - generic [ref=e15]: Nomes
          - link "person" [ref=e16] [cursor=pointer]:
            - /url: /account
    - main [ref=e19]:
      - generic [ref=e20]:
        - generic [ref=e21]:
          - generic [ref=e22]:
            - text: Laboratório pessoal
            - heading "Bem-vindo ao Pulsar" [level=1] [ref=e23]
          - generic "Sessão atual" [ref=e24]:
            - generic [ref=e26]: "#MNJX"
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
            - generic [ref=e44]: "4"
          - list [ref=e45]:
            - listitem [ref=e46]:
              - article [ref=e47]:
                - generic [ref=e48]:
                  - generic [ref=e49]:
                    - generic [aria-hidden] [ref=e50]: swap_horiz
                    - text: Comparação entre dias
                  - generic [ref=e51]: Energia
                - paragraph [ref=e52]: Sua Energia subiu de ontem para hoje.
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
                    - generic [aria-hidden] [ref=e64]: swap_horiz
                    - text: Comparação entre dias
                  - generic [ref=e65]: Exercício
                - paragraph [ref=e66]: "Você registrou Exercício: Não ontem e Sim hoje."
                - generic [ref=e67]:
                  - button "Entender a análise" [ref=e68]:
                    - generic [aria-hidden] [ref=e69]: info
                    - generic [aria-hidden] [ref=e71]: chevron_right
                  - button "Curtir e salvar insight" [ref=e72]:
                    - generic [aria-hidden] [ref=e73]: thumb_up
            - listitem [ref=e74]:
              - article [ref=e75]:
                - generic [ref=e77]:
                  - generic [aria-hidden] [ref=e78]: today
                  - text: Retrato do dia
                - paragraph [ref=e79]: "Hoje você registrou Exercício: Sim e Energia 10/10."
                - generic [ref=e80]:
                  - button "Entender a análise" [ref=e81]:
                    - generic [aria-hidden] [ref=e82]: info
                    - generic [aria-hidden] [ref=e84]: chevron_right
                  - button "Curtir e salvar insight" [ref=e85]:
                    - generic [aria-hidden] [ref=e86]: thumb_up
            - listitem [ref=e87]:
              - article [ref=e88]:
                - generic [ref=e89]:
                  - generic [ref=e90]:
                    - generic [aria-hidden] [ref=e91]: check_circle
                    - text: Resumo de frequência
                  - generic [ref=e92]: Exercício
                - paragraph [ref=e93]: Você registrou Exercício em 1 dos 2 dias com resposta nos últimos 30 dias.
                - generic [ref=e94]:
                  - button "Entender a análise" [ref=e95]:
                    - generic [aria-hidden] [ref=e96]: info
                    - generic [aria-hidden] [ref=e98]: chevron_right
                  - button "Curtir e salvar insight" [ref=e99]:
                    - generic [aria-hidden] [ref=e100]: thumb_up
        - navigation "Acesso rápido" [ref=e101]:
          - link "Meus indicadores Criar e organizar" [ref=e102] [cursor=pointer]:
            - /url: /indicators
            - generic [aria-hidden] [ref=e104]: tune
            - generic [ref=e105]:
              - generic [ref=e106]: Meus indicadores
              - generic [ref=e107]: Criar e organizar
          - link "Conclusões salvas Descobertas curtidas" [ref=e108] [cursor=pointer]:
            - /url: /saved-insights
            - generic [aria-hidden] [ref=e110]: auto_awesome
            - generic [ref=e111]:
              - generic [ref=e112]: Conclusões salvas
              - generic [ref=e113]: Descobertas curtidas
        - region [ref=e114]:
          - generic [ref=e115]:
            - heading "Seus indicadores" [level=2] [ref=e116]
            - generic [ref=e117]: "2"
          - list [ref=e118]:
            - listitem [ref=e119]:
              - generic [ref=e121]: EXE
              - generic [ref=e122]:
                - generic [ref=e123]:
                  - generic [ref=e124]: Fator
                  - generic [ref=e125]: Booleano (Sim/Não)
                - heading "Exercício" [level=3] [ref=e126]
              - generic [ref=e127]: Sim
            - listitem [ref=e128]:
              - generic [ref=e130]: ENE
              - generic [ref=e131]:
                - generic [ref=e132]:
                  - generic [ref=e133]: Resultado
                  - generic [ref=e134]: Escala 0–10
                - heading "Energia" [level=3] [ref=e135]
              - generic [ref=e136]: 10/10
        - region [ref=e137]:
          - generic [ref=e138]:
            - generic [ref=e139]:
              - heading "Sugestões iniciais" [level=2] [ref=e140]
              - generic [ref=e141]: 4 prontas
            - generic [ref=e142]: Nenhum auto-criado
          - list [ref=e143]:
            - listitem [ref=e144]:
              - generic [ref=e145]:
                - generic [ref=e146]:
                  - generic [aria-hidden] [ref=e148]: fitness_center
                  - generic [ref=e149]:
                    - generic [ref=e150]:
                      - generic [ref=e151]: EXE
                      - generic [ref=e152]: Fator
                      - generic [ref=e153]: 1x ao dia
                    - heading "Exercício Físico" [level=3] [ref=e154]
                    - paragraph [ref=e155]: Booleano (Sim / Não)
                - button "Adicionar Exercício Físico" [ref=e156]:
                  - generic [aria-hidden] [ref=e157]: add
                  - generic [ref=e158]: Adicionar
            - listitem [ref=e159]:
              - generic [ref=e160]:
                - generic [ref=e161]:
                  - generic [aria-hidden] [ref=e163]: coffee
                  - generic [ref=e164]:
                    - generic [ref=e165]:
                      - generic [ref=e166]: CAF
                      - generic [ref=e167]: Fator
                      - generic [ref=e168]: Múltiplos registros
                    - heading "Café Expresso" [level=3] [ref=e169]
                    - paragraph [ref=e170]: Numérico (xícaras)
                - button "Adicionar Café Expresso" [ref=e171]:
                  - generic [aria-hidden] [ref=e172]: add
                  - generic [ref=e173]: Adicionar
            - listitem [ref=e174]:
              - generic [ref=e175]:
                - generic [ref=e176]:
                  - generic [aria-hidden] [ref=e178]: bolt
                  - generic [ref=e179]:
                    - generic [ref=e180]:
                      - generic [ref=e181]: ENE
                      - generic [ref=e182]: Resultado
                      - generic [ref=e183]: Quanto maior, melhor
                    - heading "Nível de Energia" [level=3] [ref=e184]
                    - paragraph [ref=e185]: Escala 0 a 10
                - button "Adicionar Nível de Energia" [ref=e186]:
                  - generic [aria-hidden] [ref=e187]: add
                  - generic [ref=e188]: Adicionar
            - listitem [ref=e189]:
              - generic [ref=e190]:
                - generic [ref=e191]:
                  - generic [aria-hidden] [ref=e193]: psychology
                  - generic [ref=e194]:
                    - generic [ref=e195]:
                      - generic [ref=e196]: CON
                      - generic [ref=e197]: Resultado
                      - generic [ref=e198]: "Faixa ideal: 7 a 10"
                    - heading "Concentração / Foco" [level=3] [ref=e199]
                    - paragraph [ref=e200]: Escala 0 a 10
                - button "Adicionar Concentração / Foco" [ref=e201]:
                  - generic [aria-hidden] [ref=e202]: add
                  - generic [ref=e203]: Adicionar
        - region [ref=e204]:
          - generic [ref=e205]:
            - heading "Quer rastrear algo específico?" [level=2] [ref=e206]
            - paragraph [ref=e207]: Personalize nome, unidade, tipo de resposta e frequência de coleta como preferir.
          - link "Criar meu próprio indicador" [ref=e208] [cursor=pointer]:
            - /url: /indicators/new
            - generic [aria-hidden] [ref=e209]: add_circle
        - region [ref=e211]:
          - generic [aria-hidden] [ref=e213]: lock
          - generic [ref=e214]:
            - heading "Conta anônima neste navegador" [level=2] [ref=e215]
            - paragraph [ref=e216]: Seus dados estão associados a esta sessão. Salvar a conta com Google ou e-mail mantém o mesmo identificador e evita perder o acesso ao trocar de dispositivo.
            - link "Ver opções da conta" [ref=e217] [cursor=pointer]:
              - /url: /account
              - generic [aria-hidden] [ref=e218]: manage_accounts
  - iframe [aria-hidden] [ref=e220]
```

# Test source

```ts
  28  | async function session(page: Page) {
  29  |   const signup = page.waitForResponse(response => response.url().includes('accounts:signUp') && response.request().method() === 'POST');
  30  |   await page.goto('/dashboard');
  31  |   const user = await (await signup).json() as { localId: string };
  32  |   expect(user.localId).toBeTruthy();
  33  |   await expect(page.getByRole('heading', { name: 'Descobertas do algoritmo' })).toBeVisible();
  34  |   const today = await page.evaluate(() => new Date().toLocaleDateString('sv-SE'));
  35  |   return { uid: user.localId, today };
  36  | }
  37  | 
  38  | function localDay(today: string, offset: number) {
  39  |   const date = new Date(`${today}T12:00:00Z`);
  40  |   date.setUTCDate(date.getUTCDate() - offset);
  41  |   return date.toISOString().slice(0, 10);
  42  | }
  43  | 
  44  | async function seed(request: APIRequestContext, uid: string, today: string, days: number) {
  45  |   const stamp = new Date(`${localDay(today, 27)}T12:00:00Z`);
  46  |   const common = { frequency: 'single_per_day', desiredDirection: 'neutral', archivedAt: null, firstEntryAt: stamp, createdAt: stamp, updatedAt: stamp, emoji: '' };
  47  |   const writes: unknown[] = [
  48  |     update(`${root}/users/${uid}/indicators/exe`, { ...common, id: 'exe', group: 'factor', name: 'Exercício', abbreviation: 'EXE', valueType: 'boolean', sortOrder: 10 }),
  49  |     update(`${root}/users/${uid}/indicators/ene`, { ...common, id: 'ene', group: 'result', name: 'Energia', abbreviation: 'ENE', valueType: 'scale', scale: { min: 0, max: 10, step: 1 }, sortOrder: 20 }),
  50  |   ];
  51  |   for (let offset = 0; offset < days; offset += 1) {
  52  |     const date = localDay(today, offset);
  53  |     const exercise = offset % 2 === 0;
  54  |     for (const [id, valueType, value] of [['exe', 'boolean', { boolean: exercise }], ['ene', 'scale', { number: (exercise ? 8 : 5) + (offset < 7 ? 2 : 0) }]] as const) {
  55  |       writes.push(update(`${root}/users/${uid}/entries/${id}_${date}`, { indicatorId: id, localDate: date, valueType, value, recordedAt: new Date(`${date}T12:00:00Z`) }));
  56  |     }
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
> 128 |     await expect(page.getByRole('article').filter({ hasText: 'Possível associação' })).toHaveCount(0);
      |                                                                                        ^ Error: expect(locator).toHaveCount(expected) failed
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
  154 |     // Reads carry the same owner credential as the seed writes: without it the
  155 |     // emulator denies the request before the rules and returns an error body.
  156 |     const read = async (path: string) => {
  157 |       const response = await request.get(documents(path), { headers: { authorization: 'Bearer owner' } });
  158 |       expect(response.ok(), await response.text()).toBeTruthy();
  159 |       return response.json() as Promise<{
  160 |         documents?: Array<{ name: string; fields: Record<string, Record<string, unknown>> }>;
  161 |       }>;
  162 |     };
  163 |     const saved = await read('savedInsights');
  164 |     expect(saved.documents).toHaveLength(1);
  165 |     expect(saved.documents![0].name).toContain('siassociation:exe:ene#');
  166 |     expect(saved.documents![0].fields.indicatorIds.arrayValue).toEqual({
  167 |       values: [{ stringValue: 'exe' }, { stringValue: 'ene' }]
  168 |     });
  169 |     expect(saved.documents![0].fields.sampleSize).toEqual({ integerValue: '28' });
  170 | 
  171 |     const feedback = await read('insightFeedback');
  172 |     expect(feedback.documents).toHaveLength(1);
  173 |     expect(feedback.documents![0].fields.action).toEqual({ stringValue: 'liked' });
  174 | 
  175 |     // A repeated like of the same version is idempotent: no duplicate snapshot.
  176 |     await like.click();
  177 |     await expect(like).toHaveAttribute('aria-pressed', 'true');
  178 |     const savedAgain = await read('savedInsights');
  179 |     expect(savedAgain.documents).toHaveLength(1);
  180 | 
  181 |     // Reload: the liked state is restored from the user's own persistence.
  182 |     await page.reload();
  183 |     await expect(association.getByRole('button', { name: 'Curtir e salvar insight' })).toHaveAttribute(
  184 |       'aria-pressed',
  185 |       'true'
  186 |     );
  187 |     await noOverflow(page);
  188 |   });
  189 | }
  190 | 
```