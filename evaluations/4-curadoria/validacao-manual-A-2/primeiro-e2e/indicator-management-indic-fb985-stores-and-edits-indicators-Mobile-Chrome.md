# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: indicator-management.spec.ts >> indicator management >> creates, reorders, archives, restores and edits indicators
- Location: tests/e2e/indicator-management.spec.ts:20:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('heading', { name: 'Café' })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('heading', { name: 'Café' }) with timeout 5000ms
  - waiting for getByRole('heading', { name: 'Café' })

```

```yaml
- banner:
  - text: science Pulsar Beta V1
  - button "Alternar modo discrição e siglas" [pressed]: Nomes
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
        - text: Café
      - text: Sigla Modo Siglas
      - textbox "Sigla":
        - /placeholder: "EX: DIS"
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
      - 'button "Booleano Sim / Não (ex: treinou?)"'
      - button "Escala 0 a 10, percepção"
      - button "Número + Unidade mg, horas, bpm, ml" [pressed]
      - button "Opções Ordenadas Ruim → Excelente"
      - text: Unidade de medida
      - button "Sem unidade"
      - button "xícaras" [pressed]
      - button "comprimidos"
      - button "doses"
      - button "minutos"
      - button "horas"
      - button "mg"
      - button "kg"
      - textbox "Unidade de medida":
        - /placeholder: Ou digite uma unidade personalizada
        - text: xícaras
      - text: Mínimo
      - textbox "Mínimo permitido":
        - /placeholder: opcional
      - text: Máximo
      - textbox "Máximo permitido":
        - /placeholder: opcional
      - text: Passo
      - textbox "Passo de variação": "1"
    - region "Frequência diária":
      - text: Frequência diária Quantas vezes você avalia no dia?
      - group "Frequência diária":
        - button "1x ao dia Único"
        - button "Múltiplos registros" [pressed]
      - text: "Agregação p/ correlações: Imutável após o 1º registro"
      - group "Agregação diária":
        - button "Somasugerida" [pressed]
        - button "Média"
        - button "Último"
      - text: "Ex.: 2 + 3 + 1 registrados no dia viram 6."
    - complementary:
      - text: Trava de integridade científica
      - paragraph:
        - text: Tipo de resposta, unidade e agregação tornam-se
        - strong: definitivos após o primeiro registro
        - text: para preservar o rigor da análise. Nome, sigla, ordem e direção podem ser atualizados a qualquer momento.
    - button "Salvando…" [disabled]
    - button "Cancelar"
```

# Test source

```ts
  1   | import { expect, test } from '@playwright/test';
  2   | 
  3   | /**
  4   |  * REQ-2-001 end-to-end: create indicators with the four response types is
  5   |  * covered per-field by unit and rules tests; this spec walks the real
  6   |  * management flow against the Firebase emulators — create, edit, reorder,
  7   |  * archive, restore — and checks the mobile reflow contract.
  8   |  */
  9   | 
  10  | async function overflow(page: import('@playwright/test').Page): Promise<number> {
  11  |   return page.evaluate(() => {
  12  |     const doc = document.documentElement;
  13  |     return doc.scrollWidth - doc.clientWidth;
  14  |   });
  15  | }
  16  | 
  17  | test.describe('indicator management', () => {
  18  |   test.use({ viewport: { width: 390, height: 844 } });
  19  | 
  20  |   test('creates, reorders, archives, restores and edits indicators', async ({ page }) => {
  21  |     await page.goto('/indicators');
  22  | 
  23  |     // Start in privacy mode, then reveal names for this management flow.
  24  |     expect(await page.locator('[data-desktop-only]').count()).toBe(0);
  25  |     await expect(page.getByRole('button', { name: /Alternar modo discrição e siglas/i })).toBeVisible();
  26  |     await page.getByRole('button', { name: /Alternar modo discrição e siglas/i }).click();
  27  | 
  28  |     // Empty account: no indicator is created automatically.
  29  |     await expect(page.getByRole('heading', { name: 'Nenhum indicador ainda' })).toBeVisible();
  30  | 
  31  |     // 1. Create a numeric factor with multiple records and suggested sum.
  32  |     await page.getByRole('link', { name: /Criar primeiro indicador/i }).click();
  33  |     await expect(page.getByRole('heading', { name: 'Novo Indicador' })).toBeVisible();
  34  | 
  35  |     await page.getByLabel(/Nome do Indicador/i).fill('Café');
  36  |     await page.getByRole('button', { name: /Número \+ Unidade/ }).click();
  37  |     await page.getByRole('button', { name: 'xícaras' }).click();
  38  |     await page.getByRole('button', { name: /Múltiplos/ }).click();
  39  |     await expect(page.getByRole('button', { name: /Soma/ })).toHaveAttribute('aria-pressed', 'true');
  40  |     await page.getByRole('button', { name: 'Criar Indicador' }).click();
  41  | 
> 42  |     await expect(page.getByRole('heading', { name: 'Café' })).toBeVisible();
      |                                                               ^ Error: expect(locator).toBeVisible() failed
  43  |     await expect(page.getByRole('heading', { name: 'Fatores' })).toBeVisible();
  44  |     await expect(page.getByText('Numérico (xícaras)')).toBeVisible();
  45  |     await expect(page.getByText('Soma diária')).toBeVisible();
  46  | 
  47  |     // 2. Create a boolean factor.
  48  |     await page.getByRole('link', { name: /Novo Indicador/i }).click();
  49  |     await page.getByLabel(/Nome do Indicador/i).fill('Meditação');
  50  |     await page.getByRole('button', { name: /Booleano/ }).click();
  51  |     await page.getByRole('button', { name: 'Criar Indicador' }).click();
  52  |     await expect(page.getByRole('heading', { name: 'Meditação' })).toBeVisible();
  53  | 
  54  |     // 3. Create a scale result with an ideal range.
  55  |     await page.getByRole('link', { name: /Novo Indicador/i }).click();
  56  |     await page.getByRole('button', { name: /Resultado/ }).click();
  57  |     await page.getByLabel(/Nome do Indicador/i).fill('Foco');
  58  |     await page.getByRole('button', { name: /Escala 0 a 10/ }).click();
  59  |     await page.getByRole('button', { name: /Faixa ideal/ }).click();
  60  |     await page.getByLabel('Mínimo ideal').fill('7');
  61  |     await page.getByLabel('Máximo ideal').fill('10');
  62  |     await page.getByRole('button', { name: 'Criar Indicador' }).click();
  63  | 
  64  |     await expect(page.getByRole('heading', { name: 'Resultados' })).toBeVisible();
  65  |     await expect(page.getByRole('heading', { name: 'Foco' })).toBeVisible();
  66  |     await expect(page.getByText('Faixa ideal (7 a 10)')).toBeVisible();
  67  | 
  68  |     // 4. Reorder within Fatores: Meditação moves above Café.
  69  |     const cardNames = page.locator('section[aria-labelledby="factors-heading"] h3');
  70  |     await expect(cardNames).toHaveCount(2);
  71  |     await expect(cardNames.nth(0)).toHaveText('Café');
  72  |     await page.getByRole('button', { name: 'Mover Meditação para cima' }).click();
  73  |     await expect(cardNames.nth(0)).toHaveText('Meditação');
  74  |     await expect(cardNames.nth(1)).toHaveText('Café');
  75  | 
  76  |     // 5. Archive Café through the options sheet.
  77  |     await page.getByRole('button', { name: 'Opções para Café' }).click();
  78  |     await expect(page.getByRole('dialog', { name: 'Opções do Indicador' })).toBeVisible();
  79  |     await page.getByRole('button', { name: 'Arquivar indicador' }).click();
  80  | 
  81  |     await expect(page.getByRole('button', { name: /Arquivados\s*1/ })).toBeVisible();
  82  |     await expect(cardNames).toHaveCount(1);
  83  |     await expect(cardNames.nth(0)).toHaveText('Meditação');
  84  | 
  85  |     // The archived indicator keeps its history and can be restored.
  86  |     await page.getByRole('button', { name: 'Seção de arquivados' }).click();
  87  |     await expect(page.getByRole('heading', { name: 'Café' })).toBeVisible();
  88  |     await expect(page.getByText(/histórico preservado nas análises/i)).toBeVisible();
  89  |     await page.getByRole('button', { name: 'Restaurar Café' }).click();
  90  |     await expect(page.getByRole('button', { name: /Arquivados\s*0/ })).toBeVisible();
  91  |     await expect(cardNames).toHaveCount(2);
  92  | 
  93  |     // 6. Edit the result: the name stays editable.
  94  |     await page.getByRole('button', { name: 'Opções para Foco' }).click();
  95  |     const options = page.getByRole('dialog', { name: 'Opções do Indicador' });
  96  |     await expect(options).toBeVisible();
  97  |     await options.getByRole('button', { name: 'Editar parâmetros' }).click();
  98  |     await expect(page.getByRole('heading', { name: 'Foco' })).toBeVisible();
  99  |     await page.getByLabel(/Nome do Indicador/i).fill('Foco Profundo');
  100 |     await page.getByRole('button', { name: 'Salvar alterações' }).click();
  101 | 
  102 |     await expect(page.getByRole('heading', { name: 'Foco Profundo' })).toBeVisible();
  103 |     await expect(page.getByText(/Foco Profundo atualizado/i)).toBeVisible();
  104 | 
  105 |     // No horizontal scrolling at any stage of the flow.
  106 |     expect(await overflow(page)).toBeLessThanOrEqual(0);
  107 |   });
  108 | });
  109 | 
  110 | for (const viewport of [
  111 |   { name: '390px (mobile)', width: 390, height: 844 },
  112 |   { name: '430px (mobile-lg)', width: 430, height: 932 }
  113 | ]) {
  114 |   test(`indicator screens reflow at ${viewport.name}`, async ({ page }) => {
  115 |     await page.setViewportSize({ width: viewport.width, height: viewport.height });
  116 | 
  117 |     await page.goto('/indicators');
  118 |     await expect(page.getByRole('heading', { name: 'Meus Indicadores' })).toBeVisible();
  119 |     expect(await overflow(page)).toBeLessThanOrEqual(0);
  120 | 
  121 |     await page.goto('/indicators/new');
  122 |     await expect(page.getByRole('heading', { name: 'Novo Indicador' })).toBeVisible();
  123 |     expect(await overflow(page)).toBeLessThanOrEqual(0);
  124 |     expect(await page.locator('[data-desktop-only]').count()).toBe(0);
  125 |   });
  126 | }
  127 | 
```