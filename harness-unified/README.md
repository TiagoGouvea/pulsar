# Harness unified

## Relatórios por etapa

- [Etapa 3 — Insights: entregas, modelos, custos, falhas e próximos ajustes](checkpoints/etapa-3/RELATORIO.md).
- [Dados auditáveis do relatório da etapa 3](checkpoints/etapa-3/dados.json).

## Etapa 4 — Curadoria: piloto pronto para o operador

[Guia completo e comandos](docs/etapa-4-curadoria.md) · [Experimentos e decisões](docs/experimentos-proxima-etapa.md) · [Autorização de orçamento](stages/4-curadoria/budget.json).

Plano ativo: oito tarefas, com piloto restrito a `curation-storage` e `curation-like`. A = GLM 5.3 via OpenRouter; B = Terra (`codex-mid`) via OpenAI direta, ambos no Pi. Julgadores: DeepSeek 1017 e Haiku 5.5. Teto combinado: **US$ 5**, incluindo auxiliares; execução bloqueada após as duas tarefas.

```sh
nvm use
yarn harness validate
yarn harness preflight
yarn harness plan-check
yarn harness run curation-storage --check
yarn harness run curation-storage
```

Somente o último comando inicia inferência. Operador inicia o run; não há execução automática. Para interrupção da tarefa iniciada: `yarn harness resume curation-storage`. Custos ativos: `yarn harness costs`; histórico preservado: `yarn harness costs 3-insights`. Configuração e plano anteriores: `stages/3-insights/`. Os comandos e referências abaixo documentam a etapa 3; para a etapa 4, use o guia acima.

## Avaliação manual de A e B com histórico

Pare os servidores/emuladores iniciados anteriormente com Ctrl+C. Na pasta do harness:

```sh
nvm use
yarn harness preview
```

O comando abre A em http://127.0.0.1:3124 e B em http://127.0.0.1:3123, com um único
conjunto de emuladores locais e Node 22 para as aplicações. Não executa modelos nem
altera arquivos fonte dos candidatos. Se uma porta já estiver ocupada, não encerra
servidores alheios: informa para parar a execução anterior.

Abra as duas versões em abas de uma nova janela anônima e conclua o tutorial em cada
uma, criando os dois usuários locais. Em outro terminal, na pasta do harness:

```sh
yarn harness demo-seed --all-local-users
```

A carga atinge **todos os usuários desse Auth local**, com os mesmos quatro indicadores
`Exercício`, `Sono`, `Energia` e `Foco`, e 112 registros cobrindo
28 dias. São dados fictícios com padrões de associação e melhora nos últimos sete dias.
No motor B, o conjunto gerou duas tendências, duas associações e um resumo factual.
Não é necessário esperar dias nem alterar a data do computador. A pode não exibir os
insights: isso faz parte do resultado a avaliar, e A continua inelegível no julgamento.

O comando só usa loopback nas portas 9124/8123 e o projeto `demo-pulsar-codex`. Não apaga
indicadores/registros pessoais: repõe apenas documentos com IDs próprios `harness-demo-*`.
Repetir a carga no mesmo dia restaura os mesmos dados demonstrativos. A referência usada
fica registrada em `.harness/preview`. Ao encerrar os emuladores, os dados são temporários;
em uma nova sessão, use nova janela anônima e repita tutorial/carga.

Compare clareza dos cartões, números/períodos, privacidade por siglas e layout móvel.
Para observar recálculo sem remontagem, deixe o dashboard aberto em uma aba e altere um
registro em outra da mesma versão. Registre sua avaliação em `avaliacao-statistics.md`.
Não execute `resume` durante a avaliação humana. Ctrl+C no preview encerra seus servidores.

## Cópia manual de diagnóstico de A

A entrega original não exibe o motor no dashboard. Para inspecionar sua saída sem alterar
o benchmark, há um patch manual versionado em `manual-fixes/statistics-A-dashboard.patch`.
Ele cria uma cópia com HEAD destacado, liga o motor existente à tela e identifica a
intervenção. As fórmulas, testes e julgamentos da entrega original não são alterados.

Mantenha `yarn harness preview` aberto. Em outro terminal, na pasta do harness:

```sh
nvm use
yarn harness preview-diagnostic
```

A diagnóstico: http://127.0.0.1:3125. B original continua em http://127.0.0.1:3123 e
A original em http://127.0.0.1:3124. Na porta 3125, use Começar agora e conclua o tutorial;
depois execute `yarn harness demo-seed --all-local-users` em outro terminal. A cópia recebe
o mesmo histórico. Não use resume: esta é uma intervenção manual de diagnóstico, sem
chamadas de IA e sem reiniciar as duas correções automáticas.

O patch verifica a revisão de origem e mantém o hash do motor original. Se houver
alterações conflitantes na cópia, ele bloqueia sem sobrescrevê-las. Seus resultados
não conferem elegibilidade ao A original: não há novo julgamento nem aceite automático.
As métricas ausentes e a elegibilidade informada pelo motor ficam explícitas, sem inventar
valores ou copiar a implementação de B. Registre feedback da cópia separadamente de A original.

## Executar a etapa 3

```sh
cd /Users/tiagogouvea/www/treinamento/Pulsar/harness-unified
nvm use
yarn harness validate
yarn harness run
```

O Tiago inicia a execução no terminal. O harness usa Node 24 ou superior. Para a aplicação, a preparação resolve a versão em `.nvmrc`, quando houver, ou `project.nodeVersion` (padrão 22) via nvm. Instalação, gates e o shell dos workers recebem esse Node automaticamente. O comando começa pelo motor estatístico e prepara duas implementações em worktrees destacadas. Cada implementador recebe os critérios detalhados e os documentos oficiais com hashes verificados. Após instalar dependências, o harness roda typecheck, lint, testes, build e E2E em emuladores, e solicita dois julgamentos independentes.

A configuração inicial usa Qwen Coder Next e GLM-5.3 para implementar e Gemini Flash e DeepSeek Flash para julgar. A configuração fica em `harness.config.json`. A existência dos modelos foi conferida no catálogo local Pi. As chamadas reais ainda precisam ser observadas durante o run do operador.

Os implementadores têm limite de 30 minutos por chamada; julgadores mantêm 20 minutos. Alterações somente de tempo no `resume` preservam o manifesto anterior e registram a mudança de protocolo, sem descartar a worktree. O terminal informa que o checkpoint foi preparado, sem imprimir seu caminho JSON.

O teto autorizado é US$ 15 (ampliado de US$ 13 por autorização do usuário em 21/11/2026). O harness reserva o valor configurado antes de cada chamada, acompanha o custo estimado do SDK e mantém reservas incertas até conciliação. A cobrança final depende do provedor. O consumo reportado e a exposição financeira ficam no histórico JSONL.

As credenciais são herdadas de `../harness-codex/.env` e sobrepõem variáveis homônimas do terminal. Para usar credenciais próprias, altere `environmentFile` e crie seu `.env` local.

## Correções automáticas limitadas

Cada candidato tem **duas rodadas de correção no total**, compartilhadas entre
reprovações de gates e achados major/blocker dos julgadores. O contador fica no JSONL,
não reinicia em `resume` e inclui correções interrompidas. Falta de orçamento antes
de iniciar a correção não consome rodada. A implementação inicial não é uma correção.

A correção usa o mesmo modelo e worktree, com feedback direcionado, checkpoint,
limite de 10 minutos e reserva de US$ 0,25 (recuperação de resposta e reflexão mantêm
suas reservas próprias). Os limites globais continuam aplicados. Cada correção repete
os gates; revisões dos julgadores ficam vinculadas ao conjunto exato de revisões Git
e são refeitas quando qualquer candidato muda. Minor sozinho não dispara correção.
Ao esgotar duas rodadas, o candidato permanece inelegível até intervenção/revisão se continuar reprovado. Se o worker for interrompido, o controlador revalida e salva o código parcial sem uma chamada extra ao modelo; em seguida encerra o candidato esgotado e tenta seguir para o próximo, respeitando o orçamento. Falhas de validação/escopo ainda bloqueiam o run com segurança.

O terminal destaca **APROVADO**, **REPROVADO**, **CORREÇÃO 1/2** e esgotamento do limite,
com os erros dos gates e achados dos julgadores. Os trechos de falha preservam os blocos de erro, locators e detalhes que aparecem antes do progresso/encerramento dos emuladores; o feedback também referencia o log completo e os artefatos E2E para o modelo. Candidatos antigos salvos com gates
reprovados também entram no fluxo de correção ao retomar.

Durante correções, um snapshot persistente protege as assertions dos testes existentes
contra alteração/remoção e bloqueia novas marcações skip/todo/only. É permitido corrigir
helpers/tipos/lint e adicionar assertions. Mudanças intencionais nas assertions existentes
exigem revisão humana. Essa proteção é conservadora e não substitui a revisão semântica
dos testes escritos na implementação inicial. As tentativas e snapshots anteriores ficam
preservados. O aceite integra o diff completo do candidato, incluindo todas as correções.

## Bloqueio por orçamento

Ao faltar saldo para uma reserva, o terminal mostra o teto, cobranças conciliadas,
reservas pendentes/incertas, saldo para novas reservas, valor solicitado e diferença.
Mostra também a soma parcial das estimativas do SDK nos turnos produtivos disponíveis,
sem incluir reflexões. Reservas incertas não são tratadas como cobranças efetivas e
não são liberadas com base nessas estimativas. O teto financeiro permanece fixado.

## Resposta final vazia ou encerramento com erro

No adapter Pi, o harness registra `stopReason` e a mensagem de erro, inclusive quando
não há texto final. Antes da reflexão, tenta recuperar **somente a resposta final**
na mesma sessão, com ferramentas desativadas. É uma única tentativa, com até 60 segundos
e reserva de US$ 0,05 dentro do orçamento existente, além dos limites da chamada.
O custo é estimado pelo SDK; a cobrança continua pendente de conciliação.

Uma resposta parcial encerrada por erro, interrupção ou limite de saída não é tratada
como sucesso. Se a recuperação não produzir resposta utilizável, o harness bloqueia
com diagnóstico específico e preserva o código e os registros para `resume`.
Não executa reflexão sobre uma resposta produtiva inválida. A recuperação não aprova
os candidatos: os gates e julgamentos continuam obrigatórios.

## Validar código parcial antes de outra implementação

Se uma chamada anterior foi interrompida e deixou alterações na worktree, o `resume`
executa os gates antes de solicitar uma nova implementação. Isso funciona mesmo sem
`candidate.json`, com arquivos novos não rastreados ou commits já feitos na worktree.
A validação local não reserva uma nova chamada de implementação.

O mesmo tratamento vale quando a implementação inicial é interrompida durante o run:
o código parcial é preservado e validado, sem uma segunda implementação automática.
Uma worktree sem alterações não é promovida como resultado dessa recuperação. Alterações
fora da aplicação bloqueiam o fluxo. O relato do modelo não substitui os gates.

Após a validação, um candidato aprovado nos gates segue para os julgadores; um reprovado
entra nas duas correções limitadas, sem reiniciar os contadores nem liberar reservas
antigas. Os julgadores recebem os caminhos das worktrees para inspecionar o código real.
O teto de US$ 15 e as reservas de julgamentos/correções continuam aplicados.

## Retomada com checkpoint

O comando continua `yarn harness resume statistics`. Antes de repetir um implementador,
o harness monta um checkpoint JSON em `tasks/<tarefa>/<candidato>/checkpoints/`, usando
somente o histórico daquele ator e sua worktree. A tarefa e os documentos originais
continuam no prompt, acompanhados de:

- estado atual do Git, arquivos novos, resumo e trecho limitado do diff;
- motivo da parada, consumo registrado e último texto produtivo disponível;
- últimas ferramentas, resultados, falhas e verificações históricas disponíveis;
- critérios a conferir e instruções para continuar o código existente.

Critérios não são marcados como concluídos automaticamente. Resultados antigos precisam
ser conferidos contra os arquivos atuais. Comandos sem resultado registrado exigem
conferência dos efeitos antes de serem repetidos. Trechos grandes são truncados e
arquivos novos precisam ser lidos pelo modelo. Cada checkpoint é preservado separadamente.

As próximas chamadas gravam evidências produtivas em `calls/<id>/execution.jsonl`
durante o trabalho, inclusive antes de uma interrupção abrupta. A coleta congela antes
da reflexão experimental; reflexões não entram no checkpoint. Credenciais conhecidas
são mascaradas nos trechos. Tentativas antigas usam o Git e os registros disponíveis,
com ausência de histórico de ferramentas explicitada. A conversa e processos anteriores
não são restaurados. Candidatos já concluídos continuam sendo reaproveitados.

## Progresso no terminal

Os horários incluem o tempo desde o primeiro `run`: `[20:05:07 - 1m27s]`.
`resume` preserva essa origem; o tempo inclui pausas entre execuções.
Durante chamadas Pi e Codex, `·` indica turno, `T` início de ferramenta,
`✓` conclusão, `!` erro ou retentativa e `×` interrupção. As cores respeitam `NO_COLOR`.
O progresso é impresso somente quando há eventos, sem resumos periódicos.
Implementadores e julgadores mostram papel, modelo e alias no início e no encerramento. O início da reflexão identifica seu papel e o mesmo modelo. Ao encerrar a chamada, mesmo com falha, são exibidos duração e totais de turnos, ferramentas e eventos de erro/interrupção. Os totais incluem a reflexão quando ela ocorre na mesma chamada.

O encerramento por limite informa separadamente **tempo** ou **custo**, com duração, limite configurado e custo estimado disponível. O primeiro limite disparado é preservado durante o encerramento e registrado em JSONL.

## Avaliar e continuar

```sh
yarn harness status
yarn harness costs
yarn harness resume statistics
yarn harness accept statistics A
yarn harness run
```

O formulário `avaliacao-statistics.md` contém cinco perguntas. Os caminhos de cada candidato, seus gates, diffs e votos ficam em `.harness/runs/3-insights/tasks/statistics/comparison.json`. Abra outro terminal no caminho `cwd` para testar a aplicação correspondente. O aceite recebe A ou B e verifica gates, revisão e branch antes de integrar por fast-forward. Após aceitar o motor, run inicia dashboard.

A base e a configuração de um ensaio ficam congeladas. Alterações externas na aplicação exigem revalidação. Commits exclusivos do harness preservam a base da aplicação já congelada; o aceite integra o commit do candidato sobre a revisão corrente quando essa base de aplicação continua idêntica. As worktrees são preservadas para diagnóstico e comparação.

No Pi, a reflexão ocorre após congelar a resposta, com ferramentas desativadas e encerramento posterior da sessão. A reflexão via continuação do Codex CLI ainda fica marcada como indisponível. O painel completo, o processamento estruturado das respostas humanas e a integração da factory continuam no checklist do plano.

## Desenvolvimento e histórico

```sh
yarn verify
yarn harness import ../harness-codex/.harness/runs/run-mvnyl7vo-04a32244/state.json
```

A importação preserva as evidências anteriores em `.harness/runs/preparation/inherited.json`. A execução produtiva usa o histórico separado de `3-insights`. O ambiente atual compartilha temporariamente node_modules com o harness Codex por um link ignorado. Em uma instalação nova, execute yarn install.

As verificações locais usam dados sintéticos e processos locais. A validação de inferência real será feita na execução iniciada pelo Tiago.

## Problemas da etapa

O registro persistente fica em `../evaluations/3-insights/problems.json`, com relatório humano em `../evaluations/3-insights/PROBLEMAS.md`. Cada problema principal recebe um ID preservado nas reincidências. As notas de validação local possuem contagem própria. O fechamento da etapa deve incorporar todos os itens, incluindo os já resolvidos, conforme as instruções de `AGENTS.md`.

## Melhorias após avaliação humana

Preencha `avaliacao-<taskId>.md`. Para conferir orçamento, execute
`yarn harness revise statistics B --check`; para aplicar os comentários, use
`yarn harness revise statistics B`. O implementador configurado para B continua seu
código, o controlador roda os cinco gates e os dois julgadores reavaliam. Uma
implementação por versão do feedback, sem correções automáticas em cascata. Os
custos pertencem à etapa 3 e os eventos `human_revision.*` identificam a intervenção.
A comparação anterior, commits e feedback ficam preservados. Não há aceite automático.

Pare os previews antes da execução: os gates E2E precisam das mesmas portas dos
emuladores. Se interromper, repita `revise` com o formulário intacto: ele valida o
parcial e reutiliza julgamentos concluídos, sem repetir a implementação iniciada.
Uma revisão incompleta bloqueia `accept`; uma concluída exige teste humano antes
de `yarn harness accept statistics B`. `resume` não aplica o feedback humano.
O começo do formulário traz os comandos de preparação; as respostas ficam no meio e os comandos para continuar, incluindo a configuração do orçamento, ficam no final.

Quando uma revisão humana reprova em gates, o harness interrompe antes de chamar
julgadores. Alterações intencionais de assertions podem ser aprovadas pelo operador
com `yarn harness approve-tests <taskId> <A|B> <revisão Git completa>`, após examinar
o diff. A aprovação é vinculada ao baseline e aos hashes exatos dos testes,
sem liberar remoção de arquivos ou skip/todo/only. A retomada com `revise` revalida
os gates reprovados, preserva a implementação e faz julgamentos incrementais do
candidato revisado, mantendo os pareceres do candidato inalterado.

Se o julgador concluiu mas sua resposta falhou na leitura do JSON, execute
`yarn harness revise statistics B --recover-only`. Esse modo não chama modelos nem
faz reservas. Respostas brutas são salvas antes de interpretar e respostas antigas
podem ser recuperadas dos artefatos de chamadas concluídas, apenas se o pedido,
modelo e ator forem idênticos. A correção local permite somente o caso conhecido
de fechamento ausente do último candidato antes de preference; não inventa campos
ou achados. O original e os hashes da reparação ficam preservados. Outros erros
continuam bloqueados sem refazer automaticamente uma chamada paga.

## Concluir dashboard após o aceite de statistics

Statistics foi integrado em de3ea4b832218270a83d1f8460e54901103c6829. O plano de
dashboard aproveita essa mesma base de B nos dois candidatos, implementa apenas as
lacunas e preserva o motor e os textos simples aprovados pelo humano. A escolha do
operador continua A/B com Qwen e GLM, julgados por Gemini e DeepSeek.

Encerre os previews antes dos gates e execute:

```bash
nvm use
yarn harness validate
yarn harness run dashboard --check
```

A prévia não chama modelos, instala dependências ou cria candidatos. Com os limites
atuais, uma primeira rodada reserva US$ 4,70. Em 25/11, Tiago autorizou teto total de US$ 23, já configurado. Com US$ 15,65
em reservas pendentes, há US$ 7,35 disponíveis; a primeira rodada planeja US$ 4,70,
deixando US$ 2,65 de margem. Uma correção com mais dois julgamentos pode reservar
outros US$ 1,35. Não há garantia de aprovação ou conclusão; reservas não são
cobrança conciliada. Nenhuma chamada paga foi iniciada nessa preparação.

Após autorizar e configurar orçamento suficiente:

```bash
yarn harness run dashboard
```

Se interromper, use `yarn harness resume dashboard`. O preflight de rodada completa
bloqueia tarefas novas antes da implementação quando falta saldo; retomadas
continuam aproveitando parciais e evidências sem exigir toda a reserva inicial.

Ao terminar, use `yarn harness preview dashboard` e
`yarn harness demo-seed --all-local-users` em outro terminal após os tutoriais.
Nessa tarefa, A é a porta 3124 e B é 3123; ambos têm a integração de insights herdada
da base aprovada. Não use o diagnóstico de statistics (3125) para avaliar dashboard.
Responda `avaliacao-dashboard.md` e aceite o candidato escolhido com
`yarn harness accept dashboard A` ou `yarn harness accept dashboard B`.
Depois dos dois aceites, o produto ainda exige o fechamento de evidências, custos,
problemas e retrospectiva; a factory e sua comparação externa continuam pendentes.

## Retomada de dashboard após erro 402 — 26/11

O teto da chave do provedor é independente do teto da etapa. O worker agora limita
saída a 8192 tokens por requisição e desativa retentativas automáticas do SDK.
Falhas de crédito/autenticação não iniciam recuperação de resposta paga ou nova
correção; o parcial é preservado. Todos os candidatos reprovados impedem julgamento.

O teste de B foi recuperado manualmente e está na revisão `a8aec107b47c1d8d5c8984c26bd6d6b67265c2cc`.
Leia `revisao-testes-dashboard-B.md`; após aprovação explícita do ajuste de testes:

```bash
yarn harness approve-tests dashboard B a8aec107b47c1d8d5c8984c26bd6d6b67265c2cc
yarn harness resume dashboard --gates-only
```

`--gates-only` não chama modelos, não corrige nem julga; apenas revalida e salva os
candidatos existentes. O saldo atual é US$ 0,20 sob o teto US$ 23. A execução paga
normal não está autorizada a ultrapassar esse teto após liberar a chave no provedor.

## Julgamentos sem exploração repetitiva — 26/11

Após Gemini gastar US$ 0,4105 estimados em 42 ferramentas sem parecer, julgadores
Pi agora recebem um pacote de evidências sem ferramentas: arquivos lidos da revisão
Git, dependências relevantes, diff, critérios e resultados dos gates. O pacote de
B tem 24 arquivos e 253230 caracteres de fontes; não depende da árvore de trabalho
mutável. Pacotes excessivos bloqueiam antes de qualquer inferência, sem truncamento
silencioso. Ausência de evidência deve virar achado; não implica aprovação.

Chamadas auxiliares não podem consumir o saldo necessário aos julgamentos
obrigatórios seguintes. Reflexões indisponíveis por margem insuficiente ficam
registradas como tal. Não há novo orçamento: teto US$ 24, reservas US$ 23,20,
disponível US$ 0,80. Duas chamadas primárias de julgador exigem US$ 0,80.

```bash
yarn harness resume dashboard --check
yarn harness resume dashboard
```

Não use revise e não refaça implementações. B permanece com gates aprovados; A
permanece inelegível. O novo protocolo de evidências é salvo em reviews e a política
de ferramentas consta nos eventos worker.provider_policy de cada chamada futura.

## Retomada após length e fechamento de E2E — 26/11

Gemini deixou reprovação completa por ausência de E2E e cortou apenas a justificativa.
Esse trecho foi recuperado localmente como rejeição, sem inventar aprovação.
O problema real de cobertura foi tratado com intervenção manual em B: revisão
`8ad2ab057774d9dfeaf9c34850e96f6332c14f54`, 234 testes unitários, 36 E2Es e os cinco gates verdes.
Autoria e patch estão em evaluations/3-insights/manual-interventions.json.

Julgadores agora usam raciocínio low, JSON conciso, ferramentas desativadas,
compaction desativada e término após um único turno. As configurações são isoladas
em memória. O teto de saída continua 8192 por requisição. Raciocínio e resposta
compartilham esse orçamento conforme a documentação do provedor:
https://openrouter.ai/docs/guides/best-practices/reasoning-tokens

O saldo US$ 0,40 é dividido em reservas de US$ 0,20 para cada julgamento pendente,
abaixo do máximo da rota. A política registra a alocação e protege os julgamentos
contra gastos auxiliares. Teto da etapa US$ 24 preservado. Pode conferir localmente:

```bash
yarn harness resume dashboard --check
```

Para iniciar os novos julgamentos, pelo operador:

```bash
yarn harness resume dashboard
```

Não rode revise nem approve-tests novamente. O novo E2E foi acrescentado sem alterar
asserções protegidas. A permanece reprovado, B pronto para os dois novos julgamentos.
Nenhum julgamento do código anterior é reutilizado como aprovação da nova revisão.


### Atualização de 26/11 — DeepSeek sem resposta após `length`

O parecer Gemini do dashboard B foi aprovado e permanece salvo. DeepSeek retornou
texto vazio após 8192 tokens de saída (US$ 0,02154465 estimados). Não há parecer
para recuperar. O raciocínio agora é desligado somente nos modelos cujo catálogo
permite isso: DeepSeek usa `off`/`none`, Gemini mantém `low`. Interceptação local do
pedido do SDK confirmou ambos sem HTTP. 81 testes e checks locais aprovados.

Tiago autorizou o teto total de **US$ 24,20**, já configurado. Reservas anteriores
preservadas, com US$ 0,20 adicionais disponíveis para o DeepSeek. Não houve
conciliação baseada em estimativas nem nova chamada paga neste ajuste.

Pode retomar pelo terminal, reutilizando o Gemini aprovado:

```bash
nvm use
yarn harness resume dashboard
```

Não executar `revise` nem `accept` nesta situação. A etapa ainda depende do segundo
parecer e do aceite humano.


### Ajustar o orçamento pelo terminal

Valores em dólares, com ponto ou vírgula decimal:

```bash
# Somar US$ 1 ao teto atual
yarn harness budget add 1
# Definir o teto total em US$ 25,20
yarn harness budget set 25.20
```

Os valores acima são exemplos; não foram aplicados. O comando mostra teto anterior,
novo teto, cobranças conciliadas, reservas pendentes e saldo disponível. Registra a
alteração no histórico, preserva reservas e não inicia modelos. Encerre a execução
produtiva antes de alterar o teto. Não é permitido definir teto abaixo da exposição
já registrada. Não adiciona créditos ao OpenRouter.


## Próxima etapa: modelos e hipóteses

Veja [experimentos e decisões](docs/experimentos-proxima-etapa.md): GLM versus Terra e Gemini, famílias dos julgadores, tempo extensível, telemetria e decomposição antes do run. Execute `yarn harness plan-check` para a checagem local de tamanho. O plano atual contém a etapa 3 encerrada; não foi substituído.
