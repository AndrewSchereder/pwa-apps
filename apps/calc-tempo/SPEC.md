# SPEC — calc-tempo

Calculadora de tempo (horas, minutos e segundos) com as quatro operações.
Nome curto na tela de início: **Calc Tempo**.

## Objetivo
Somar, subtrair, multiplicar e dividir tempos, offline, com o mesmo jeito de usar
de uma calculadora comum.

## Tela principal
Visor em cima e teclado de 4 colunas embaixo, ocupando a tela toda:

```
AC   ⌫   M   ÷
7    8   9   ×
4    5   6   −
1    2   3   +
0    :   ⟳   =
```

Tema escuro próprio (fundo quase preto, operações em âmbar), sem barra colorida no
topo. O app sempre abre em tempo; a conversão só acontece ao tocar em ⟳.

O visor mostra a conta em andamento (linha pequena) e o valor atual (linha grande).

## Digitação
- **Tempo:** os dígitos entram pela direita. `1 3 0` = `00:01:30`; `1 3 0 0 0` = `01:30:00`.
- A tecla `:` separa os campos: `1 : 5 : 0` = `01:05:00`.
- Minutos e segundos acima de 59 são aceitos e convertidos na conta (`90:00` = `01:30:00`).
- **Número:** depois de `×` ou `÷` a entrada passa a ser número comum, e a tecla
  `:` vira `,` (decimal).

## Regras de cálculo
| Conta | Resultado |
|---|---|
| tempo + tempo, tempo − tempo | tempo (pode ser negativo) |
| tempo × número, tempo ÷ número | tempo |
| tempo ÷ tempo | número (quantas vezes cabe) |
| divisão por zero | "Erro" |

- Contas em sequência são feitas na ordem digitada, da esquerda para a direita.
- Horas passam de 24 normalmente (`30:15:00`).

## Teclas especiais
- **⟳** durante a digitação após `×`/`÷`: alterna entre número e tempo.
  Sobre um tempo já calculado: alterna a exibição entre `HH:MM:SS`, horas decimais,
  minutos e segundos.
- **M:** abre a memória: guardar, somar, subtrair, usar e limpar.
- **⌫** apaga o último dígito. **AC** limpa a conta (não apaga memória nem histórico).

## Histórico
Botão no topo: últimas 100 contas. Tocar em uma traz o resultado de volta ao visor.

## Dados
- Banco IndexedDB `calc-tempo`: histórico e memória.
- Ajustes: exportar e importar backup (JSON), apagar histórico (com confirmação).

## Fora do escopo (por enquanto)
- Datas, fusos, cronômetro, milissegundos, sincronização entre aparelhos.
