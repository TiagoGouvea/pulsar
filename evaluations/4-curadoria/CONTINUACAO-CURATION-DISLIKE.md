# Continuação autorizada — dispensar uma versão de insight

Em 29/11/2026, o operador adicionou US$ 2,00 e confirmou “adicionei, pode liberar.” A configuração permite somente curation-storage, curation-like e curation-dislike. As duas primeiras já estão aceitas; as outras cinco tarefas da etapa continuam sem liberação.

## Escopo e modelos

Implementar dispensar a versão exibida de um insight, confirmar persistência antes de ocultar, restaurar supressão após recarga e tratar repetição/falha/sessão. Não criar snapshot pelo dislike nem apagar conclusões já salvas. O plano e suas fontes fixadas foram preservados.

Mantidos A = GLM 5.3 e B = Terra/codex-mid, dois julgadores DeepSeek/Haiku, até duas correções por candidato e os limites atuais. Nenhum modelo foi executado pelo agente durante a liberação.

## Orçamento

- Teto total vigente: US$ 12,6205, já atualizado pelo operador; o agente não elevou o teto.
- Saldo disponível para novas reservas: US$ 4,00.
- Bloco essencial máximo: US$ 3,90; margem auxiliar opcional: US$ 0,10.
- Adicional necessário neste momento: US$ 0,00.
- Inclui implementações A/B, dois julgadores e julgamentos após as correções possíveis. Não é previsão de gasto real nem garantia de aprovação.

[Auditoria da liberação](autorizacao-curation-dislike.json). 31 chamadas e 51 reservas anteriores preservadas; esta liberação não inicia inferência nem cria reserva financeira. Plano, guia fixado e manifestos das duas tarefas anteriores mantêm seus hashes.

## Comandos

Encerre o preview com Ctrl+C no terminal em que ele estiver rodando, para liberar os emuladores.

Para iniciar esta entrega pela primeira vez:

```bash
cd /Users/tiagogouvea/www/treinamento/Pulsar/harness-unified
nvm use
yarn harness run curation-dislike
```

Consulta opcional do bloco, sem modelos ou novas reservas:

```bash
yarn harness run curation-dislike --check
```

Somente depois de a tarefa ter sido iniciada, caso pare:

```bash
yarn harness resume curation-dislike
```

Não executar novamente as tarefas já aceitas. Após esta entrega, a execução continua bloqueada para as outras cinco até nova decisão do operador.
