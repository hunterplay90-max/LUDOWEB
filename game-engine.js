(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    const skillsCatalog = require('./skills-catalog.js');
    module.exports = factory(skillsCatalog);
  } else {
    root.LudoEngine = factory(root.LudoSkills);
  }
}(typeof self !== 'undefined' ? self : this, function (LudoSkills) {
  'use strict';

  const COLORS = ['red', 'green', 'yellow', 'blue'];

  const COLOR_LABELS = {
    red: 'Vermelho',
    green: 'Verde',
    yellow: 'Amarelo',
    blue: 'Azul'
  };

  // 52 clockwise main track coordinates [row, col] on a 15x15 grid (0-indexed)
  const MAIN_TRACK = [
    [6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
    [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
    [0, 7],
    [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
    [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
    [7, 14],
    [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
    [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
    [14, 7],
    [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
    [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
    [7, 0]
  ];

  // Start index on MAIN_TRACK for each color
  const START_INDEX = {
    red: 1,
    green: 14,
    yellow: 27,
    blue: 40
  };

  // Home stretch coordinates (relPos 51..55)
  const HOME_STRETCH = {
    red: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
    green: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
    yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
    blue: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]]
  };

  // Center home slot coordinates (relPos 56)
  const CENTER_HOME = {
    red: [7, 6.25],
    green: [6.25, 7],
    yellow: [7, 7.75],
    blue: [7.75, 7]
  };

  // Base yard slot coordinates [row, col] for pieces at relPos === -1
  const BASE_SLOTS = {
    red: [[1.5, 1.5], [1.5, 3.5], [3.5, 1.5], [3.5, 3.5]],
    green: [[1.5, 10.5], [1.5, 12.5], [3.5, 10.5], [3.5, 12.5]],
    yellow: [[10.5, 10.5], [10.5, 12.5], [12.5, 10.5], [12.5, 12.5]],
    blue: [[10.5, 1.5], [10.5, 3.5], [12.5, 1.5], [12.5, 3.5]]
  };

  // Safe track indices: 4 start squares + 4 star squares
  const START_SQUARES = new Set([1, 14, 27, 40]);
  const STAR_SQUARES = new Set([9, 22, 35, 48]);
  const SAFE_INDICES = new Set([...START_SQUARES, ...STAR_SQUARES]);

  const MAX_SKILLS = (LudoSkills && LudoSkills.MAX_SKILLS_PER_PLAYER) || 3;

  const OPPOSITE_COLOR = {
    red: 'yellow',
    yellow: 'red',
    green: 'blue',
    blue: 'green'
  };

  /**
   * Determines active colors in clockwise turn order starting with humanColor.
   */
  function buildActiveColors(humanColor, botCount) {
    const startIdx = COLORS.indexOf(humanColor);
    const ordered = [];
    for (let i = 0; i < 4; i++) {
      ordered.push(COLORS[(startIdx + i) % 4]);
    }
    if (botCount === 1) {
      return [humanColor, OPPOSITE_COLOR[humanColor]];
    }
    return ordered.slice(0, botCount + 1);
  }

  /**
   * Creates a new Ludo game state with skills, shields, freeze, and match stats.
   */
  function createGame({ humanColor = 'red', botCount = 3 } = {}) {
    if (!COLORS.includes(humanColor)) {
      throw new Error(`Invalid color: ${humanColor}`);
    }
    const clampedBots = Math.max(1, Math.min(3, botCount));
    const activeColors = buildActiveColors(humanColor, clampedBots);

    const pieces = {};
    const bots = {};
    const skills = {};
    const shields = {};
    const frozen = {};
    const pendingEffects = {};
    const stats = {};

    for (const color of activeColors) {
      pieces[color] = [-1, -1, -1, -1];
      bots[color] = color !== humanColor;
      skills[color] = [];
      shields[color] = [0, 0, 0, 0];
      frozen[color] = 0;
      pendingEffects[color] = {
        forcedDice: null,
        extraRolls: 0,
        captureMagnet: false,
        ghostStep: false
      };
      stats[color] = {
        captures: 0,
        skillsUsed: 0,
        rolls: 0
      };
    }

    return {
      humanColor,
      activeColors,
      bots,
      pieces,
      skills,
      shields,
      frozen,
      pendingEffects,
      stats,
      currentTurnIndex: 0,
      consecutiveSixes: 0,
      turnCount: 0,
      lastSkippedPlayers: [],
      winner: null
    };
  }

  /**
   * Converts a piece's relative position (-1..56) to its MAIN_TRACK index (0..51) or null.
   */
  function getTrackIndex(color, relPos) {
    if (relPos < 0 || relPos > 50) return null;
    return (START_INDEX[color] + relPos) % 52;
  }

  /**
   * Converts a MAIN_TRACK index (0..51) to a color's relative position (0..50),
   * or null if that square is the color's home-stretch bypass square.
   */
  function trackIndexToRelPos(color, trackIndex) {
    const rel = (trackIndex - START_INDEX[color] + 52) % 52;
    return rel <= 50 ? rel : null;
  }

  /**
   * Returns [row, col] board coordinates for a piece.
   */
  function getPieceCoords(color, pieceIndex, relPos) {
    if (relPos === -1) {
      return BASE_SLOTS[color][pieceIndex];
    }
    if (relPos >= 0 && relPos <= 50) {
      return MAIN_TRACK[getTrackIndex(color, relPos)];
    }
    if (relPos >= 51 && relPos <= 55) {
      return HOME_STRETCH[color][relPos - 51];
    }
    return CENTER_HOME[color];
  }

  /**
   * Rolls the dice for `color`, consuming any `forcedDice` effect and tracking roll stats.
   */
  function rollDice(state, color, rng = Math.random) {
    if (state.winner) {
      throw new Error('Cannot roll dice after game has ended');
    }
    state.stats[color].rolls += 1;

    const pending = state.pendingEffects[color];
    if (pending && pending.forcedDice !== null) {
      const value = pending.forcedDice;
      pending.forcedDice = null;
      return { value, wasForced: true };
    }

    const value = Math.min(6, Math.max(1, Math.floor(rng() * 6) + 1));
    return { value, wasForced: false };
  }

  /**
   * Returns indices (0..3) of pieces belonging to `color` that can legally move with `dice`.
   */
  function getValidMoves(state, color, dice) {
    if (state.winner) return [];
    const teamPieces = state.pieces[color];
    const ghostActive = Boolean(state.pendingEffects && state.pendingEffects[color]?.ghostStep);
    const valid = [];

    for (let i = 0; i < 4; i++) {
      const pos = teamPieces[i];
      if (pos === 56) continue;
      if (pos === -1) {
        if (dice === 6) valid.push(i);
      } else if (pos + dice <= 56 || ghostActive) {
        valid.push(i);
      }
    }
    return valid;
  }

  /**
   * Captures all unshielded opponent pieces at `trackIdx` if it is not a safe square.
   */
  function resolveCapturesAtTrackIndex(state, attackerColor, trackIdx, captured, shieldBlocked) {
    if (trackIdx === null || SAFE_INDICES.has(trackIdx)) return;

    for (const otherColor of state.activeColors) {
      if (otherColor === attackerColor) continue;
      for (let j = 0; j < 4; j++) {
        const oppPos = state.pieces[otherColor][j];
        if (getTrackIndex(otherColor, oppPos) === trackIdx) {
          if (state.shields && state.shields[otherColor][j] > 0) {
            shieldBlocked.push({ color: otherColor, pieceIndex: j });
          } else {
            state.pieces[otherColor][j] = -1;
            captured.push({ color: otherColor, pieceIndex: j });
          }
        }
      }
    }
  }

  /**
   * Shared landing resolution for normal moves and teleport skill:
   * handles captures, star-square skill roulette, and win detection.
   */
  function resolveLanding(state, color, pieceIndex, fromPos, toPos, options = {}) {
    const captured = [];
    const shieldBlocked = [];
    const rng = options.rng || Math.random;
    const captureMagnet = Boolean(options.captureMagnet);

    if (captureMagnet && fromPos >= 0) {
      const maxPathPos = Math.min(toPos - 1, 50);
      for (let p = fromPos + 1; p <= maxPathPos; p++) {
        const stepTrack = getTrackIndex(color, p);
        resolveCapturesAtTrackIndex(state, color, stepTrack, captured, shieldBlocked);
      }
    }

    const trackIdx = getTrackIndex(color, toPos);
    resolveCapturesAtTrackIndex(state, color, trackIdx, captured, shieldBlocked);

    if (captured.length > 0 && state.stats && state.stats[color]) {
      state.stats[color].captures += captured.length;
    }

    let starLanded = false;
    let skillAwarded = null;
    let inventoryFull = false;

    if (trackIdx !== null && STAR_SQUARES.has(trackIdx)) {
      starLanded = true;
      const inventory = state.skills[color];
      if (inventory.length < MAX_SKILLS && LudoSkills) {
        const roulette = LudoSkills.rollSkillRoulette(rng);
        skillAwarded = roulette.awarded;
        inventory.push(skillAwarded.id);
      } else if (inventory.length >= MAX_SKILLS) {
        inventoryFull = true;
      }
    }

    const finishedPiece = toPos === 56;
    const allFinished = state.pieces[color].every((p) => p === 56);
    if (allFinished) {
      state.winner = color;
    }

    return {
      captured,
      shieldBlocked,
      starLanded,
      skillAwarded,
      inventoryFull,
      finishedPiece,
      winner: state.winner
    };
  }

  /**
   * Applies a move for `color`'s `pieceIndex` with `dice` value.
   * Mutates `state` and returns move outcome metadata.
   */
  function applyMove(state, color, pieceIndex, dice, options = {}) {
    const valid = getValidMoves(state, color, dice);
    if (!valid.includes(pieceIndex)) {
      throw new Error(`Invalid move: color=${color}, piece=${pieceIndex}, dice=${dice}`);
    }

    const pending = state.pendingEffects[color];
    const ghostActive = Boolean(pending && pending.ghostStep);
    const magnetActive = Boolean(pending && pending.captureMagnet);

    const fromPos = state.pieces[color][pieceIndex];
    const toPos = fromPos === -1
      ? 0
      : (ghostActive ? Math.min(56, fromPos + dice) : fromPos + dice);

    state.pieces[color][pieceIndex] = toPos;

    if (pending) {
      pending.ghostStep = false;
      pending.captureMagnet = false;
    }

    if (ghostActive && toPos < 56 && state.shields[color][pieceIndex] < 1) {
      state.shields[color][pieceIndex] = 1;
    }

    const landing = resolveLanding(state, color, pieceIndex, fromPos, toPos, {
      rng: options.rng,
      captureMagnet: magnetActive
    });

    let usedExtraRoll = false;
    if (!state.winner && pending && pending.extraRolls > 0) {
      pending.extraRolls -= 1;
      usedExtraRoll = true;
    }

    const bonusTurn = !state.winner && (
      dice === 6 ||
      landing.captured.length > 0 ||
      landing.finishedPiece ||
      usedExtraRoll
    );

    return {
      color,
      pieceIndex,
      fromPos,
      toPos,
      captured: landing.captured,
      shieldBlocked: landing.shieldBlocked,
      starLanded: landing.starLanded,
      skillAwarded: landing.skillAwarded,
      inventoryFull: landing.inventoryFull,
      finishedPiece: landing.finishedPiece,
      bonusTurn,
      winner: state.winner
    };
  }

  /**
   * Advances to the next player's turn, skipping frozen players and ticking down shields.
   */
  function nextTurn(state) {
    const skipped = [];
    const totalPlayers = state.activeColors.length;

    for (let step = 0; step < totalPlayers; step++) {
      state.currentTurnIndex = (state.currentTurnIndex + 1) % totalPlayers;
      const candidate = state.activeColors[state.currentTurnIndex];

      if (state.frozen && state.frozen[candidate] > 0) {
        state.frozen[candidate] -= 1;
        skipped.push(candidate);
        continue;
      }
      break;
    }

    const activeColor = state.activeColors[state.currentTurnIndex];
    state.consecutiveSixes = 0;
    state.turnCount = (state.turnCount || 0) + 1;
    state.lastSkippedPlayers = skipped;

    if (state.shields && state.shields[activeColor]) {
      for (let i = 0; i < 4; i++) {
        if (state.shields[activeColor][i] > 0) {
          state.shields[activeColor][i] -= 1;
        }
      }
    }

    return activeColor;
  }

  /**
   * Returns valid targets and availability for `skillId` on `color`'s turn.
   */
  function getValidSkillTargets(state, color, skillId) {
    if (state.winner) return { valid: false, reason: 'Game ended' };
    if (!state.skills[color] || !state.skills[color].includes(skillId)) {
      return { valid: false, reason: 'Skill not in inventory' };
    }

    const myPieces = state.pieces[color];
    const pending = state.pendingEffects[color];

    switch (skillId) {
      case 'loaded_dice':
        if (pending.forcedDice !== null) {
          return { valid: false, reason: 'Forced dice already active' };
        }
        return { valid: true, values: [1, 2, 3, 4, 5, 6] };

      case 'instant_exit': {
        const pieceIndices = [];
        for (let i = 0; i < 4; i++) {
          if (myPieces[i] === -1) pieceIndices.push(i);
        }
        return { valid: pieceIndices.length > 0, pieceIndices };
      }

      case 'shield': {
        const pieceIndices = [];
        for (let i = 0; i < 4; i++) {
          if (myPieces[i] >= 0 && myPieces[i] <= 50) pieceIndices.push(i);
        }
        return { valid: pieceIndices.length > 0, pieceIndices };
      }

      case 'push_back': {
        const targets = [];
        for (const other of state.activeColors) {
          if (other === color) continue;
          for (let j = 0; j < 4; j++) {
            const pos = state.pieces[other][j];
            if (pos > 0 && pos <= 50 && state.shields[other][j] === 0) {
              targets.push({ targetColor: other, targetPieceIndex: j, pos });
            }
          }
        }
        return { valid: targets.length > 0, targets };
      }

      case 'teleport': {
        const pieceIndices = [];
        for (let i = 0; i < 4; i++) {
          if (myPieces[i] >= 0 && myPieces[i] + 4 <= 56) pieceIndices.push(i);
        }
        return { valid: pieceIndices.length > 0, pieceIndices };
      }

      case 'swap': {
        const pairs = [];
        for (let i = 0; i < 4; i++) {
          const myPos = myPieces[i];
          if (myPos < 0 || myPos > 50) continue;
          const myTrack = getTrackIndex(color, myPos);

          for (const other of state.activeColors) {
            if (other === color) continue;
            for (let j = 0; j < 4; j++) {
              const oppPos = state.pieces[other][j];
              if (oppPos < 0 || oppPos > 50 || state.shields[other][j] > 0) continue;
              const oppTrack = getTrackIndex(other, oppPos);
              if (myTrack === oppTrack) continue;

              const myNewRel = trackIndexToRelPos(color, oppTrack);
              const oppNewRel = trackIndexToRelPos(other, myTrack);
              if (myNewRel !== null && oppNewRel !== null) {
                pairs.push({ pieceIndex: i, targetColor: other, targetPieceIndex: j });
              }
            }
          }
        }
        return { valid: pairs.length > 0, pairs };
      }

      case 'freeze': {
        const opponents = state.activeColors.filter((c) => c !== color);
        return { valid: opponents.length > 0, opponents };
      }

      case 'double_dice':
        return { valid: true };

      case 'capture_magnet':
        if (pending.captureMagnet) {
          return { valid: false, reason: 'Capture magnet already active' };
        }
        return { valid: myPieces.some((p) => p >= 0 && p < 56) };

      case 'ghost_step':
        if (pending.ghostStep) {
          return { valid: false, reason: 'Ghost step already active' };
        }
        return { valid: myPieces.some((p) => p >= 0 && p < 56) };

      default:
        return { valid: false, reason: `Unknown skill: ${skillId}` };
    }
  }

  /**
   * Returns true if `color` can legally use `skillId` with `target`.
   */
  function canUseSkill(state, color, skillId, target = {}) {
    const info = getValidSkillTargets(state, color, skillId);
    if (!info.valid) return false;

    switch (skillId) {
      case 'loaded_dice':
        return Number.isInteger(target.value) && target.value >= 1 && target.value <= 6;
      case 'instant_exit':
      case 'shield':
      case 'teleport':
        return info.pieceIndices.includes(target.pieceIndex);
      case 'push_back':
        return info.targets.some(
          (t) => t.targetColor === target.targetColor && t.targetPieceIndex === target.targetPieceIndex
        );
      case 'swap':
        return info.pairs.some(
          (p) =>
            p.pieceIndex === target.pieceIndex &&
            p.targetColor === target.targetColor &&
            p.targetPieceIndex === target.targetPieceIndex
        );
      case 'freeze':
        return !target.targetColor || info.opponents.includes(target.targetColor);
      default:
        return true;
    }
  }

  /**
   * Consumes and executes a stored skill for `color`.
   */
  function useSkill(state, color, skillId, target = {}, options = {}) {
    if (!canUseSkill(state, color, skillId, target)) {
      throw new Error(`Cannot use skill ${skillId} for ${color}`);
    }

    const inv = state.skills[color];
    const invIdx = inv.indexOf(skillId);
    inv.splice(invIdx, 1);
    state.stats[color].skillsUsed += 1;

    const outcome = {
      success: true,
      skillId,
      color,
      target,
      captured: [],
      shieldBlocked: [],
      starLanded: false,
      skillAwarded: null,
      inventoryFull: false,
      finishedPiece: false,
      winner: state.winner,
      effectSummary: ''
    };

    switch (skillId) {
      case 'loaded_dice': {
        state.pendingEffects[color].forcedDice = target.value;
        outcome.effectSummary = `Próximo dado definido para ${target.value}.`;
        break;
      }

      case 'instant_exit': {
        state.pieces[color][target.pieceIndex] = 0;
        outcome.effectSummary = `Peça #${target.pieceIndex + 1} saiu da base imediatamente.`;
        break;
      }

      case 'shield': {
        state.shields[color][target.pieceIndex] = 2;
        outcome.effectSummary = `Peça #${target.pieceIndex + 1} protegida por 2 rodadas.`;
        break;
      }

      case 'push_back': {
        const { targetColor, targetPieceIndex } = target;
        const oldPos = state.pieces[targetColor][targetPieceIndex];
        const newPos = Math.max(0, oldPos - 4);
        state.pieces[targetColor][targetPieceIndex] = newPos;
        outcome.effectSummary = `Peça de ${COLOR_LABELS[targetColor]} recuou 4 casas.`;
        break;
      }

      case 'teleport': {
        const idx = target.pieceIndex;
        const fromPos = state.pieces[color][idx];
        const toPos = fromPos + 4;
        state.pieces[color][idx] = toPos;

        const landing = resolveLanding(state, color, idx, fromPos, toPos, { rng: options.rng });
        outcome.captured = landing.captured;
        outcome.shieldBlocked = landing.shieldBlocked;
        outcome.starLanded = landing.starLanded;
        outcome.skillAwarded = landing.skillAwarded;
        outcome.inventoryFull = landing.inventoryFull;
        outcome.finishedPiece = landing.finishedPiece;
        outcome.winner = landing.winner;
        outcome.effectSummary = `Peça #${idx + 1} saltou +4 casas.`;
        break;
      }

      case 'swap': {
        const { pieceIndex, targetColor, targetPieceIndex } = target;
        const myTrack = getTrackIndex(color, state.pieces[color][pieceIndex]);
        const oppTrack = getTrackIndex(targetColor, state.pieces[targetColor][targetPieceIndex]);
        state.pieces[color][pieceIndex] = trackIndexToRelPos(color, oppTrack);
        state.pieces[targetColor][targetPieceIndex] = trackIndexToRelPos(targetColor, myTrack);
        outcome.effectSummary = `Peça #${pieceIndex + 1} trocou de lugar com ${COLOR_LABELS[targetColor]}.`;
        break;
      }

      case 'freeze': {
        const myIdx = state.activeColors.indexOf(color);
        const defaultTarget = state.activeColors[(myIdx + 1) % state.activeColors.length];
        const chosen = target.targetColor || defaultTarget;
        state.frozen[chosen] = (state.frozen[chosen] || 0) + 1;
        outcome.target = { targetColor: chosen };
        outcome.effectSummary = `${COLOR_LABELS[chosen]} foi congelado e perderá a próxima vez.`;
        break;
      }

      case 'double_dice': {
        state.pendingEffects[color].extraRolls += 1;
        outcome.effectSummary = 'Dado Duplo ativado: +1 jogada garantida neste turno.';
        break;
      }

      case 'capture_magnet': {
        state.pendingEffects[color].captureMagnet = true;
        outcome.effectSummary = 'Imã de Captura ativado para a próxima movimentação.';
        break;
      }

      case 'ghost_step': {
        state.pendingEffects[color].ghostStep = true;
        outcome.effectSummary = 'Passo Fantasma ativado para a próxima movimentação.';
        break;
      }
    }

    return outcome;
  }

  /**
   * Checks whether `pieceTrackIdx` has an enemy piece within 1..6 squares behind it.
   */
  function isPieceThreatened(state, color, pieceRelPos) {
    if (pieceRelPos < 0 || pieceRelPos > 50) return false;
    const myTrack = getTrackIndex(color, pieceRelPos);
    if (SAFE_INDICES.has(myTrack)) return false;

    for (const other of state.activeColors) {
      if (other === color) continue;
      for (let j = 0; j < 4; j++) {
        const oppPos = state.pieces[other][j];
        if (oppPos < 0 || oppPos > 50) continue;
        const oppTrack = getTrackIndex(other, oppPos);
        const dist = (myTrack - oppTrack + 52) % 52;
        if (dist >= 1 && dist <= 6) return true;
      }
    }
    return false;
  }

  /**
   * Checks if any unshielded opponent piece sits at `trackIdx`.
   */
  function hasCapturableEnemyAt(state, attackerColor, trackIdx) {
    if (trackIdx === null || SAFE_INDICES.has(trackIdx)) return false;
    for (const other of state.activeColors) {
      if (other === attackerColor) continue;
      for (let j = 0; j < 4; j++) {
        if (getTrackIndex(other, state.pieces[other][j]) === trackIdx && state.shields[other][j] === 0) {
          return true;
        }
      }
    }
    return false;
  }

  /**
   * Smart BOT AI: decides whether to use a stored skill before rolling, returning
   * `{ skillId, target }` or `null`.
   */
  function chooseBotSkill(state, color) {
    if (state.winner) return null;
    const inv = state.skills[color];
    if (!inv || inv.length === 0) return null;

    const myPieces = state.pieces[color];

    // 1. Immediate win/finish with loaded_dice, teleport, or ghost_step
    if (inv.includes('loaded_dice') && canUseSkill(state, color, 'loaded_dice', { value: 1 })) {
      for (let i = 0; i < 4; i++) {
        const pos = myPieces[i];
        if (pos >= 50 && pos < 56) {
          return { skillId: 'loaded_dice', target: { value: 56 - pos } };
        }
      }
    }

    if (inv.includes('teleport')) {
      const info = getValidSkillTargets(state, color, 'teleport');
      if (info.valid) {
        const finisher = info.pieceIndices.find((i) => myPieces[i] + 4 === 56);
        if (finisher !== undefined) {
          return { skillId: 'teleport', target: { pieceIndex: finisher } };
        }
      }
    }

    if (inv.includes('ghost_step') && canUseSkill(state, color, 'ghost_step', {})) {
      if (myPieces.some((p) => p >= 51 && p < 56)) {
        return { skillId: 'ghost_step', target: {} };
      }
    }

    // 2. Guaranteed capture with loaded_dice or teleport
    if (inv.includes('loaded_dice') && state.pendingEffects[color].forcedDice === null) {
      for (let dice = 1; dice <= 6; dice++) {
        for (let i = 0; i < 4; i++) {
          const pos = myPieces[i];
          if (pos < 0 || pos + dice > 50) continue;
          const nextTrack = getTrackIndex(color, pos + dice);
          if (hasCapturableEnemyAt(state, color, nextTrack)) {
            return { skillId: 'loaded_dice', target: { value: dice } };
          }
        }
      }
    }

    if (inv.includes('teleport')) {
      const info = getValidSkillTargets(state, color, 'teleport');
      if (info.valid) {
        for (const i of info.pieceIndices) {
          const nextTrack = getTrackIndex(color, myPieces[i] + 4);
          if (hasCapturableEnemyAt(state, color, nextTrack)) {
            return { skillId: 'teleport', target: { pieceIndex: i } };
          }
        }
      }
    }

    // 3. Escape base with instant_exit or loaded_dice(6)
    const baseCount = myPieces.filter((p) => p === -1).length;
    if (baseCount >= 2 && inv.includes('instant_exit')) {
      const info = getValidSkillTargets(state, color, 'instant_exit');
      if (info.valid) {
        return { skillId: 'instant_exit', target: { pieceIndex: info.pieceIndices[0] } };
      }
    }
    if (baseCount === 4 && inv.includes('loaded_dice') && canUseSkill(state, color, 'loaded_dice', { value: 6 })) {
      return { skillId: 'loaded_dice', target: { value: 6 } };
    }

    // 4. Protect threatened advanced piece with shield
    if (inv.includes('shield')) {
      const info = getValidSkillTargets(state, color, 'shield');
      if (info.valid) {
        const threatened = info.pieceIndices
          .filter((i) => state.shields[color][i] === 0 && isPieceThreatened(state, color, myPieces[i]))
          .sort((a, b) => myPieces[b] - myPieces[a]);
        if (threatened.length > 0) {
          return { skillId: 'shield', target: { pieceIndex: threatened[0] } };
        }
      }
    }

    // 5. Push back or swap with leading opponent
    if (inv.includes('push_back')) {
      const info = getValidSkillTargets(state, color, 'push_back');
      if (info.valid) {
        const sorted = info.targets.slice().sort((a, b) => b.pos - a.pos);
        if (sorted[0].pos >= 35 || inv.length === MAX_SKILLS) {
          return {
            skillId: 'push_back',
            target: { targetColor: sorted[0].targetColor, targetPieceIndex: sorted[0].targetPieceIndex }
          };
        }
      }
    }

    if (inv.includes('swap')) {
      const info = getValidSkillTargets(state, color, 'swap');
      if (info.valid) {
        let bestPair = null;
        let bestGain = 15;
        for (const pair of info.pairs) {
          const gain = state.pieces[pair.targetColor][pair.targetPieceIndex] - myPieces[pair.pieceIndex];
          if (gain > bestGain) {
            bestGain = gain;
            bestPair = pair;
          }
        }
        if (bestPair) {
          return { skillId: 'swap', target: bestPair };
        }
      }
    }

    // 6. Freeze dangerous opponent
    if (inv.includes('freeze')) {
      const info = getValidSkillTargets(state, color, 'freeze');
      if (info.valid) {
        let topOpp = null;
        let topScore = -1;
        for (const opp of info.opponents) {
          const oppScore = state.pieces[opp].reduce((sum, p) => sum + (p > 0 ? p : 0), 0);
          if (oppScore > topScore) {
            topScore = oppScore;
            topOpp = opp;
          }
        }
        if (topOpp && (topScore >= 80 || inv.length === MAX_SKILLS)) {
          return { skillId: 'freeze', target: { targetColor: topOpp } };
        }
      }
    }

    // 7. Capture magnet if enemy is within 1..6 squares ahead
    if (inv.includes('capture_magnet') && canUseSkill(state, color, 'capture_magnet', {})) {
      for (let i = 0; i < 4; i++) {
        const pos = myPieces[i];
        if (pos < 0 || pos > 50) continue;
        for (let step = 1; step <= 6; step++) {
          if (pos + step <= 50 && hasCapturableEnemyAt(state, color, getTrackIndex(color, pos + step))) {
            return { skillId: 'capture_magnet', target: {} };
          }
        }
      }
    }

    // 8. Use double_dice proactively if pieces are on board
    if (inv.includes('double_dice') && myPieces.some((p) => p >= 0 && p < 56)) {
      return { skillId: 'double_dice', target: {} };
    }

    // 9. Avoid wasting star roulettes when inventory is full
    if (inv.length >= MAX_SKILLS) {
      if (inv.includes('teleport')) {
        const info = getValidSkillTargets(state, color, 'teleport');
        if (info.valid) {
          return { skillId: 'teleport', target: { pieceIndex: info.pieceIndices[0] } };
        }
      }
      if (inv.includes('instant_exit')) {
        const info = getValidSkillTargets(state, color, 'instant_exit');
        if (info.valid) {
          return { skillId: 'instant_exit', target: { pieceIndex: info.pieceIndices[0] } };
        }
      }
    }

    return null;
  }

  /**
   * Heuristic AI to pick the best valid move for a BOT.
   */
  function chooseBotMove(state, color, dice) {
    const valid = getValidMoves(state, color, dice);
    if (valid.length === 0) return null;
    if (valid.length === 1) return valid[0];

    let bestPiece = valid[0];
    let bestScore = -Infinity;
    const invCount = state.skills ? state.skills[color].length : 0;

    for (const idx of valid) {
      const pos = state.pieces[color][idx];
      const nextPos = pos === -1 ? 0 : Math.min(56, pos + dice);
      let score = 0;

      // 1. Entering center home
      if (nextPos === 56) score += 1000;

      // 2. Capturing an unshielded opponent piece
      const nextTrack = getTrackIndex(color, nextPos);
      if (hasCapturableEnemyAt(state, color, nextTrack)) {
        score += 600;
      }

      // 3. Leaving base on a 6
      if (pos === -1) score += 450;

      // 4. Entering home stretch (safe from capture)
      if (pos <= 50 && nextPos >= 51) score += 350;

      // 5. Landing on a star square for skill roulette
      if (nextTrack !== null && STAR_SQUARES.has(nextTrack)) {
        score += invCount < MAX_SKILLS ? 260 : 200;
      } else if (nextTrack !== null && SAFE_INDICES.has(nextTrack)) {
        score += 200;
      }

      // 6. Prefer not leaving a safe square unless capturing or entering home stretch
      const curTrack = getTrackIndex(color, pos);
      if (curTrack !== null && SAFE_INDICES.has(curTrack)) score -= 80;

      // 7. Prefer advancing further pieces
      score += nextPos * 2;

      if (score > bestScore) {
        bestScore = score;
        bestPiece = idx;
      }
    }

    return bestPiece;
  }

  /**
   * Returns aggregated match stats and progress for all active players.
   */
  function getMatchStats(state) {
    const summary = {};
    for (const color of state.activeColors) {
      const pieces = state.pieces[color];
      const finishedCount = pieces.filter((p) => p === 56).length;
      const totalProgress = pieces.reduce((acc, p) => acc + (p >= 0 ? p : 0), 0);
      summary[color] = {
        color,
        label: COLOR_LABELS[color],
        isBot: state.bots[color],
        captures: state.stats[color].captures,
        skillsUsed: state.stats[color].skillsUsed,
        rolls: state.stats[color].rolls,
        finishedCount,
        totalProgress,
        skillsStored: state.skills[color].slice()
      };
    }
    return summary;
  }

  return {
    COLORS,
    COLOR_LABELS,
    MAIN_TRACK,
    START_INDEX,
    HOME_STRETCH,
    CENTER_HOME,
    BASE_SLOTS,
    START_SQUARES,
    STAR_SQUARES,
    SAFE_INDICES,
    MAX_SKILLS,
    createGame,
    getTrackIndex,
    trackIndexToRelPos,
    getPieceCoords,
    rollDice,
    getValidMoves,
    applyMove,
    nextTurn,
    getValidSkillTargets,
    canUseSkill,
    useSkill,
    chooseBotSkill,
    chooseBotMove,
    getMatchStats
  };
}));
