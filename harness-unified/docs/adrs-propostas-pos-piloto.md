# ADRs sugeridos após as duas primeiras entregas

Os sete ADRs da aplicação e os três do harness foram **aprovados pelo Tiago e formalizados em 29/11/2026**. Índices canônicos: [aplicação](../../docs/adr/application/README.md) e [harness](adr/README.md). A lista abaixo preserva a motivação das propostas; os textos formais aceitos são a referência para tarefas futuras, sem reclassificar julgamentos passados.

## Aplicação

| ID sugerido | Decisão proposta | Falhas que motivaram | Como verificar |
| --- | --- | --- | --- |
| APP-001 | Um contrato explícito para novas gravações, documentos lidos e Security Rules; preservar zero, false, null e ausência conforme o campo. | INC-4-010: guards aceitando identidades inválidas; INC-4-020: campos obrigatórios sem atualizar consumidores. | Enviar os mesmos payloads válidos/inválidos para validador e emulador; conferir identidade e limites. |
| APP-002 | Validar o maior payload permitido e as fronteiras Unicode dentro do limite de expressões das Rules. | INC-4-002 e reincidência em B: documentos válidos recusados por exceder 1.000 expressões. | Limites abaixo/no/acima; 16 linhas; payload máximo; transação concorrente real. |
| APP-003 | Sucesso de escrita somente após confirmação do servidor; dados locais pendentes não significam persistência. | Achado procedente em A sobre listener sem filtro de hasPendingWrites; distinguir das críticas improcedentes ao await de B (INC-4-019). | Teste com escrita pendente, negada e confirmada, listener real e recarga. |
| APP-004 | Snapshot imutável e estruturado: salvar evidência, referências, template, métricas, janela e identidade da versão no momento da ação. | INC-4-019/020: texto renderizado como representação insuficiente e caminho de nova gravação sem estrutura. | Alterar/excluir registros e renomear indicador depois do like; snapshot permanece igual e legível. |
| APP-005 | UID explícito no fluxo; impedir envio sem sessão pronta e descartar callbacks/estado da sessão anterior. | INC-4-011: formulário enviado antes de existir UID; testes de troca de sessão e isolamento. | Envio bloqueado até autenticação, troca de UID, callbacks tardios e duas contas. |
| APP-006 | Contratos e testes de integração usam o payload produzido pelo repositório real, com cliente autenticado; mocks complementam esse contrato. | INC-4-002/014/020: fixtures divergentes, REST sem autenticação e cobertura que não exercitava o caminho real. | UI/hook/repositório/regras, leitura do documento gravado, repetição e concorrência. |
| APP-007 | Mudança de contrato deve atualizar todos os consumidores e fixtures; preservar leituras legadas quando previsto, sem enfraquecer assertions. | INC-4-020: repositório exige evidência, mas fixtures ainda omitem template; rótulo acessível mudou sem atualizar seletores. | Suite completa e testes negativos continuam válidos; alterações protegidas são aprovadas pelo hash exato. |

Os ADRs da aplicação ficam na documentação canônica compartilhada `docs/adr/application/` (na raiz do monorepo), fora do escopo editável dos candidatos, e são fornecidos pelo controlador com hashes fixados por tarefa. DECISIONS.md contém decisões e histórico existentes; precisa de consolidação, não de cópia automática integral como regras novas.

## Harness

| ID sugerido | Decisão proposta | Falhas que motivaram | Como verificar |
| --- | --- | --- | --- |
| HAR-001 | Cada candidato possui aplicação, Auth, Firestore, Functions, regras, portas e projeto próprios na avaliação humana. | INC-4-022: preview de A usava backend de B e contaminou a avaliação. Formaliza a correção já aplicada. | A→A aceita, A→B rejeita no caso incompatível; cada UI salva/restaura no próprio backend; sem documentos cruzados. |
| HAR-002 | Classificar bloqueios de ambiente/provedor/orçamento separadamente de defeitos da aplicação; preservar parciais e resultados pagos. | INC-4-001/013/018/021: reparos pagos de ambiente, bloqueio financeiro fragmentado e limite apresentado como causa errada. | Portas ocupadas não chamam implementador; erro de limite não vira nota de qualidade; retomada não repete entrega paga. |
| HAR-003 | Julgamentos são vinculados a revisão, documentos, critérios e política; sugestões dos modelos não podem alterar a régua nem autoaprovar ADRs. | INC-4-009/019 e lacuna de Markdown: contexto histórico tratado como atual e achados sem base normativa. | Base e alterações do candidato distinguíveis; hashes entram no pacote/cache; propostas ficam pendentes fora do contexto produtivo. |

Os ADRs aceitos do harness ficam em `harness-unified/docs/adr/`. Não exigir dos julgadores da aplicação conformidade a regras internas do harness que não fazem parte do escopo apresentado.

## Como os modelos propõem novos ADRs

A reflexão já existente aceita `adrProposals`, vazio ou com no máximo uma sugestão por ator/turno. Pode ser usada por implementadores e julgadores. Não há uma geração adicional só para propor ADR. A saída pode consumir alguns tokens a mais, dentro do limite auxiliar existente.

Cada proposta registra título, escopo (application/harness), contexto, decisão sugerida, consequências, verificação e evidências. É salva com modelo, alias, papel e callId. O estado é sempre proposed e requiresHumanApproval=true. A coleta ocorre quando há reflexão disponível; limite/saldo podem impedir essa fase sem bloquear a entrega produtiva.

As propostas são reunidas por tarefa em `.harness/runs/<etapa>/tasks/<tarefa>/adr-proposals/REVIEW.md`, com JSONs de proveniência ao lado. A consulta local é:

```bash
yarn harness adr-proposals curation-dislike
```

Você marca sua decisão e observações no REVIEW.md. Em seguida o agente prepara o documento formal e sua inclusão no contexto de uma tarefa futura. Editar essa avaliação não ativa nenhuma regra automaticamente. Repetir a coleta não apaga suas anotações. JSON inválido passa primeiro pelo json-llm-repair e os casos não resolvidos ficam no registro privado, sem outra chamada ao modelo.

## Markdown nos julgamentos

Pacote v2: todos os Markdown versionados dentro da aplicação, incluindo AGENTS.md, README.md, docs e ADRs. São lidos dos objetos Git, não de arquivos locais alterados. As fontes oficiais declaradas na tarefa também são incluídas por conteúdo e hash validado, inclusive quando estão fora da pasta da aplicação. Documentos iguais à base são enviados uma vez; alterações e exclusões preservam também o conteúdo da base. Documento criado pelo candidato não se torna uma decisão aceita.

O conteúdo faz parte do vínculo de evidências/cache. A revisão fixa judgePacketVersion=2 para novas tarefas. Manifestos anteriores sem esse campo continuam usando o pacote v1, preservando respostas e julgamentos históricos. O teto de conteúdo conta código e Markdown; se exceder, a chamada é bloqueada explicitamente, sem truncar silenciosamente os documentos.
