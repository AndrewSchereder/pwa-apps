# SPEC — calc-tempo

Calculadora de tempo (horas, minutos e segundos) com as quatro operações e um
contador de pessoas, em abas separadas.
Nome curto na tela de início: **Calc Tempo**.

## Objetivo
Somar, subtrair, multiplicar e dividir tempos, offline, com o mesmo jeito de usar
de uma calculadora comum.

Contar pessoas (ou qualquer coisa) de 1 em 1, com um botão grande.

## Abas
Barra inferior: **Calculadora** e **Contador**. O app reabre na última aba usada.

## Aba Calculadora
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
Ao tocar em uma operação, o número continua na linha grande; ele só é trocado
quando o primeiro dígito do próximo valor é digitado.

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

## Aba Contador
- Visual de contador manual: caixa de metal, rodinhas creme que giram, botão cromado.
- **+** redondo e grande: soma 1 no instante do toque. **−** pequeno ao lado: volta 1
  (não passa de zero). **Zerar** pequeno, vermelho, acima do −.
- Em Ajustes dá para escolher se o **+** fica à direita (padrão) ou à esquerda.
- Zerar não pede confirmação, mas mostra "Desfazer" por 5 segundos.
- Quatro rodinhas; ganha mais a partir de 10.000 (máximo 999.999).
- A contagem fica salva ao fechar o app.
- Sem vibração (o iOS não oferece isso oficialmente para web apps).

## Dados
- Banco IndexedDB `calc-tempo`: histórico, memória e contagem.
- Ajustes: exportar e importar backup (JSON), apagar histórico (com confirmação).

## Fora do escopo (por enquanto)
- Datas, fusos, cronômetro, milissegundos, sincronização entre aparelhos.
