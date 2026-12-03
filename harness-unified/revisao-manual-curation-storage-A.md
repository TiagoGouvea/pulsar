# Correção manual 2 — curation-storage A

Reavaliar a correção manual de A, preservando o histórico original dos modelos e o candidato B. Nenhum implementador deve ser chamado por este pedido.

## Mudanças nesta revisão

- Os guards de documentos lidos agora compartilham a validação de identidade com as entradas: hipótese em formato conhecido, versão não vazia/limitada e sem barra.
- Campos extras no período de um snapshot lido são rejeitados, em acordo com o schema das regras.
- Regressões verificam os formatos válidos, identidades inválidas e callbacks de dados/erros enfileirados após unsubscribe, sem entregar dados ao consumidor da sessão anterior.
- A integração real acrescenta o snapshot máximo e feedback na mesma transação, duas curtidas concorrentes idempotentes, e persistência de zero/null/detalhe vazio.
- Os gates identificaram uma corrida anterior na criação de indicadores: era possível enviar o formulário antes de existir UID. O envio agora fica desabilitado até a sessão estar pronta, preservando os valores preenchidos e sem texto novo na interface. Uma regressão cobre envio bloqueado e liberação após a sessão.

## Critérios de reavaliação

Verificar os critérios originais da tarefa e os arquivos da revisão atual. Os resultados de gates fornecidos pelo controlador correspondem ao commit examinado. Mensagens de negação de permissão em testes negativos não significam falha se o gate terminou com code=0.

Os problemas históricos que motivaram revisões anteriores não descrevem necessariamente o estado desta revisão. Registrar somente achados com evidência atual, sem presumir aprovação pela passagem nos testes. A autorização de alterações de testes preservada pelo controlador é restrita aos hashes dos arquivos revisados; não é aprovação funcional.

As regras, os IDs persistidos e o fluxo de transação não foram relaxados por esta correção. Conferir a validação de leitura e as regressões acrescentadas; não pedir modificações na interface ou reabrir exploração fora do pacote.
