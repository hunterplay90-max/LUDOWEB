# Ludo Arena — histórico, decisões e próximos passos

Documento para quem continuar o projeto (humano ou agente, ex. Antigravity).
Data: 2026-12-17. Dono do projeto: Philippe. Idioma da interface: português.

## Origem

- Site original analisado: https://hunterplay90-max.github.io/LUDOWEB/
  ("Ludo Arena — Habilidades & Temas", humano contra 1–3 bots, temas
  Clássico/Neon/Madeira, roleta de habilidades nas casas estrela).
- A cópia foi recriada de raiz com código próprio, para poder melhorar sem
  mexer no original.

## Problemas do original já corrigidos na cópia

- Modal "Nova Partida" sem fechar/cancelar e Escape ineficaz → fecha com
  ✕/Escape e os bots param enquanto está aberto.
- Sem regras/ajuda → botão de Regras e guia rápido.
- (Por confirmar/melhorar: persistência da partida e da preferência de som,
  mensagens explícitas de "sem movimentos", acessibilidade de estados
  selecionados, dificuldade dos bots, nomes personalizados, multijogador
  local, estatísticas.)

## Evolução por versões

1. **Cópia jogável** — modal, cores, bots, temas, capturas, casas seguras,
   Roleta de Habilidades, placar, registo, som.
2. **Isométrico 2.5D** — tabuleiro em placa/losango com espessura e sombra,
   peões 3D que saltam, dado em cubo 3D que tomba, alternância
   isométrica/clássica com transição suave.
3. **HUD imersiva de arena** — holofote, anel luminoso, pods de jogador,
   dock do dado, arsenal de habilidades em cartas, temas como ambientes
   (Arena Real / Neon Arcade / Taverna), ecrã "Entrar na Arena".
4. **Zoom + música retro** — zoom 100%–300% (pinça, roda, duplo clique,
   botões, teclas, arrasto); tema chiptune 24-bit original em WebAudio
   (melodia square com eco, arpejos, baixo, bateria de ruído, Am–F–C–G,
   132 BPM), botão Música independente do Som; efeitos em blips retro.
5. **Estética dos assets** — a seguir as imagens de referência em
   `assets/`: peões glossy com gola/anéis dourados, tabuleiro em placa
   marinho com filetes dourados e casas em marfim, dado branco glossy com
   trim dourado em pedestal luminoso, HUD marinho/dourado, fonte Cinzel.
6. **HUD flutuante** — fim das janelas/cartões: tabuleiro em ecrã inteiro,
   tudo flutua sobre a arena (orbes de jogador e de habilidade, botões
   circulares, pílulas de vista/zoom, ticker de histórico expansível).
7. **Reajuste móvel** — correção de sobreposições vistas em captura real:
   faixas próprias para jogadores/vista/zoom/tabuleiro/histórico/dado,
   selo "ÚLTIMO" fora do dado, tabuleiro maior.
8. **Animações** — peças casa a casa em pequenos pulinhos (salto maior ao
   sair da base, voo de regresso na captura, Impulso +3 aos pulinhos, tick
   por casa); explosão de confetti ao parar na casa estrela e delay de
   2 segundos até aparecer a roleta; dado bloqueado durante movimento/festa;
   `prefers-reduced-motion` respeitado.

## Decisões de design a manter

- Menos janelas, mais botões flutuantes misturados com o jogo.
- Estética premium marinho escuro + dourado, glossy, holofote de arena.
- Mobile primeiro no uso real: nada sobreposto, controlos ao alcance do
  polegar, tabuleiro a aproveitar o ecrã.
- Música e efeitos com interruptores separados.

## Ideias para continuar

- Guardar/retomar partida e preferências (som/música/tema) em localStorage.
- Dificuldade dos bots, velocidade das animações, nomes personalizados.
- Multijogador local (2+ humanos no mesmo aparelho) e, mais tarde, online.
- Estatísticas e histórico de partidas.
- Acessibilidade: estados selecionados programáticos, foco preso nos
  modais, contraste, alternativas não cromáticas às cores.
- Dividir `index.html` em módulos (css/js) se o projeto crescer.
