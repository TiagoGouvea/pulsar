# Recuperação dos testes de dashboard B — 26/11

Revisão atual: `a8aec107b47c1d8d5c8984c26bd6d6b67265c2cc`. Base preservada: `375994f66ca3d4cc3d21d0167317a1d207f6a97e`.

O parcial do GLM continha dois parênteses extras, perdeu três helpers de fixtures e misturou o teste de registro com o teste de associação. Corrigido sem alterar o motor, a tela ou os dados de produção. Restaurados também os testes de registro e de conta salva a partir de statistics aprovado.

Duas expectativas dos novos testes foram corrigidas de forma explícita: excluir dias abaixo do limiar remove a associação, preservando o retrato factual válido; dois indicadores com dois dias comparáveis produzem dois cartões de comparação. Não foram desligados testes nem relaxados limiares do motor. Os 234 testes unitários de B, lint e typecheck passaram localmente.

A proteção literal bloqueia a mudança de assertions até sua aprovação. Confira o [patch](manual-fixes/dashboard-B-test-recovery.patch). Se concordar, pare os previews e execute:

```bash
nvm use
yarn harness approve-tests dashboard B a8aec107b47c1d8d5c8984c26bd6d6b67265c2cc
yarn harness resume dashboard --gates-only
```

Ambos os comandos são locais: não chamam modelos nem criam reservas. O segundo repetirá os gates sem iniciar outra implementação, correção ou julgamento pago. A continua bloqueado na proteção de testes e não foi alterado nesta recuperação.

O limite de saída dos workers foi reduzido para 8192 tokens por requisição, retentativas automáticas do SDK desativadas e erros 401/402/403 deixam de disparar recuperação paga ou outras correções. Quando nenhum candidato passa nos gates, nenhum julgador é chamado. Candidatos reprovados também deixam de ser enviados ao julgador quando existe outro aprovado.

Teto do harness preservado em US$ 23; reservas incertas US$ 22,80; disponível US$ 0,20. Remover o limite da chave no OpenRouter não modifica esse saldo. A retomada paga normal exige revisão posterior do orçamento; não houve conciliação de reservas.
