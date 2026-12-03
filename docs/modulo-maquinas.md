# Módulo de máquinas

Implementação dos requisitos de `Modulo_Maquinas.xlsx`, com NestJS, Prisma e PostgreSQL.

## Rotas

Todas as rotas de máquinas exigem `Authorization: Bearer <accessToken>`.

| Método | Rota                   | Permissão                 | Resultado                                                 |
| ------ | ---------------------- | ------------------------- | --------------------------------------------------------- |
| GET    | `/api/v1/machines`     | Usuário ativo autenticado | Lista ordenada pelo código, com status e dados cadastrais |
| GET    | `/api/v1/machines/:id` | Usuário ativo autenticado | Consulta por UUID                                         |
| POST   | `/api/v1/machines`     | `ADMIN`, `MANAGER` ou `machines:create` | Cadastro (201) |
| PATCH  | `/api/v1/machines/:id` | `ADMIN`, `MANAGER`, `SUPERVISOR` ou `machines:update` | Edição parcial dos campos e do status |
| PATCH | `/api/v1/machines/:id/status` | `ADMIN`, `MANAGER`, `SUPERVISOR`, `OPERATOR` ou `machines:update` | Alteração operacional de status e turno |
| DELETE | `/api/v1/machines/:id` | `ADMIN` | Exclusão de máquina sem registros vinculados (204) |

O prefixo único do módulo é `/api/v1/machines`. O alias `/api/machines` foi removido para evitar duplicação de operações no Swagger; chamadas ao prefixo antigo retornam 404 e devem usar o prefixo versionado. Os perfis e permissões da tabela são alternativas (OR), conforme a main atual. A listagem inclui o turno atual; a consulta por ID também inclui os dez registros mais recentes de status.

A rota específica de status aceita `status` obrigatório e `shiftId` opcional em formato UUID, mantendo a alteração e o histórico na mesma transação. Um turno inexistente retorna 409 sem alterar a máquina. A exclusão retorna 409 quando há histórico, produção, paradas ou ocorrências vinculadas; os registros operacionais são preservados.

## Campos e decisões de implementação

| Campo JSON     | Significado    | Validação                                                                        |
| -------------- | -------------- | -------------------------------------------------------------------------------- |
| `code`         | Código         | Obrigatório, único, até 100 caracteres, sem espaços nas extremidades e não vazio |
| `name`         | Nome           | Obrigatório, até 255 caracteres, sem espaços nas extremidades e não vazio        |
| `description`  | Descrição      | Texto opcional                                                                   |
| `sector`       | Setor          | Texto opcional                                                                   |
| `model`        | Modelo         | Texto opcional                                                                   |
| `manufacturer` | Fabricante     | Texto opcional                                                                   |
| `capacity`     | Capacidade     | Inteiro opcional entre 0 e 2147483647, conforme o tipo PostgreSQL INTEGER        |
| `status`       | Situação atual | Opcional no cadastro, padrão `STOPPED`                                           |
| `notes`        | Observações    | Texto opcional                                                                   |

No PATCH, campos omitidos são preservados. Campos opcionais podem ser limpos com `null`, exceto `status`. `code`, `name` e `status` rejeitam `null`. Campos desconhecidos são rejeitados pela validação global.

Os tipos do JSON são validados sem conversão automática. Por exemplo, `code: 123`, `name: true` e `capacity: "100"` são rejeitados com 400, em vez de serem convertidos para outro tipo.

| Status da API | Significado   |
| ------------- | ------------- |
| `RUNNING`     | Operando      |
| `STOPPED`     | Parada        |
| `MAINTENANCE` | Em manutenção |
| `OFFLINE`     | Inativa       |

O enum `IDLE` foi preservado no banco para compatibilidade com dados e históricos antigos. Não é aceito para novos cadastros ou edições pela API; registros legados ainda podem retorná-lo. Não houve conversão automática desses dados.

A planilha não determina uma unidade de capacidade nem uma matriz de transições. A implementação usa capacidade inteira e permite mudanças entre os quatro status mediante a permissão de edição. Toda mudança de status feita pelo PATCH grava origem, destino, usuário e data em `MachineStatusHistory`, na mesma transação da alteração. Edições concorrentes da mesma máquina são serializadas com bloqueio de linha. O parâmetro da consulta recebe conversão explícita para UUID, compatível com a coluna nativa do Supabase.

O módulo de ocorrências da equipe usa a máquina cadastrada em `POST /api/occurrences`. As relações com produção e paradas permanecem no banco.

## Compatibilização com a equipe e com o Supabase

A branch incorpora a reorganização da `main` até o commit `9662f8e`. Os serviços, guards e decorators compartilhados ficam diretamente em `src/common`, e os DTOs de máquinas ficam em `src/modules/machines/machines.dto.ts`. Foram mantidas as proteções de autenticação, a validação sem conversão implícita, o cadastro restrito de usuários e o histórico transacional.

O schema Prisma foi alinhado aos metadados das 12 tabelas públicas inspecionadas no projeto SSA Distribuidora em 05/11/2026. Isso inclui UUID nativo, datas com fuso horário, nulabilidade, tamanhos de texto e ações das chaves estrangeiras. A tabela `audit_logs` e os enums já existentes também são representados para evitar remoções indevidas em futuras comparações.

O perfil `ADMIN` possui as permissões `machines:create` e `machines:update` no SSA Distribuidora. Cada permissão fica vinculada diretamente ao perfil por `permissions.role_id`.

Foram preparados estes arquivos:

| Arquivo                                                                    | Finalidade                                                                                                             |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `prisma/baseline.prisma`                                                   | Referência da estrutura observada antes dos acréscimos de máquinas                                                     |
| `prisma/migrations/0_supabase_existing/migration.sql`                      | Criação dessa estrutura em banco vazio; em banco correspondente já existente, deve ser apenas registrada como aplicada |
| `prisma/migrations/20261105000100_machine_fields_and_status/migration.sql` | Acrescenta os cinco campos e os dois status que faltam                                                                 |
| `prisma/schema.prisma`                                                     | Estrutura esperada depois da migration incremental                                                                     |
| `prisma/legacy-migrations/`                                                | Migrations antigas preservadas sem mudança de conteúdo e fora da cadeia ativa                                          |

A migration incremental adiciona `sector`, `model`, `manufacturer`, `capacity` e `notes` como campos opcionais. Acrescenta `MAINTENANCE` e `OFFLINE` ao enum e altera o padrão de novos registros para `STOPPED`. Não remove tabelas, colunas ou valores antigos, nem converte registros existentes em `IDLE`.

A baseline habilita RLS nas 12 tabelas quando cria um banco novo, reproduzindo a configuração observada. Não cria políticas, usuários, perfis nem permissões. Não representa os schemas internos gerenciados pelo Supabase. No banco compartilhado, a baseline não deve ser executada, pois essas tabelas já existem.

Em 12/11/2026, o banco compartilhado já tinha os quatro status da API. Foram acrescentados os cinco campos opcionais, definido o padrão `STOPPED` e verificadas as duas permissões do administrador. As alterações foram aplicadas diretamente, sem registrar a baseline como aplicada. Nesse banco, o backend fornece os UUIDs ao cadastrar máquinas e ocorrências, gravar o histórico e conceder permissões.

## Preparar e executar posteriormente

Use Node.js 24.15 ou superior compatível com as dependências do Nest CLI. Instale com `npm ci`. As versões de `@nestjs/config` e TypeScript foram ajustadas para atender às dependências do Nest 12 já utilizado pelo projeto.

Copie `.env.example` para `.env`, configure `DATABASE_URL` para o backend e `DIRECT_URL` para a conexão de sessão ou direta do PostgreSQL e defina `JWT_SECRET`.

`JWT_SECRET` é obrigatório: a aplicação não usa uma chave padrão quando a variável está ausente.

Para **banco novo e vazio**:

```bash
npx prisma migrate deploy
npm run prisma:generate
```

As migrations criam a baseline e aplicam os acréscimos de máquinas em seguida. Não é necessário executar `db push`.

Para **banco já existente sem histórico de migrations**, confirme primeiro que a estrutura corresponde a `prisma/baseline.prisma`. Com a conexão configurada, a comparação pode ser feita em PowerShell:

```powershell
npx prisma migrate diff --from-url "$env:DATABASE_URL" --to-schema-datamodel prisma/baseline.prisma --script
```

Somente depois de revisar essa comparação e confirmar a correspondência, registre a baseline como já aplicada e execute a alteração incremental:

```bash
npx prisma migrate resolve --applied 0_supabase_existing
npx prisma migrate deploy
npm run prisma:generate
```

Não marque a baseline como aplicada em um banco vazio. A comparação do Prisma não valida políticas RLS, grants e todos os objetos específicos do Supabase; esses aspectos exigem revisão separada. Bancos com estrutura diferente ou histórico das migrations arquivadas precisam de reconciliação antes desses comandos. Não use `migrate reset` no ambiente compartilhado.

Para provisionar o perfil administrativo já existente em outro ambiente, execute o comando abaixo.

```bash
npm run machines:permissions -- ADMIN
```

O comando assegura as duas permissões diretamente no perfil, em uma transação com bloqueio do perfil para evitar duplicação em execuções concorrentes. Não cria usuários nem concede acesso a outros perfis. Os usuários desse perfil precisam estar ativos. O banco precisa ter usuários e perfis provisionados previamente. O seed de desenvolvimento trazido pela main é separado desse provisionamento e não foi executado no Supabase.

`POST /api/auth/register` exige a permissão `users:create`, que deve ser associada no banco somente aos perfis responsáveis por cadastrar usuários. Essa permissão usa recurso `users` e ação `create` no mecanismo existente de permissões. O endpoint aceita apenas e-mail, senha e nome completo; o servidor atribui o perfil `OPERATOR` (ou o perfil legado `OPERADOR`). Enviar `roleId` é rejeitado com 400. Se nenhum dos dois perfis estiver configurado, retorna 503 sem criar o usuário. Atribuições de perfis privilegiados devem ser feitas pela administração do banco; não são permitidas por esse endpoint.

```bash
npm run build
npm start
```

A documentação interativa fica em `http://localhost:3000/api/docs`. Faça login em `POST /api/auth/login` usando um usuário existente e utilize o `accessToken`. O login foi liberado no guard global para aceitar credenciais sem exigir um token prévio; as rotas de máquinas continuam protegidas. A estratégia JWT agora mantém tanto `id` quanto `sub`, usados pelo histórico e pelos endpoints de autenticação.

## Exemplo de cadastro

```json
{
  "code": "MAQ-001",
  "name": "Prensa hidráulica",
  "description": "Prensa da linha principal",
  "sector": "Estamparia",
  "model": "PH-100",
  "manufacturer": "Fabricante exemplo",
  "capacity": 100,
  "status": "STOPPED",
  "notes": "Aguardando início do turno"
}
```

Para alterar o status, envie `{"status":"RUNNING"}` para `PATCH /api/v1/machines/<UUID>`.

Código duplicado retorna 409. Máquina inexistente retorna 404. Entrada inválida retorna 400. Token ausente, inválido ou usuário inativo retorna 401. Permissão insuficiente retorna 403.

## Verificação

```bash
npm test -- --runInBand
npm run build
npm run lint
```

Os 151 testes automatizados em 12 suítes passaram na integração de 19/11/2026. Eles cobrem HTTP com os guards e a estratégia JWT reais, validações, limites de texto, permissões, consulta, edição e histórico, além dos testes dos demais módulos. O Prisma é substituído por mocks nesses testes.

As migrations também foram executadas em um PostgreSQL 17.6 local e isolado, nos cenários de banco vazio e de banco existente com registro `IDLE`. Foram verificados: ausência de diferenças entre a estrutura resultante e o schema Prisma, preservação do registro antigo, padrão `STOPPED`, novos campos e status, relação de permissões, bloqueio de linha com UUID, conflito de código duplicado, rollback quando o histórico falha, encadeamento do histórico em alterações concorrentes e RLS nas 12 tabelas. Essa validação local não substitui a comparação com o Supabase imediatamente antes de uma aplicação futura.

O script de permissões também foi validado nesse banco local, com execuções repetidas e concorrentes sem duplicação das duas permissões esperadas.

A compilação passou. O lint terminou sem erros e aponta um aviso sobre o arquivo vazio `src/modules/shifts/index.ts`, trazido pela main.

## Integração com a main em 18/11/2026

O módulo de paradas está registrado em AppModule. As inserções de motivos, paradas e histórico fornecem UUIDs, conforme o banco compartilhado. Ocorrências incorporam as permissões, o fluxo sequencial de status, a validação de datas e o cliente auditado trazidos pela equipe.

O modelo AuditLog corresponde à tabela `AuditLog` já usada pela main e existente no Supabase. A representação anterior de `audit_logs` permanece como LegacyAuditLog. A migration `20261118000100_team_audit_log` prepara a tabela da equipe em bancos novos e habilita RLS. A validação no Supabase utilizou a tabela existente.

A compilação, o schema Prisma e as sete suítes passaram. O teste HTTP integrado passou em PostgreSQL novo e no Supabase, cobrindo as quatro rotas de máquinas, campos opcionais, quatro status, erros 400/401/403/404/409, histórico, rollback, edições concorrentes, autenticação, ocorrência auditada e início/fim de parada. Os registros temporários foram removidos. A auditoria geral de ações de máquinas permanece pendente no escopo combinado.

## Integração com a main em 19/11/2026

A main até `273c5de` foi integrada, incluindo os módulos de usuários, produção, indicadores e turnos. A autenticação mantém o segredo JWT obrigatório e incorpora a exigência de `type: access`, normalização de e-mail e consulta de perfil com permissões. Os testes foram compatibilizados com essas regras.

As rotas adicionais de máquinas da main usam as mesmas validações e transações do módulo. A exclusão adquire bloqueio de linha e verifica vínculos antes de remover uma máquina, evitando a exclusão em cascata do histórico. O status operacional permite os perfis da equipe e preserva o autor autenticado.

Passaram os 151 testes, compilação e validação Prisma. O fluxo HTTP foi repetido no Supabase e em PostgreSQL novo: cadastro, consulta, edição, status com turno, alias de rotas, exclusão 204/403/409, preservação do histórico, rollback, concorrência, ocorrências e paradas. Registros temporários removidos. A auditoria geral de máquinas permanece fora deste escopo.

## Correção das rotas duplicadas

Após a integração do PR #16, a main avançou até `36a4657`, incluindo permissões de SUPERVISOR e chamadas de auditoria adicionadas pela equipe. Esta correção preserva essas mudanças e remove somente o alias de máquinas. O histórico acima descreve as validações anteriores à remoção do alias.

O controller registra apenas `v1/machines`, sob o prefixo global `api`. Os testes HTTP de status e exclusão usam o caminho versionado. Um teste de regressão verifica o documento OpenAPI gerado pela aplicação e exige exatamente seis operações de máquinas, todas em `/api/v1/machines`. O caminho removido também é verificado com retorno 404.

Validação desta correção: 152 testes em 12 suítes aprovados, compilação concluída e lint sem avisos ou erros. Não houve alteração do schema nem migração de banco nesta correção.
