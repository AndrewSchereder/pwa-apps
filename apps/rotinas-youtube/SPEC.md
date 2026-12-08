# SPEC — rotinas-youtube

App para manter consistência na produção de canais do YouTube e em rotinas
recorrentes. Nome curto na tela de início: **Rotinas**.

## Objetivo
1. Mostrar ao abrir **só o que precisa ser feito hoje**, com um toque para concluir.
2. Impedir o abandono precoce de um canal: mostrar o progresso até a meta de
   validação (padrão 12 vídeos publicados).
3. Acompanhar cada episódio da pesquisa aos Shorts.
4. Guardar o histórico de disciplina (cada rotina concluída).

## Entidades

### Projeto
| Campo | Tipo | Observação |
|---|---|---|
| id | texto | `PROJ-01`, `PROJ-02`… gerado automaticamente |
| nomeCanal | texto | obrigatório |
| nicho | texto | |
| dataInicio | data | padrão: hoje |
| metaValidacao | número | padrão 12 |
| status | lista | `Em Validação`, `Validado - Escalar`, `Pausado` |

Calculados: `videosPublicados` = episódios do projeto com status `Publicado`;
`progresso` = publicados / meta (0–100%).

### Rotina
| Campo | Tipo | Observação |
|---|---|---|
| id | texto | `ROT-01`… |
| projetoId | ref Projeto | |
| tarefa | texto | |
| etapa | lista | `Pesquisa & Fontes`, `Roteiro & TTS`, `Animacao Claude Code`, `Render & Shorts`, `Publicacao & SEO` |
| tipo | lista | `Diaria`, `Semanal`, `Mensal_Dia_Semana` |
| diaSemana | lista | `Todos`, `Segunda` … `Domingo` |
| ocorrenciaMes | lista | `Toda Semana`, `1a`…`4a Semana do Mes` |
| ultimoCheck | data | |

Regra **fazerHoje** (data local do aparelho):
- não foi concluída hoje (`ultimoCheck !== hoje`) **e**
- `Diaria` → sempre;
- `Semanal` → `diaSemana` é hoje ou `Todos`;
- `Mensal_Dia_Semana` → dia bate **e** (`Toda Semana` ou N = ceil(dia_do_mês / 7)).
  Ex.: "1a Semana do Mes" + Sexta = primeira sexta do mês.

### Episódio
| Campo | Tipo | Observação |
|---|---|---|
| id | texto | `EP-01`… |
| projetoId | ref Projeto | |
| tituloTema | texto | |
| fontesVerificadas | sim/não | |
| roteiroTtsOk | sim/não | |
| animacao16x9Ok | sim/não | |
| shortsGerados | número 0–3 | |
| status | lista | `Ideia`, `Em Producao`, `Pronto para Postar`, `Publicado` |
| dataPublicacao | data | preencher com hoje ao marcar `Publicado`, se vazia |

### Check (histórico)
| Campo | Tipo |
|---|---|
| id | uuid |
| dataHora | data e hora |
| rotinaId | ref Rotina |
| projetoId | ref Projeto |
| observacao | texto opcional |
| tarefa | texto (cópia do nome da rotina, para o histórico não perder o nome se a rotina for excluída) |

## Telas (abas inferiores)

1. **Hoje** (tela inicial) — cartões das rotinas com fazerHoje = verdadeiro,
   agrupados por projeto. Botão **Concluir** em cada cartão: grava `ultimoCheck = hoje`,
   cria um Check e o cartão some com animação. Botão "Desfazer" por 5 s.
   Estado vazio: "Tudo feito hoje ✅". No topo: sequência de dias seguidos com
   pelo menos uma rotina concluída.
2. **Produção** — lista de episódios filtrável por projeto e status. Cada episódio
   mostra as etapas como checkboxes tocáveis e o contador de Shorts (0–3).
   Botão "+" cria episódio.
3. **Projetos** — cartão por projeto com barra de progresso até a meta e status.
   Tocar abre edição e a lista de rotinas do projeto (criar, editar, excluir).
4. **Histórico** — checks em ordem decrescente, filtro por projeto, total por semana.
5. **Ajustes** — exportar/importar backup JSON, apagar tudo (com confirmação dupla).

## Dados de exemplo (só na primeira abertura, com banco vazio)
- Projeto `PROJ-01` "Historia Infografica (EN)", meta 12, Em Validação.
- Rotinas do PROJ-01: Segunda – pesquisa e roteiro; Quarta – gerar cenas no
  Claude Code; Sexta – renderizar 1 longo + 3 Shorts; 1ª Sexta do mês – revisar
  métricas e planejar pauta.
- Episódio `EP-01` "Mansa Musa - Economy Crash", Em Producao.

## Decisões de implementação
- Projetos com status `Pausado` não aparecem na tela Hoje.
- Sequência: se hoje ainda não há conclusão, conta a partir de ontem (só zera
  depois de um dia inteiro sem nenhuma rotina concluída).
- Hoje: cada grupo de projeto mostra `publicados/meta` e uma barra fina de progresso.
- Produção: filtro de status padrão é "Não publicados"; tocar no título abre a
  edição completa (inclui data de publicação e excluir). Ao marcar `Publicado`,
  aparece um aviso com o progresso até a meta.
- Histórico: tocar num registro permite escrever a observação ou excluir o
  registro; ao excluir a conclusão de hoje, a rotina volta para a tela Hoje.
- Excluir projeto apaga as rotinas e os episódios dele, mas mantém o histórico.
- Os dados de exemplo são criados uma única vez. Depois de "Apagar tudo" ou de
  importar um backup, não são recriados.
- As regras puras (fazerHoje, sequência, IDs) ficam em `regras.js`.

## Fora do escopo (por enquanto)
- Login, sincronização entre aparelhos, notificações push.
