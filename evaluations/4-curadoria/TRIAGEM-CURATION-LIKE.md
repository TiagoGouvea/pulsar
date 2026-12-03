# Triagem técnica — curation-like após duas correções

Data: 29/11/2026. Análise local do código e dos testes; não foram chamados modelos nem executados novos testes. Não houve alteração na aplicação, nos pareceres originais ou na elegibilidade. Os gates salvos passaram, mas os dois julgadores reprovaram a entrega. A e B já usaram 2/2 correções automáticas.

Revisões: A `07c778d4a54e203c6f80344e0dc3044743550417`; B `3996bf0e6fb6d01f5d48fd75b2c1a928e0fa165c`. Critérios: plano fixado de curation-like e regras comuns de `docs/etapa-4-curadoria.md`, especialmente a permissão de estados e erros curtos na interface.

## Parecer sobre B

| Achado | Triagem | Evidência e consequência |
| --- | --- | --- |
| Sucesso antes da confirmação | Não demonstrado; não deve orientar uma correção como fato | useLikes.ts aguarda likeInsight; repository.ts aguarda runTransaction e waitForPendingWrites. O liked local acontece depois disso. A ausência de um callback posterior do listener não demonstra escrita ainda pendente. Os critérios exigem persistência confirmada, não exclusividade do listener como fonte de atualização. |
| Falta de consulta ao snapshot existente | Improcedente | repository.ts consulta snapshot e feedback com transaction.get e só cria documentos ausentes. O lock de UI é adicional; a idempotência não depende apenas dele. |
| Salvando/erro são textos explicativos proibidos | Improcedente | A regra comum 6 permite rótulos, estados, ações e erros curtos. A regra 4 exige erro curto na falha. O componente tem aria-busy e mensagens objetivas, sem explicação de regras. |
| Ícone de 20px viola alvo de 44px | Improcedente como violação do alvo | O alvo é o botão min-h/min-w 44px, não o desenho do ícone. O E2E verifica largura e altura do botão. |
| Rótulos Curtir iguais entre cartões | Melhoria de acessibilidade recomendada; major não justificado só pelo relato | Diferenciar o nome acessível usando o título/identidade já presente no cartão ajuda a navegação. Fazer isso sem adicionar texto de apoio visível. |
| Não haver repetição após sucesso | Exigência indevida de comportamento; cobertura pode melhorar | Após sucesso o botão fica desabilitado para impedir repetição. Não é necessário liberar outra curtida. A transação real e testes de concorrência cobrem duplicatas. O E2E pode identificar explicitamente o mesmo feedback/snapshot após recarga e tentativa repetida. |
| Campos estruturados opcionais | Procedente no contrato de novas gravações | A UI exige headlineTemplate e escreve evidenceJson, mas a API do repositório e os validadores aceitam ausência dos dois; há teste que cria snapshot sem template. Exigir estrutura nas novas curtidas, preservando leitura/imutabilidade dos registros legados. |
| Limites UTF-16 versus code points | Divergência procedente; reprodução complementar necessária | model.ts usa string.length para detalhe; rules usa regex de comprimento. O próprio comentário/teste registra unidades diferentes. O teste rejeita 41 emojis no cliente, mas só comprova recusa direta de 81 no servidor. Falta confrontar o mesmo payload no limiar divergente. Alinhar o contrato e testar os mesmos valores no cliente e no emulador. Não afirmar que o caso divergente foi executado nesta triagem. |
| Trocar padding por validação por count enfraquece toda a regra | Não demonstrado | O código valida cada posição existente e limita a lista a 16. A estratégia evita trabalho desnecessário; não deve ser revertida por si só. O ponto concreto a corrigir é a equivalência dos limites, preservando o teto de expressões das regras. |
| Recarga/snapshot sem nenhuma evidência real | Parcialmente improcedente; há uma lacuna específica | O E2E real consulta savedInsights e confere false/zero em evidenceJson após recarga. Outro E2E verifica um snapshot e estado restaurado. Melhorar conferência de ID/hipótese/versão do feedback e snapshot pareados, sem dizer que não existe prova real. |
| Falha e nova tentativa ausentes | Improcedente | like-ui.test.tsx cobre falha, estado não curtido, reabilitação e tentativa bem-sucedida. A integração real testa gravação negada, ausência de órfãos e nova tentativa. |

## Parecer sobre A

A tem lacunas reais mais abrangentes: o snapshot preserva IDs, período e amostra, mas o detalhe/métrica continuam renderizados sem evidência bruta e template estruturado; o listener não filtra hasPendingWrites. Isso justifica conferir confirmação/estado e completar a representação histórica. A afirmação de que A só usa mocks é excessiva: seu E2E consulta documentos reais de snapshot e feedback, verifica ID, indicadores e amostra e depois recarrega. Pode-se fortalecer a associação do mesmo par após a recarga.

## Direcionamento proposto

Priorizar B para uma revisão explícita e delimitada, pois já persiste a evidência completa e espera a confirmação da escrita. Isso não é aceite nem aprovação de um candidato, e não apaga os achados dos julgadores.

1. Unificar a unidade dos limites de texto entre cliente e regras. Testar abaixo/no/acima, ASCII, acentos e caracteres fora do BMP; enviar diretamente ao emulador os mesmos payloads que o cliente aceita/rejeita. Demonstrar o payload máximo completo sem exceder 1000 expressões. Preservar a otimização por count se os invariantes continuarem equivalentes.
2. Exigir evidência e template válidos nas novas curtidas e impedir o caminho sem estrutura. Preservar a leitura dos snapshots legados e sua imutabilidade. Validar referências/identidade no cliente e tornar explícita a presença/limites no servidor, sem exigir um parser JSON inexistente nas regras ou reabrir coleções protegidas.
3. Fortalecer o E2E para conferir o ID/hipótese/versão do feedback e snapshot do mesmo usuário antes e depois da recarga e da tentativa repetida. Manter false/zero e concorrência reais já existentes. O botão não deve ser reabilitado após sucesso só para possibilitar um segundo clique.
4. Diferenciar o nome acessível do botão com informação já existente no cartão. Manter alvo de 44px, aria-pressed/aria-busy e estados/erros curtos permitidos. Não acrescentar explicações visíveis.
5. Preservar a confirmação atual do repositório e os testes de falha/idempotência. Se houver mudança para estado exclusivamente derivado do listener, cobrir também o reconhecimento de metadados do servidor; não alterar arquitetura apenas por um achado que desconsiderou o await existente.

Não remover assertions para obter aprovação. Mudanças necessárias em fixtures/contratos devem ser explicadas e continuar sujeitas à aprovação de hashes quando a proteção de testes detectar alterações intencionais.

## Próxima execução

Sair do menu antigo com 0. Não usar resume para criar uma terceira correção automática. A recomendação e as ressalvas foram inseridas em avaliacao-curation-like.md, mantendo as perguntas humanas intactas. Antes de decidir por uma revisão paga, consultar:

```bash
cd /Users/tiagogouvea/www/treinamento/Pulsar/harness-unified
nvm use
yarn harness revise curation-like B --check
```

O --check não chama modelos. O operador continua decidindo sobre qualquer adicional; esta triagem não aumentou limites. revise, se explicitamente executado depois, chama o implementador B uma vez e só chama os julgadores após gates aprovados, dentro do orçamento da etapa 4. A avaliação visual humana e o aceite ficam para depois de uma comparação elegível.
