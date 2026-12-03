# Portas ocupadas — curation-like A

Em 28/11/2026, às 16:23–16:25, o contrato local não conseguiu iniciar os emuladores porque o preview anterior de `curation-storage-B` ocupava 4423, 4523, 8123 e 9123. Os processos identificados foram Firebase/Node 47505 e Firestore/Java 48038. O operador interrompeu o ambiente; as portas foram verificadas livres antes da validação seguinte. Nenhum processo foi encerrado pelo agente.

O harness confundiu falha de inicialização com reprovação da aplicação e iniciou uma correção GLM. O modelo identificou a causa externa, não alterou código e relatou verificações em portas alternativas. Ao repetir o contrato nas portas ocupadas, o controlador classificou o resultado como correção sem progresso.

## Custo e atribuição

A chamada desnecessária é `51b63fc8-dc09-44b4-95d4-fc1c5a9657c8`, rodada 1. Estimativas registradas: US$ 0,0392994875 primários mais US$ 0,0036764114 de reflexão, total US$ 0,0429758989. Não há cobrança conciliada desses valores.

Essa falha é de infraestrutura/orquestração e não demonstra defeito no código do GLM. Deve ser separada das falhas de qualidade do modelo; os custos reais/estimados continuam na comparação. As reservas e a rodada já registrada não foram apagadas nem reiniciadas. O diagnóstico foi acrescentado ao JSONL como `candidate.environment_failure_diagnosed`, preservando eventos e respostas originais.

## Correção do controlador

- Verifica as portas configuradas dos emuladores e do E2E antes de chamar implementadores/correções.
- Repete a verificação antes dos gates e reconhece a colisão de inicialização caso ela aconteça depois da checagem.
- Pausa com causa de ambiente, sem oferecer uma correção paga para portas ocupadas. Não mata servidores nem muda portas automaticamente.
- Na retomada, revalida localmente um candidato cujo gate salvo falhou por portas, antes de considerar outra correção.
- `--gates-only` valida os candidatos existentes e informa os ainda não implementados, sem criar B ou chamar julgadores.

O código de A foi preservado na revisão `c525898ef82a98663fafde64a875874219ee6c0b`; a rodada não alterou arquivos em relação à implementação `fd9c07e`. O teto autorizado pelo operador permanece em US$ 6,55.

## Verificação e continuação

O controlador passou em 136 testes, TypeScript, lint e build. As regressões verificam o bloqueio antes da primeira implementação, manutenção do processo dono da porta, corrida durante o gate, retomada local sem recodificar A e continuidade posterior para B.

A validação real de A usa `resume curation-like --gates-only --non-interactive`, sem chamadas a modelos. O resultado fica no [registro estruturado](incidente-portas-curation-like.json).

Após a validação local aprovada, o operador retoma o trabalho produtivo:

```sh
cd /Users/tiagogouvea/www/treinamento/Pulsar/harness-unified
nvm use
yarn harness resume curation-like
```

Essa retomada aproveita A e pode iniciar B e os julgamentos, conforme o orçamento. Não usar run para recomeçar nem autorizar outra correção só para liberar portas.

## Resultado da validação real

A colisão de portas foi resolvida. Contrato, TypeScript, lint, suíte e build passaram, sem alterar A ou chamar modelos. O E2E terminou com uma falha separada: a fixture faz GET sem autenticação e recebe HTTP 403. [Diagnóstico do teste](curation-like-A-e2e-diagnosis.json). Não foram removidas assertions nem alteradas regras ou código do candidato.

Chamadas produtivas permaneceram em 18 e reservas em 32. B e julgadores não foram iniciados. Ao dar resume, o GLM ainda tem uma rodada automática para corrigir a fixture; os gates terão de passar antes de julgar. A continuação permanece sujeita ao orçamento.

O diagnóstico HTTP 403 foi preparado em A/gate-diagnosis.json e será incluído no feedback da próxima correção somente se corresponder ao commit atual. Não é reflexão experimental nem altera o código do candidato. O carregamento desse contexto, a retomada e a alocação de julgadores tiveram oito testes direcionados adicionais aprovados, além de TypeScript, lint e build.
