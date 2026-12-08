(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LudoSkills = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MAX_SKILLS_PER_PLAYER = 3;

  const SKILLS = [
    {
      id: 'loaded_dice',
      name: 'Dado Viciado',
      icon: '🎯',
      description: 'Escolha o valor exato do dado (1 a 6) para sua próxima rolagem.',
      category: 'dice',
      targetType: 'dice_value',
      phase: 'before_roll'
    },
    {
      id: 'instant_exit',
      name: 'Saída Imediata',
      icon: '🚀',
      description: 'Libere uma peça da base diretamente para a casa inicial sem precisar tirar 6.',
      category: 'movement',
      targetType: 'own_piece',
      phase: 'anytime_turn'
    },
    {
      id: 'shield',
      name: 'Escudo Protetor',
      icon: '🛡️',
      description: 'Protege uma peça sua na trilha principal contra capturas e ataques por 2 rodadas.',
      category: 'defense',
      targetType: 'own_piece',
      phase: 'anytime_turn'
    },
    {
      id: 'push_back',
      name: 'Ventania',
      icon: '💨',
      description: 'Empurra uma peça inimiga na trilha principal 4 casas para trás.',
      category: 'tactical',
      targetType: 'enemy_piece',
      phase: 'anytime_turn'
    },
    {
      id: 'teleport',
      name: 'Salto Quântico',
      icon: '⚡',
      description: 'Avança uma de suas peças em 4 casas imediatamente.',
      category: 'movement',
      targetType: 'own_piece',
      phase: 'anytime_turn'
    },
    {
      id: 'swap',
      name: 'Troca de Lugar',
      icon: '🔄',
      description: 'Troca a posição de uma peça sua na trilha principal com uma peça inimiga.',
      category: 'tactical',
      targetType: 'swap_pieces',
      phase: 'anytime_turn'
    },
    {
      id: 'freeze',
      name: 'Congelar',
      icon: '❄️',
      description: 'Congela um adversário, fazendo-o perder a próxima vez.',
      category: 'control',
      targetType: 'enemy_player',
      phase: 'anytime_turn'
    },
    {
      id: 'double_dice',
      name: 'Dado Duplo',
      icon: '🎲',
      description: 'Concede uma jogada extra garantida neste turno.',
      category: 'dice',
      targetType: 'none',
      phase: 'anytime_turn'
    },
    {
      id: 'capture_magnet',
      name: 'Imã de Captura',
      icon: '🧲',
      description: 'Na sua próxima movimentação, captura inimigos pelo caminho além do destino.',
      category: 'tactical',
      targetType: 'none',
      phase: 'before_roll'
    },
    {
      id: 'ghost_step',
      name: 'Passo Fantasma',
      icon: '👻',
      description: 'Na próxima movimentação, entra no centro sem número exato e fica imune até o próximo turno.',
      category: 'movement',
      targetType: 'none',
      phase: 'before_roll'
    }
  ];

  const SKILLS_BY_ID = Object.create(null);
  const SKILL_IDS = [];
  for (const skill of SKILLS) {
    SKILLS_BY_ID[skill.id] = skill;
    SKILL_IDS.push(skill.id);
  }

  /**
   * Returns a skill definition by its ID, or null if not found.
   */
  function getSkill(id) {
    return SKILLS_BY_ID[id] || null;
  }

  /**
   * Returns a shallow copy of all 10 skill definitions.
   */
  function getAllSkills() {
    return SKILLS.slice();
  }

  /**
   * Picks 1 random skill from the catalog for the star-square roulette.
   */
  function rollSkillRoulette(rng = Math.random) {
    const idx = Math.min(SKILLS.length - 1, Math.max(0, Math.floor(rng() * SKILLS.length)));
    return {
      awarded: SKILLS[idx],
      options: SKILLS.slice()
    };
  }

  return {
    MAX_SKILLS_PER_PLAYER,
    SKILLS,
    SKILLS_BY_ID,
    SKILL_IDS,
    getSkill,
    getAllSkills,
    rollSkillRoulette
  };
}));
