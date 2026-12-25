# SPEC — velocimetro

Velocímetro digital pelo GPS do iPhone, com modo de projeção no para-brisa (HUD).
Nome curto na tela de início: **Velocímetro**.

## Objetivo
1. Mostrar a velocidade atual em números enormes, legíveis de relance.
2. Modo **HUD**: com o iPhone deitado no painel, a tela é espelhada para que o
   reflexo no para-brisa fique de leitura certa.
3. Avisar quando passar de um limite de velocidade definido pelo usuário.
4. Mostrar dados da viagem atual: velocidade máxima, média, distância e tempo.

## Como funciona (limites técnicos)
- A velocidade vem do GPS (`navigator.geolocation.watchPosition` com alta precisão).
  Usa `coords.speed` quando o iPhone informa; senão calcula pela distância entre
  duas posições. Atualiza cerca de 1 vez por segundo.
- Precisa da permissão de localização e só funciona com o app aberto e a tela ligada
  (o iOS não deixa web app rodar em segundo plano).
- Tela sempre ligada com a Wake Lock API enquanto o velocímetro estiver ativo
  (iOS 16.4+; em versões que não suportam, aparece um aviso para ajustar o
  bloqueio automático).
- O app não controla o brilho: para o HUD, o usuário põe o brilho no máximo.
- O reflexo funciona bem à noite e fica fraco de dia (limite físico).
- O iOS não permite travar a orientação de web app: por isso existe a opção de
  girar o conteúdo manualmente (0°, 90°, 180°, 270°).
- Sem sinal de GPS (túnel, garagem) a tela mostra "--" e um ícone de GPS fraco.

## Telas

### 1. Velocímetro (tela principal, tela cheia, sem abas)
- Número da velocidade ocupando a maior parte da tela, unidade embaixo (km/h ou mph).
- Linha inferior pequena: máxima · média · distância · tempo da viagem.
- Indicador de GPS: verde (precisão ≤ 15 m), amarelo (≤ 50 m), vermelho (pior ou sem sinal).
- Acima do limite: número fica vermelho e (opcional) toca um bipe curto, repetido
  no máximo a cada 10 s enquanto continuar acima.
- Botões discretos nos cantos (alvos ≥ 44px): **HUD**, **Zerar viagem**, **Ajustes**.
- Tocar duas vezes na tela alterna o modo HUD (atalho).

### 2. Modo HUD
- Fundo preto puro, só o número e a unidade (sem barra de viagem, sem botões
  visíveis), espelhado horizontalmente.
- Cor configurável: verde, branco, ciano ou âmbar (padrão: verde).
- Tocar uma vez mostra os botões por 3 s (para sair do HUD); tocar duas vezes sai.

### 3. Ajustes (painel/diálogo sobre o velocímetro)
| Ajuste | Opções | Padrão |
|---|---|---|
| Unidade | km/h, mph | km/h |
| Limite de alerta | número (0 = desligado) | 0 |
| Bipe no alerta | sim/não | sim |
| Cor do HUD | verde, branco, ciano, âmbar | verde |
| Espelhar no HUD | sim/não (para usar sem reflexo) | sim |
| Rotação do conteúdo | 0°, 90°, 180°, 270° | 0° |
| Suavização | nenhuma, leve, forte (média das últimas leituras) | leve |
| Velocidade mínima | abaixo de 3 km/h mostra 0 (evita "andar" parado) | fixo |
- Exportar backup (JSON) e Importar backup.
- Aviso de segurança: "Não mexa no celular dirigindo. Configure antes de sair."

## Dados (IndexedDB `velocimetro`)
- `ajustes`: um registro com os valores acima.
- `viagem`: viagem atual (início, distância em metros, máxima, tempo em
  movimento), salva a cada 10 s para não perder se o app fechar. "Zerar viagem"
  pede confirmação.
- Média = distância / tempo em movimento (só conta quando acima de 3 km/h).
- Distância só soma trechos com boa precisão (≤ 30 m) para não inflar com
  saltos do GPS.

## Decisões de implementação
- Tela inicial com botão **Iniciar**: o iOS só libera tela ligada e som depois de
  um toque, e é nesse momento que o app pede a localização.
- Ajustes valem na hora (sem botão Salvar) e ficam guardados.
- Leituras do GPS com menos de 0,8 s entre si são ignoradas no cálculo por
  distância, para não gerar picos falsos.
- A velocidade máxima usa a mediana das últimas 3 leituras: um salto isolado do
  GPS não vira a máxima.
- Ao voltar para o app depois de fechado, o trecho percorrido nesse meio tempo
  não entra na distância.
- No alerta, número e unidade ficam vermelhos (também no HUD).
- A lógica de GPS fica em `gps.js`, testada por `teste.mjs`
  (`node apps/velocimetro/teste.mjs`).

## Fora do escopo (por enquanto)
- Histórico de viagens, mapa, radares, limites de velocidade automáticos da via.
- Funcionar em segundo plano ou com a tela bloqueada.
- Controle de brilho.
