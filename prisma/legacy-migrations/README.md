# Migrations anteriores

Estas duas migrations foram publicadas antes da inspeção do Supabase e representam a estrutura antiga do repositório. Seus arquivos SQL foram preservados sem alterações, mas retirados da cadeia ativa porque usam tipos e relações diferentes dos encontrados no banco compartilhado.

A cadeia atual usa `0_supabase_existing` como referência da estrutura inspecionada em 05/11/2026 e, depois, `20261105000100_machine_fields_and_status` para os acréscimos do módulo de máquinas.

Se algum ambiente já tiver aplicado estas migrations antigas, seu histórico e sua estrutura precisam ser reconciliados separadamente. Não execute reset, não marque a nova baseline como aplicada e não execute as migrations arquivadas sem essa análise.
