# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: daily-entry.spec.ts >> daily registration and visual privacy >> records subsets, aggregates multiple events, deletes records and resets privacy on reload
- Location: tests/e2e/daily-entry.spec.ts:37:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('heading', { name: 'Meus Indicadores' })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('heading', { name: 'Meus Indicadores' }) with timeout 5000ms
  - waiting for getByRole('heading', { name: 'Meus Indicadores' })

```

```yaml
- banner:
  - text: science Pulsar Beta V1
  - button "Alternar modo discrição e siglas": Siglas
  - link "person":
    - /url: /account
- main:
  - link "Voltar para Meus Indicadores":
    - /url: /indicators
  - text: Protocolo V1.1
  - heading "Novo Indicador" [level=1]
  - paragraph: Configure uma variável biológica ou comportamental para alimentar suas correlações.
  - form "Formulário de indicador":
    - region:
      - text: 1. Classificação causal
      - group "Classificação causal do indicador":
        - button "Fator O que causei/ingeri" [pressed]
        - button "Resultado O que percebi/medi"
      - paragraph: "Fatores são suas intervenções: hábitos, suplementos e rotinas."
    - region:
      - text: 2. Identificação Nome do Indicador * Obrigatório
      - textbox "Nome do Indicador *":
        - /placeholder: "Ex: Meditação, Creatina, Ansiedade"
        - text: Exercício Físico
      - text: Sigla Modo Siglas
      - textbox "Sigla":
        - /placeholder: "EX: DIS"
        - text: EXE
      - text: Usa as 3 primeiras letras do nome se vazia. Ícone / Emoji Opcional
      - textbox "Ícone / Emoji":
        - /placeholder: ⚡
      - button "Usar emoji ⚡": ⚡
      - button "Usar emoji 🏋️": 🏋️
      - button "Usar emoji ☕": ☕
      - button "Usar emoji 🧠": 🧠
      - button "Usar emoji 💤": 💤
      - button "Usar emoji 🎯": 🎯
    - region:
      - text: 3. Tipo de resposta Imutável após o 1º registro
      - 'button "Booleano Sim / Não (ex: treinou?)" [pressed]'
      - button "Escala 0 a 10, percepção"
      - button "Número + Unidade mg, horas, bpm, ml"
      - button "Opções Ordenadas Ruim → Excelente"
    - region "Frequência diária":
      - text: Frequência diária Quantas vezes você avalia no dia?
      - group "Frequência diária":
        - button "1x ao dia Único" [pressed]
        - button "Múltiplos registros"
    - complementary:
      - text: Trava de integridade científica
      - paragraph:
        - text: Tipo de resposta, unidade e agregação tornam-se
        - strong: definitivos após o primeiro registro
        - text: para preservar o rigor da análise. Nome, sigla, ordem e direção podem ser atualizados a qualquer momento.
    - alert: Sua sessão ainda está sendo preparada. Tente novamente em instantes.
    - button "Criar Indicador"
    - button "Cancelar"
```

# Test source

```ts
  1   | import { expect, test, type Page } from '@playwright/test';
  2   | 
  3   | /**
  4   |  * REQ-2-002 end-to-end: the daily log accepts any subset of indicators, a
  5   |  * single-frequency answer replaces only the current day, a multiple-frequency
  6   |  * indicator accumulates events and the chosen aggregation is applied. The
  7   |  * global privacy mode starts in abbreviations, hides emojis/names and keeps
  8   |  * values visible; any record can be deleted. Only a server-confirmed write is
  9   |  * shown as saved.
  10  |  */
  11  | 
  12  | async function createIndicator(
  13  |   page: Page,
  14  |   name: string,
  15  |   abbreviation: string,
  16  |   configure?: () => Promise<void>
  17  | ) {
  18  |   await page.goto('/indicators/new');
  19  |   await expect(page.getByRole('heading', { name: 'Novo Indicador' })).toBeVisible();
  20  |   await page.getByLabel(/Nome do Indicador/i).fill(name);
  21  |   await page.getByLabel(/^Sigla$/i).fill(abbreviation);
  22  |   if (configure) await configure();
  23  |   await page.getByRole('button', { name: 'Criar Indicador' }).click();
> 24  |   await expect(page.getByRole('heading', { name: 'Meus Indicadores' })).toBeVisible();
      |                                                                         ^ Error: expect(locator).toBeVisible() failed
  25  | }
  26  | 
  27  | async function overflow(page: Page): Promise<number> {
  28  |   return page.evaluate(() => {
  29  |     const doc = document.documentElement;
  30  |     return doc.scrollWidth - doc.clientWidth;
  31  |   });
  32  | }
  33  | 
  34  | test.describe('daily registration and visual privacy', () => {
  35  |   test.use({ viewport: { width: 390, height: 844 } });
  36  | 
  37  |   test('records subsets, aggregates multiple events, deletes records and resets privacy on reload', async ({
  38  |     page
  39  |   }) => {
  40  |     await createIndicator(page, 'Exercício Físico', 'EXE');
  41  |     await createIndicator(page, 'Café', 'CAF', async () => {
  42  |       await page.getByRole('button', { name: /Número \+ Unidade/ }).click();
  43  |       await page.getByRole('button', { name: 'xícaras' }).click();
  44  |       await page.getByRole('button', { name: /Múltiplos/ }).click();
  45  |       await expect(page.getByRole('button', { name: /Soma/ })).toHaveAttribute(
  46  |         'aria-pressed',
  47  |         'true'
  48  |       );
  49  |     });
  50  |     await createIndicator(page, 'Energia', 'ENE', async () => {
  51  |       await page.getByRole('button', { name: /^Resultado/ }).click();
  52  |       await page.getByRole('button', { name: /^Escala/ }).click();
  53  |     });
  54  | 
  55  |     // The dashboard offers the quick registration entry.
  56  |     await page.goto('/dashboard');
  57  |     await page.getByRole('link', { name: /Registrar agora/i }).click();
  58  |     await expect(page).toHaveURL(/\/registrar$/);
  59  |     await expect(page.getByRole('heading', { name: 'Registro de Hoje' })).toBeVisible();
  60  | 
  61  |     // Starts in abbreviations and hides the full names.
  62  |     await expect(page.getByRole('heading', { name: 'EXE' })).toBeVisible();
  63  |     await expect(page.getByRole('heading', { name: 'Exercício Físico' })).toHaveCount(0);
  64  |     await expect(page.locator('input[type="date"]')).toHaveCount(0);
  65  | 
  66  |     // Save only two indicators, with an optional observation.
  67  |     await page
  68  |       .getByRole('group', { name: 'Resposta de EXE' })
  69  |       .getByRole('button', { name: 'Não' })
  70  |       .click();
  71  |     await page.getByLabel('Resposta de CAF (valor numérico)').fill('0');
  72  |     await page.getByLabel(/Observação do dia/i).fill('noite fria');
  73  |     await page.getByRole('button', { name: 'Salvar registro' }).click();
  74  |     await expect(page.getByText(/2 registros salvos e confirmados/i)).toBeVisible();
  75  | 
  76  |     // Values are visible in privacy mode; an unanswered indicator is absent,
  77  |     // distinct from zero and from "Não".
  78  |     await expect(page.getByLabel('Valor de hoje de EXE')).toHaveText('Não');
  79  |     await expect(page.getByLabel('Valor de hoje de CAF')).toHaveText('0 xícaras');
  80  |     await expect(page.getByLabel('Valor de hoje de ENE')).toHaveText('Sem registro');
  81  |     await expect(page.getByText('noite fria').first()).toBeVisible();
  82  | 
  83  |     // A multiple-frequency indicator creates a second event and applies sum.
  84  |     await page.getByLabel('Resposta de CAF (valor numérico)').fill('2');
  85  |     await page.getByRole('button', { name: 'Salvar registro' }).click();
  86  |     await expect(page.getByText(/registro salvo e confirmado/i)).toBeVisible();
  87  |     await expect(page.getByLabel('Valor de hoje de CAF')).toHaveText('2 xícaras');
  88  |     await expect(page.getByText('2 eventos · Soma')).toBeVisible();
  89  | 
  90  |     // A single-frequency indicator replaces the value of the current day only.
  91  |     await page
  92  |       .getByRole('group', { name: 'Resposta de ENE' })
  93  |       .getByRole('button', { name: '7', exact: true })
  94  |       .click();
  95  |     await page.getByRole('button', { name: 'Salvar registro' }).click();
  96  |     await expect(page.getByLabel('Valor de hoje de ENE')).toHaveText('7/10');
  97  | 
  98  |     await page
  99  |       .getByRole('group', { name: 'Resposta de ENE' })
  100 |       .getByRole('button', { name: '8', exact: true })
  101 |       .click();
  102 |     await page.getByRole('button', { name: 'Salvar registro' }).click();
  103 |     await expect(page.getByLabel('Valor de hoje de ENE')).toHaveText('8/10');
  104 |     await expect(page.getByRole('button', { name: /Excluir registro de ENE de Hoje/i })).toHaveCount(1);
  105 | 
  106 |     // Any record can be deleted, including a record already saved today.
  107 |     await page.getByRole('button', { name: /Excluir registro de EXE de Hoje/i }).click();
  108 |     await expect(page.getByText(/excluído e confirmado/i)).toBeVisible();
  109 |     await expect(page.getByLabel('Valor de hoje de EXE')).toHaveText('Sem registro');
  110 | 
  111 |     // Revealing names keeps values and chart numbers untouched.
  112 |     await page.getByRole('button', { name: /Alternar modo discrição e siglas/i }).click();
  113 |     await expect(page.getByRole('heading', { name: 'Exercício Físico' })).toBeVisible();
  114 |     await expect(page.getByText('2 xícaras').first()).toBeVisible();
  115 | 
  116 |     // Reopening the app starts in abbreviations again.
  117 |     await page.reload();
  118 |     await expect(page.getByRole('heading', { name: 'EXE' })).toBeVisible();
  119 |     await expect(page.getByRole('heading', { name: 'Exercício Físico' })).toHaveCount(0);
  120 | 
  121 |     expect(await overflow(page)).toBeLessThanOrEqual(0);
  122 |   });
  123 | });
  124 | 
```