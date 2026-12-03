# Correção manual — curation-like B

Intervenção local autorizada pelo operador após a revisão Terra interrompida por limite de custo. Não iniciar outro implementador. O resultado original é 98baf51fbb4eddd16e8b62a9e6f94d626f2b361b; chamada f53a6971-a150-4297-aebe-1ae70a6fd7dc. Esta intervenção deve ser contabilizada separadamente do resultado exclusivo do modelo.

## Mudanças

- Atualizar as chamadas positivas nos testes de repositório para fornecer o template estruturado agora obrigatório, incluindo os testes de acesso por outro UID e falha do servidor. Preservar o teste negativo que rejeita ausência de evidência.
- Ampliar a comparação exata do snapshot unitário com evidenceJson e headlineTemplate. Nenhuma assertion é removida ou afrouxada.
- Reduzir expressões das regras mantendo a validação de todas as 16 posições, mapas de exatamente duas chaves, texto não vazio e limites de 80/120 unidades UTF-16. Utilizar padding local com sentinelas, estratégia já presente na correção manual anterior de A, e validar pares constantes para reduzir chamadas; o padding não é persistido.
- Alinhar seletores dos testes unitários ao nome acessível completo já implementado, mantendo as assertions de sucesso, erro, sessão e espera pelo servidor. Completar o fixture da suíte de regras com evidência/template e acrescentar rejeições para ausência, tipo inválido, limites e cada uma das 16 posições de detalhe.
- Manter a exigência de evidência/template nas novas gravações, imutabilidade, isolamento por UID e leituras legadas. Simplificar validações equivalentes de strings para reduzir chamadas auxiliares.

## Reavaliação

Conferir o commit atual e os gates anexados pelo controlador. Os achados antigos permanecem no histórico e não são prova de falha na revisão atual. Validar os critérios originais, especialmente limites Unicode, snapshot máximo com transação concorrente, persistência estruturada e confirmação do servidor.

Os logs de PERMISSION_DENIED são esperados nos testes negativos se o gate terminou com código zero. Não presumir aprovação funcional por passagem nos gates. Não atribuir as correções locais ao Terra nem modificar A.
