# Harness unified

## Executar a etapa 3

```sh
cd /Users/tiagogouvea/www/treinamento/Pulsar/harness-unified
nvm use
yarn harness validate
yarn harness run
```

O Tiago inicia a execução no terminal. O harness usa Node 24 ou superior. Para a aplicação, a preparação resolve a versão em `.nvmrc`, quando houver, ou `project.nodeVersion` (padrão 22) via nvm. Instalação, gates e o shell dos workers recebem esse Node automaticamente. O comando começa pelo motor estatístico e prepara duas implementações em worktrees destacadas. Cada implementador recebe os critérios detalhados e os documentos oficiais com hashes verificados. Após instalar dependências, o harness roda typecheck, lint, testes, build e E2E em emuladores, e solicita dois julgamentos independentes.

A configuração inicial usa Qwen Coder Next e GLM-5.3 para implementar e Gemini Flash e DeepSeek Flash para julgar. A configuração fica em `harness.config.json`. A existência dos modelos foi conferida no catálogo local Pi. As chamadas reais ainda precisam ser observadas durante o run do operador.

O teto autorizado é US$ 12. O harness reserva o valor configurado antes de cada chamada, acompanha o custo estimado do SDK e mantém reservas incertas até conciliação. A cobrança final depende do provedor. O consumo reportado e a exposição financeira ficam no histórico JSONL.

As credenciais são herdadas de `../harness-codex/.env` e sobrepõem variáveis homônimas do terminal. Para usar credenciais próprias, altere `environmentFile` e crie seu `.env` local.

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
