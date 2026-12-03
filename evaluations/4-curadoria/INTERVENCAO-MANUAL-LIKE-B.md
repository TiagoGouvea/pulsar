# Intervenção manual — curation-like B

Autorização: o operador escolheu “Correção local documentada” após a revisão do Terra interrompida. Esta intervenção usa somente edição e validação locais. Nenhum implementador ou julgador é chamado pelo agente.

## Origem e atribuição

- Modelo original: gpt-6.1-terra, alias coder-b, via OpenAI direta/Pi.
- Chamada interrompida: f53a6971-a150-4297-aebe-1ae70a6fd7dc.
- Revisão original preservada: 98baf51fbb4eddd16e8b62a9e6f94d626f2b361b.
- Pedido original preservado: 67d7af0bfae9b3e867d1065735984a6ea2a68e249e11c27aa2f89ef926363718.
- Custo estimado daquela chamada: US$ 0,25330695; não é comprovação de cobrança.
- A intervenção manual não conta como sucesso exclusivo do Terra. O candidato A não foi alterado.

## Correção

O modelo endureceu corretamente as novas gravações para exigir evidência/template, mas deixou testes positivos usando o contrato antigo. O rótulo acessível foi melhorado para conter o insight e os testes unitários ainda exigiam somente “Curtir”. Fixtures foram alinhados e a comparação exata do snapshot passou a incluir os dois campos, sem remover assertions. O teste de rejeição por ausência de evidência permanece.

As regras excediam 1.000 expressões nos maiores payloads. A solução mantém os limites e todas as posições com padding transitório e validação em pares; remove verificações redundantes de campos que já são obrigatoriamente acessados. Foram acrescentadas rejeições de evidência/template ausentes, inválidos e grandes, além de uma regressão para detalhe inválido em cada uma das 16 posições. Nenhuma tela foi alterada.

O harness também foi corrigido: um limite individual após validação do parcial não esconde gates reprovados nem oferece aumento sem implementação a retomar. Parciais aprovados seguem somente aos julgamentos financiados. Uma revisão manual explícita pode substituir o pedido interrompido do mesmo candidato após aprovação local, com human_revision.superseded e preservação do original.

## Evidências

[Hashes e autorização anteriores](intervencao-manual-like-B/before.json) · [Quatro falhas originais](intervencao-manual-like-B/gates-before.json) · [Contrato após correção](intervencao-manual-like-B/contract-after.log) · [Gates locais](intervencao-manual-like-B/local-gates.json) · [Harness: 169 testes e verificações aprovadas](intervencao-manual-like-B/harness-verify.log).

Estado: todos os gates locais da aplicação passaram (contrato, TypeScript, lint, testes, build e 44 E2E), e o harness passou em 169 testes e verificações. Commit manual: `ab9302f75b922c14450c9adcf0f5a8d8625d78a0`. Os julgadores ainda não aprovaram esta revisão manual; não aceitar ou integrar agora. Teto permanece US$ 8,85. O saldo anterior de US$ 0,6295 cobre a reserva planejada de US$ 0,50 para os dois julgadores e auxiliares, sem garantia de aprovação de qualidade.

A auditoria confirmou as mesmas 29 chamadas e 47 reservas, todos os resultados brutos preservados e nenhuma nova inferência. [Auditoria final](intervencao-manual-like-B/after.json). O branch principal e a aplicação integrada não foram alterados por este commit.

## Próximos comandos

Não executar resume nem revise para esta intervenção. Os testes positivos foram alinhados ao novo contrato e os seletores exigem o nome acessível completo; nenhuma assertion foi removida. A proteção do harness exige aprovação humana explícita para as alterações destes três arquivos:

- src/features/curation/like-ui.test.tsx
- src/features/curation/repository.spec.ts
- tests/rules/curation-repository.integration.spec.ts

A aprovação fica vinculada ao hash Git exato; não aprova a funcionalidade nem dispensa gates ou julgadores. A comparação unitária do snapshot foi ampliada, e o caso negativo missing-evidence permanece. [Alterações completas desta intervenção](intervencao-manual-like-B/manual.diff).

Execute em sequência e continue para a linha seguinte somente se a anterior terminar com sucesso:

```bash
cd /Users/tiagogouvea/www/treinamento/Pulsar/harness-unified
nvm use
yarn harness approve-tests curation-like B ab9302f75b922c14450c9adcf0f5a8d8625d78a0
yarn harness review curation-like B --gates-only --non-interactive
yarn harness review curation-like B --check --non-interactive
yarn harness review curation-like B --non-interactive
```

Os três primeiros comandos do harness são locais. O último chama somente os dois julgadores pendentes e auxiliares dentro do teto existente; nenhuma nova implementação por modelo é iniciada. A prévia confirmou US$ 0,50 de reserva, saldo US$ 0,6295 e adicional zero. Ao final dos julgamentos, seguir a orientação resultante antes de avaliar/aceitar B; aprovação de qualidade ainda não é garantida.

