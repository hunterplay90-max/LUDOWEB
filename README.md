# Ludo Arena

Jogo de Ludo web para um humano contra 1 a 3 bots, com habilidades especiais,
tabuleiro isométrico 2.5D, HUD flutuante, zoom, música retro 24-bit e
animações de peças com pulinhos e confetti nas casas estrela.

## Como correr

O jogo inteiro está num único ficheiro: `index.html` (HTML + CSS + JavaScript,
sem build nem dependências, exceto as fontes Cinzel/Nunito do Google Fonts).

- Abre `index.html` diretamente no navegador, ou
- serve a pasta com qualquer servidor estático, por exemplo:
  `python3 -m http.server 8000` e abre `http://localhost:8000`.

## Como continuar no Antigravity

1. Descompacta o ZIP e abre a pasta `ludo-arena-projeto` no Antigravity.
2. Pede ao agente para ler `README.md` e `docs/HISTORICO-E-DECISOES.md`
   antes de mexer no código — lá está o que já foi feito e porquê.
3. Todo o código está em `index.html`. Se preferires, pede ao agente para o
   dividir em `css/` e `js/` mantendo o comportamento.
4. As imagens em `assets/` são referências visuais (peões, dado e tabuleiro)
   que guiaram a estética atual; o jogo em si desenha tudo com CSS/DOM.

## O que o jogo tem hoje

- Partida: escolha de cor (Vermelho/Verde/Azul/Amarelo), 1–3 bots, temas
  Arena Real / Neon Arcade / Taverna.
- Regras de Ludo completas: sair da base com 6, jogada extra, capturas,
  casas seguras, chegada ao centro.
- Roleta de Habilidades nas casas ★, com inventário de 3 espaços (teclas 1–3).
- Vista isométrica 2.5D e vista clássica, com transição suave.
- Zoom do tabuleiro 100%–300%: pinça, roda do rato, duplo clique,
  botões −/%/+, teclas +/−/0, arrasto quando ampliado.
- HUD flutuante sobre a arena, sem janelas: orbes de jogador, orbes de
  habilidade, dado 3D em pedestal luminoso, ticker de histórico expansível.
- Estética marinho escuro + dourado metálico, peões glossy, casas em marfim.
- Música retro 24-bit (chiptune WebAudio, loop Am–F–C–G a 132 BPM) com
  botão próprio, independente dos efeitos sonoros.
- Peças avançam casa a casa em pequenos pulinhos; ao parar numa casa
  estrela há explosão de confetti e a roleta só aparece 2 segundos depois.
- Layout móvel reajustado sem sobreposições; dado ao alcance do polegar.
- Botão de Regras e guia rápido dentro do jogo.

## Origem

Recriado a partir de https://hunterplay90-max.github.io/LUDOWEB/ (análise
feita em 2026-12-17) e melhorado iterativamente. Ver
`docs/HISTORICO-E-DECISOES.md` para o detalhe de cada versão e para ideias
de melhoria ainda por fazer.
