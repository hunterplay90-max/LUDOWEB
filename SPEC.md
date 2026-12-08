# Ludo Clássico Offline — Especificação

## Visão Geral
Jogo de tabuleiro Ludo clássico para navegador (100% offline, funciona abrindo `index.html` diretamente ou via servidor local), com 1 jogador humano contra 1, 2 ou 3 BOTs.

## Configuração Inicial
- Jogador escolhe sua cor: **Vermelho**, **Verde**, **Amarelo** ou **Azul**.
- Jogador escolhe quantos BOTs enfrentar: **1, 2 ou 3 BOTs** (com 1 BOT, os times ficam em cantos opostos do tabuleiro).

## Regras Clássicas
1. **Tabuleiro 15×15**: 52 casas na trilha principal + 5 casas na reta final de cada cor + triângulo central de chegada.
2. **Base (4 peças por time)**: Todas as peças começam na base (`relPos = -1`).
3. **Sair da base**: Só sai ao tirar **6** no dado, indo para a casa inicial da cor (`relPos = 0`).
4. **Dado 6 (bônus)**: Tirar **6** dá direito a jogar novamente. Três **6** seguidos passam a vez.
5. **Casas Seguras (★)**: As 4 casas iniciais e as 4 casas com estrela são seguras (ninguém pode ser capturado nelas).
6. **Captura**: Parar em uma casa não segura ocupada por peça(s) adversária(s) envia a(s) peça(s) adversária(s) de volta à base e concede uma jogada bônus.
7. **Chegada ao Centro**: É necessário tirar o número **exato** no dado para entrar no centro (`relPos = 56`).
8. **Vitória**: O primeiro time a levar as **4 peças** ao centro vence a partida.
