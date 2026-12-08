(function () {
  'use strict';

  const E = window.LudoEngine;
  const S = window.LudoSkills;

  const THEME_COLOR_HEX = {
    classic: { red: '#e53935', green: '#43a047', yellow: '#fbc02d', blue: '#1e88e5' },
    neon: { red: '#ff2e63', green: '#00e676', yellow: '#ffd600', blue: '#00b0ff' },
    wood: { red: '#c62828', green: '#2e7d32', yellow: '#d97706', blue: '#1565c0' }
  };

  let currentTheme = 'classic';
  let gameState = null;
  let currentDice = null;
  let validMovesCache = [];
  let awaitingMove = false;
  let isAnimating = false;
  let soundEnabled = true;
  let selectedSetupColor = 'red';
  let selectedBotCount = 3;
  let skillTargetState = null;
  let audioCtx = null;

  const boardGrid = document.getElementById('board-grid');
  const piecesLayer = document.getElementById('pieces-layer');
  const diceBtn = document.getElementById('dice-btn');
  const diceFace = document.getElementById('dice-face');
  const turnDot = document.getElementById('turn-dot');
  const turnName = document.getElementById('turn-name');
  const turnCounter = document.getElementById('turn-counter');
  const statusText = document.getElementById('status-text');
  const activeEffectsBar = document.getElementById('active-effects-bar');
  const targetCancelBar = document.getElementById('target-cancel-bar');
  const targetPromptText = document.getElementById('target-prompt-text');
  const cancelSkillBtn = document.getElementById('cancel-skill-btn');
  const skillInventoryEl = document.getElementById('skill-inventory');
  const skillsCountBadge = document.getElementById('skills-count-badge');
  const skillSubpicker = document.getElementById('skill-subpicker');
  const scoreboardList = document.getElementById('scoreboard-list');
  const eventLog = document.getElementById('event-log');
  const setupModal = document.getElementById('setup-modal');
  const rouletteModal = document.getElementById('roulette-modal');
  const rouletteSubtitle = document.getElementById('roulette-subtitle');
  const rouletteStrip = document.getElementById('roulette-strip');
  const rouletteResult = document.getElementById('roulette-result');
  const rouletteResultIcon = document.getElementById('roulette-result-icon');
  const rouletteResultName = document.getElementById('roulette-result-name');
  const rouletteResultDesc = document.getElementById('roulette-result-desc');
  const rouletteCloseBtn = document.getElementById('roulette-close-btn');
  const winModal = document.getElementById('win-modal');
  const winTitle = document.getElementById('win-title');
  const winSubtitle = document.getElementById('win-subtitle');
  const winStatsSummary = document.getElementById('win-stats-summary');
  const soundToggle = document.getElementById('sound-toggle');
  const fxCanvas = document.getElementById('fx-canvas');
  const fxCtx = fxCanvas.getContext('2d');

  function getColorHex(color) {
    return (THEME_COLOR_HEX[currentTheme] || THEME_COLOR_HEX.classic)[color];
  }

  // --- Theme Management ---
  function setTheme(theme) {
    if (!THEME_COLOR_HEX[theme]) return;
    currentTheme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
      const isMatch = btn.dataset.themeChoice === theme;
      btn.classList.toggle('active', isMatch);
      btn.classList.toggle('selected', isMatch);
    });
    try {
      localStorage.setItem('ludo_theme', theme);
    } catch (_) {}
    buildBoard();
    if (gameState) {
      renderSidebar();
      renderPieces(awaitingMove ? validMovesCache : []);
    }
  }

  // --- Web Audio Synthesizer ---
  function getAudioContext() {
    if (!soundEnabled) return null;
    try {
      if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
      return audioCtx;
    } catch (_) {
      return null;
    }
  }

  function playTone(freq, duration, type = 'sine', volume = 0.08, delay = 0) {
    const ctx = getAudioContext();
    if (!ctx) return;
    try {
      const start = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    } catch (_) {}
  }

  function playMoveSound() {
    playTone(460, 0.07, 'sine', 0.08);
    playTone(620, 0.07, 'sine', 0.06, 0.04);
  }

  function playCaptureSound() {
    playTone(220, 0.14, 'sawtooth', 0.1);
    playTone(140, 0.22, 'square', 0.09, 0.07);
    playTone(580, 0.12, 'triangle', 0.08, 0.14);
  }

  function playFinishSound() {
    playTone(523.25, 0.12, 'triangle', 0.09, 0);
    playTone(659.25, 0.12, 'triangle', 0.09, 0.08);
    playTone(783.99, 0.18, 'triangle', 0.1, 0.16);
    playTone(1046.5, 0.26, 'triangle', 0.1, 0.24);
  }

  function playVictorySound() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const delays = [0, 0.1, 0.2, 0.32, 0.48, 0.6];
    notes.forEach((n, idx) => playTone(n, 0.26, 'triangle', 0.11, delays[idx]));
  }

  function playSkillSound() {
    playTone(440, 0.09, 'sine', 0.08, 0);
    playTone(660, 0.1, 'triangle', 0.08, 0.06);
    playTone(880, 0.16, 'sine', 0.09, 0.12);
  }

  function playRouletteWinSound() {
    playTone(587.33, 0.1, 'triangle', 0.09, 0);
    playTone(783.99, 0.12, 'triangle', 0.09, 0.09);
    playTone(1174.66, 0.24, 'triangle', 0.1, 0.18);
  }

  // --- Particle / Confetti System ---
  const particles = [];
  let fxRafId = null;

  function resizeFxCanvas() {
    fxCanvas.width = window.innerWidth;
    fxCanvas.height = window.innerHeight;
  }

  function boardCoordToScreen(r, c) {
    const rect = piecesLayer.getBoundingClientRect();
    return {
      x: rect.left + ((c + 0.5) / 15) * rect.width,
      y: rect.top + ((r + 0.5) / 15) * rect.height
    };
  }

  function spawnBurst(x, y, colors, count = 28) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2.2 + Math.random() * 5.2;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.5,
        size: 4 + Math.random() * 5,
        color: colors[i % colors.length],
        alpha: 1,
        decay: 0.016 + Math.random() * 0.015,
        gravity: 0.16,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.25
      });
    }
    startFxLoop();
  }

  function spawnVictoryConfetti() {
    const palette = [
      getColorHex('red'),
      getColorHex('green'),
      getColorHex('yellow'),
      getColorHex('blue'),
      '#ffffff',
      '#f59e0b'
    ];
    for (let b = 0; b < 5; b++) {
      setTimeout(() => {
        const x = window.innerWidth * (0.15 + Math.random() * 0.7);
        const y = window.innerHeight * (0.2 + Math.random() * 0.35);
        spawnBurst(x, y, palette, 42);
      }, b * 220);
    }
  }

  function startFxLoop() {
    if (fxRafId !== null) return;
    const step = () => {
      fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.rot += p.vRot;
        p.alpha -= p.decay;
        if (p.alpha <= 0) {
          particles.splice(i, 1);
          continue;
        }
        fxCtx.save();
        fxCtx.globalAlpha = p.alpha;
        fxCtx.translate(p.x, p.y);
        fxCtx.rotate(p.rot);
        fxCtx.fillStyle = p.color;
        fxCtx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
        fxCtx.restore();
      }
      if (particles.length > 0) {
        fxRafId = requestAnimationFrame(step);
      } else {
        fxRafId = null;
      }
    };
    fxRafId = requestAnimationFrame(step);
  }

  // --- Logging ---
  function addLog(message) {
    const li = document.createElement('li');
    li.textContent = message;
    eventLog.prepend(li);
    while (eventLog.children.length > 25) {
      eventLog.removeChild(eventLog.lastChild);
    }
  }

  // --- Board Rendering ---
  function buildBoard() {
    boardGrid.innerHTML = '';

    for (const color of E.COLORS) {
      const yard = document.createElement('div');
      yard.className = `yard yard-${color}`;
      const inner = document.createElement('div');
      inner.className = 'yard-inner';
      for (let i = 0; i < 4; i++) {
        const slot = document.createElement('div');
        slot.className = 'yard-slot';
        inner.appendChild(slot);
      }
      yard.appendChild(inner);
      boardGrid.appendChild(yard);
    }

    const strokeColor = currentTheme === 'neon' ? '#38bdf8' : '#334155';
    const center = document.createElement('div');
    center.className = 'center-home';
    center.innerHTML = `
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <polygon points="0,0 50,50 0,100" fill="${getColorHex('red')}" stroke="${strokeColor}" stroke-width="1.5"/>
        <polygon points="0,0 100,0 50,50" fill="${getColorHex('green')}" stroke="${strokeColor}" stroke-width="1.5"/>
        <polygon points="100,0 100,100 50,50" fill="${getColorHex('yellow')}" stroke="${strokeColor}" stroke-width="1.5"/>
        <polygon points="0,100 100,100 50,50" fill="${getColorHex('blue')}" stroke="${strokeColor}" stroke-width="1.5"/>
      </svg>
    `;
    boardGrid.appendChild(center);

    const trackMap = new Map();
    E.MAIN_TRACK.forEach(([r, c], idx) => {
      trackMap.set(`${r},${c}`, idx);
    });

    const homeMap = new Map();
    for (const color of E.COLORS) {
      E.HOME_STRETCH[color].forEach(([r, c]) => {
        homeMap.set(`${r},${c}`, color);
      });
    }

    const startColorByCoord = new Map();
    for (const color of E.COLORS) {
      const [r, c] = E.MAIN_TRACK[E.START_INDEX[color]];
      startColorByCoord.set(`${r},${c}`, color);
    }

    for (let r = 0; r < 15; r++) {
      for (let c = 0; c < 15; c++) {
        const inTopLeft = r < 6 && c < 6;
        const inTopRight = r < 6 && c > 8;
        const inBotLeft = r > 8 && c < 6;
        const inBotRight = r > 8 && c > 8;
        const inCenter = r >= 6 && r <= 8 && c >= 6 && c <= 8;
        if (inTopLeft || inTopRight || inBotLeft || inBotRight || inCenter) continue;

        const cell = document.createElement('div');
        cell.className = 'cell';
        cell.style.gridRow = String(r + 1);
        cell.style.gridColumn = String(c + 1);

        const key = `${r},${c}`;
        if (startColorByCoord.has(key)) {
          const color = startColorByCoord.get(key);
          cell.classList.add(`start-${color}`, 'start-cell');
        } else if (trackMap.has(key) && E.STAR_SQUARES.has(trackMap.get(key))) {
          cell.classList.add('safe-star');
          cell.title = 'Casa Estrela ★ — Gira a Roleta de Habilidades!';
        } else if (homeMap.has(key)) {
          cell.classList.add(`home-${homeMap.get(key)}`);
        }

        boardGrid.appendChild(cell);
      }
    }
  }

  function isPieceSkillTarget(color, pieceIndex) {
    if (!skillTargetState || !gameState) return false;
    const humanColor = gameState.humanColor;

    if (skillTargetState.step === 'own_piece') {
      return color === humanColor && skillTargetState.validPieces.includes(pieceIndex);
    }
    if (skillTargetState.step === 'enemy_piece') {
      return skillTargetState.validTargets.some(
        (t) => t.targetColor === color && t.targetPieceIndex === pieceIndex
      );
    }
    if (skillTargetState.step === 'swap_own') {
      return color === humanColor && skillTargetState.validOwnPieces.includes(pieceIndex);
    }
    if (skillTargetState.step === 'swap_enemy') {
      return skillTargetState.validEnemies.some(
        (p) => p.targetColor === color && p.targetPieceIndex === pieceIndex
      );
    }
    return false;
  }

  function renderPieces(validMoves = []) {
    piecesLayer.innerHTML = '';
    if (!gameState) return;

    const currentColor = gameState.activeColors[gameState.currentTurnIndex];
    const coordGroups = new Map();

    for (const color of gameState.activeColors) {
      for (let i = 0; i < 4; i++) {
        const relPos = gameState.pieces[color][i];
        const [r, c] = E.getPieceCoords(color, i, relPos);
        const key = `${r.toFixed(2)},${c.toFixed(2)}`;
        if (!coordGroups.has(key)) coordGroups.set(key, []);
        coordGroups.get(key).push({ color, pieceIndex: i, r, c });
      }
    }

    for (const group of coordGroups.values()) {
      group.forEach((item, idx) => {
        const { color, pieceIndex, r, c } = item;
        const piece = document.createElement('button');
        piece.type = 'button';
        piece.className = `piece piece-${color}`;
        piece.setAttribute('aria-label', `${E.COLOR_LABELS[color]} peça ${pieceIndex + 1}`);

        let offsetX = 0;
        let offsetY = 0;
        if (group.length > 1) {
          const angle = (idx / group.length) * Math.PI * 2;
          offsetX = Math.cos(angle) * 1.1;
          offsetY = Math.sin(angle) * 1.1;
        }

        piece.style.left = `${((c + 0.5) / 15) * 100 + offsetX}%`;
        piece.style.top = `${((r + 0.5) / 15) * 100 + offsetY}%`;

        if (group.length > 2) {
          piece.style.width = '4.2%';
          piece.style.height = '4.2%';
        }

        if (gameState.shields && gameState.shields[color][pieceIndex] > 0) {
          piece.classList.add('shielded');
          const badge = document.createElement('span');
          badge.className = 'piece-shield-badge';
          badge.textContent = '🛡️';
          piece.appendChild(badge);
        }

        if (skillTargetState) {
          if (
            skillTargetState.step === 'swap_enemy' &&
            color === gameState.humanColor &&
            pieceIndex === skillTargetState.selectedOwnPiece
          ) {
            piece.classList.add('skill-selected');
          } else if (isPieceSkillTarget(color, pieceIndex)) {
            piece.classList.add('skill-target');
            piece.addEventListener('click', () => handleSkillTargetPieceClick(color, pieceIndex));
          }
        } else {
          const isSelectable =
            awaitingMove &&
            color === currentColor &&
            !gameState.bots[color] &&
            validMoves.includes(pieceIndex);

          if (isSelectable) {
            piece.classList.add('selectable');
            piece.addEventListener('click', () => handleHumanPieceClick(pieceIndex));
          }
        }

        piecesLayer.appendChild(piece);
      });
    }
  }

  // --- Sidebar, Active Effects & Skill Inventory ---
  function renderActiveEffects() {
    if (!gameState) {
      activeEffectsBar.classList.add('hidden');
      return;
    }
    const currentColor = gameState.activeColors[gameState.currentTurnIndex];
    const pending = gameState.pendingEffects[currentColor];
    const chips = [];

    if (pending.forcedDice !== null) chips.push(`🎯 Dado: ${pending.forcedDice}`);
    if (pending.extraRolls > 0) chips.push(`🎲 +${pending.extraRolls} Jogada`);
    if (pending.captureMagnet) chips.push('🧲 Imã Ativo');
    if (pending.ghostStep) chips.push('👻 Passo Fantasma');

    if (chips.length === 0) {
      activeEffectsBar.classList.add('hidden');
      activeEffectsBar.innerHTML = '';
    } else {
      activeEffectsBar.classList.remove('hidden');
      activeEffectsBar.innerHTML = chips.map((c) => `<span class="effect-chip">${c}</span>`).join('');
    }
  }

  function renderSkillInventory() {
    if (!gameState) return;
    const humanColor = gameState.humanColor;
    const inv = gameState.skills[humanColor] || [];
    const currentColor = gameState.activeColors[gameState.currentTurnIndex];
    const isHumanTurn = currentColor === humanColor && !gameState.winner;

    skillsCountBadge.textContent = `${inv.length}/${S.MAX_SKILLS_PER_PLAYER}`;
    skillInventoryEl.innerHTML = '';

    for (let i = 0; i < S.MAX_SKILLS_PER_PLAYER; i++) {
      const skillId = inv[i];
      if (!skillId) {
        const empty = document.createElement('div');
        empty.className = 'skill-slot empty';
        empty.textContent = 'Vazio';
        skillInventoryEl.appendChild(empty);
        continue;
      }

      const skill = S.getSkill(skillId);
      const info = E.getValidSkillTargets(gameState, humanColor, skillId);
      const phaseBlocked = skill.phase === 'before_roll' && awaitingMove;
      const canActivate = isHumanTurn && !isAnimating && !skillTargetState && info.valid && !phaseBlocked;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'skill-slot filled';
      btn.disabled = !canActivate;
      btn.innerHTML = `
        <span class="skill-slot-icon">${skill.icon}</span>
        <span class="skill-slot-name">${skill.name}</span>
        <span class="skill-tooltip">
          <strong>${skill.icon} ${skill.name}</strong><br/>
          ${skill.description}
          ${phaseBlocked ? '<br/><em>(Use antes de rolar o dado)</em>' : ''}
        </span>
      `;
      btn.addEventListener('click', () => handleSkillSlotClick(skillId));
      skillInventoryEl.appendChild(btn);
    }
  }

  function renderSidebar() {
    if (!gameState) return;
    const currentColor = gameState.activeColors[gameState.currentTurnIndex];
    const isBot = gameState.bots[currentColor];

    turnDot.style.background = getColorHex(currentColor);
    turnName.textContent = `${E.COLOR_LABELS[currentColor]} ${isBot ? '(BOT)' : '(Você)'}`;
    turnCounter.textContent = `Turno ${(gameState.turnCount || 0) + 1}`;

    renderActiveEffects();
    renderSkillInventory();

    scoreboardList.innerHTML = '';
    for (const color of gameState.activeColors) {
      const finished = gameState.pieces[color].filter((p) => p === 56).length;
      const isFrozen = gameState.frozen && gameState.frozen[color] > 0;
      const skills = gameState.skills[color] || [];

      const skillBadges = skills
        .map((id) => {
          const sk = S.getSkill(id);
          return sk
            ? `<span class="score-skill-pill" title="${sk.name}: ${sk.description}">${sk.icon}</span>`
            : '';
        })
        .join('');

      const li = document.createElement('li');
      li.className = 'score-row' + (color === currentColor ? ' active-turn' : '');
      li.innerHTML = `
        <span class="score-left">
          <span class="team-dot" style="background:${getColorHex(color)}"></span>
          <span>${E.COLOR_LABELS[color]} ${gameState.bots[color] ? '(BOT)' : '(Você)'}</span>
          ${isFrozen ? '<span class="frozen-badge" title="Congelado">❄️</span>' : ''}
        </span>
        <span class="score-right">
          <span class="score-skills">${skillBadges}</span>
          <strong>${finished}/4</strong>
        </span>
      `;
      scoreboardList.appendChild(li);
    }
  }

  // --- Skill Activation & Targeting ---
  function clearSkillSubUI() {
    skillTargetState = null;
    targetCancelBar.classList.add('hidden');
    skillSubpicker.classList.add('hidden');
    skillSubpicker.innerHTML = '';
  }

  function handleSkillSlotClick(skillId) {
    if (!gameState || isAnimating) return;
    const humanColor = gameState.humanColor;
    const skill = S.getSkill(skillId);
    const info = E.getValidSkillTargets(gameState, humanColor, skillId);
    if (!info.valid) {
      playTone(180, 0.14, 'sawtooth');
      return;
    }

    clearSkillSubUI();

    if (skill.targetType === 'none') {
      executeSkill(humanColor, skillId, {});
      return;
    }

    if (skill.targetType === 'dice_value') {
      skillSubpicker.classList.remove('hidden');
      skillSubpicker.innerHTML = `
        <div class="skill-subpicker-title">
          <span>${skill.icon} Escolha o número do dado:</span>
          <button type="button" class="btn btn-ghost btn-xs" id="close-subpicker">✕</button>
        </div>
        <div class="dice-choice-grid">
          ${info.values.map((v) => `<button type="button" class="dice-choice-btn" data-val="${v}">${v}</button>`).join('')}
        </div>
      `;
      skillSubpicker.querySelector('#close-subpicker').addEventListener('click', () => {
        clearSkillSubUI();
        renderSkillInventory();
      });
      skillSubpicker.querySelectorAll('.dice-choice-btn').forEach((b) => {
        b.addEventListener('click', () => {
          const val = Number(b.dataset.val);
          clearSkillSubUI();
          executeSkill(humanColor, skillId, { value: val });
        });
      });
      return;
    }

    if (skill.targetType === 'enemy_player') {
      skillSubpicker.classList.remove('hidden');
      skillSubpicker.innerHTML = `
        <div class="skill-subpicker-title">
          <span>${skill.icon} Escolha quem congelar:</span>
          <button type="button" class="btn btn-ghost btn-xs" id="close-subpicker">✕</button>
        </div>
        <div class="enemy-choice-list">
          ${info.opponents
            .map(
              (c) => `
              <button type="button" class="enemy-choice-btn" data-enemy="${c}">
                <span class="team-dot" style="background:${getColorHex(c)}"></span>
                ${E.COLOR_LABELS[c]}
              </button>`
            )
            .join('')}
        </div>
      `;
      skillSubpicker.querySelector('#close-subpicker').addEventListener('click', () => {
        clearSkillSubUI();
        renderSkillInventory();
      });
      skillSubpicker.querySelectorAll('.enemy-choice-btn').forEach((b) => {
        b.addEventListener('click', () => {
          const targetColor = b.dataset.enemy;
          clearSkillSubUI();
          executeSkill(humanColor, skillId, { targetColor });
        });
      });
      return;
    }

    if (skill.targetType === 'own_piece') {
      skillTargetState = { skillId, step: 'own_piece', validPieces: info.pieceIndices };
      targetPromptText.textContent = `${skill.icon} Selecione uma de suas peças destacadas`;
      targetCancelBar.classList.remove('hidden');
      renderSkillInventory();
      renderPieces([]);
      return;
    }

    if (skill.targetType === 'enemy_piece') {
      skillTargetState = { skillId, step: 'enemy_piece', validTargets: info.targets };
      targetPromptText.textContent = `${skill.icon} Selecione uma peça inimiga destacada`;
      targetCancelBar.classList.remove('hidden');
      renderSkillInventory();
      renderPieces([]);
      return;
    }

    if (skill.targetType === 'swap_pieces') {
      const ownSet = [...new Set(info.pairs.map((p) => p.pieceIndex))];
      skillTargetState = {
        skillId,
        step: 'swap_own',
        pairs: info.pairs,
        validOwnPieces: ownSet,
        selectedOwnPiece: null,
        validEnemies: []
      };
      targetPromptText.textContent = `${skill.icon} 1/2: Selecione sua peça para trocar`;
      targetCancelBar.classList.remove('hidden');
      renderSkillInventory();
      renderPieces([]);
    }
  }

  function handleSkillTargetPieceClick(color, pieceIndex) {
    if (!skillTargetState || !gameState) return;
    const humanColor = gameState.humanColor;
    const { skillId, step } = skillTargetState;

    if (step === 'own_piece') {
      clearSkillSubUI();
      executeSkill(humanColor, skillId, { pieceIndex });
      return;
    }

    if (step === 'enemy_piece') {
      clearSkillSubUI();
      executeSkill(humanColor, skillId, { targetColor: color, targetPieceIndex: pieceIndex });
      return;
    }

    if (step === 'swap_own') {
      const validEnemies = skillTargetState.pairs.filter((p) => p.pieceIndex === pieceIndex);
      skillTargetState.step = 'swap_enemy';
      skillTargetState.selectedOwnPiece = pieceIndex;
      skillTargetState.validEnemies = validEnemies;
      targetPromptText.textContent = '🔄 2/2: Agora selecione a peça inimiga';
      renderPieces([]);
      return;
    }

    if (step === 'swap_enemy') {
      const ownIdx = skillTargetState.selectedOwnPiece;
      clearSkillSubUI();
      executeSkill(humanColor, skillId, {
        pieceIndex: ownIdx,
        targetColor: color,
        targetPieceIndex: pieceIndex
      });
    }
  }

  function executeSkill(color, skillId, target, onDone) {
    const skill = S.getSkill(skillId);
    const outcome = E.useSkill(gameState, color, skillId, target);
    const label = `${E.COLOR_LABELS[color]} ${gameState.bots[color] ? '(BOT)' : '(Você)'}`;

    playSkillSound();
    addLog(`${skill.icon} ${label} usou ${skill.name}: ${outcome.effectSummary}`);
    statusText.textContent = `${skill.icon} ${outcome.effectSummary}`;

    // Particle burst on affected piece if applicable
    if (skillId === 'teleport' || skillId === 'instant_exit' || skillId === 'shield') {
      const [r, c] = E.getPieceCoords(color, target.pieceIndex, gameState.pieces[color][target.pieceIndex]);
      const pt = boardCoordToScreen(r, c);
      spawnBurst(pt.x, pt.y, [getColorHex(color), '#fde047'], 24);
    } else if (skillId === 'push_back' && target.targetColor) {
      const [r, c] = E.getPieceCoords(
        target.targetColor,
        target.targetPieceIndex,
        gameState.pieces[target.targetColor][target.targetPieceIndex]
      );
      const pt = boardCoordToScreen(r, c);
      spawnBurst(pt.x, pt.y, [getColorHex(target.targetColor), '#38bdf8'], 24);
    }

    if (outcome.captured.length > 0) {
      playCaptureSound();
      const capNames = outcome.captured.map((c) => E.COLOR_LABELS[c.color]).join(', ');
      addLog(`💥 ${label} capturou peça de ${capNames}!`);
    }
    if (outcome.finishedPiece) {
      playFinishSound();
      const pt = boardCoordToScreen(7, 7);
      spawnBurst(pt.x, pt.y, [getColorHex(color), '#f59e0b', '#ffffff'], 34);
      addLog(`⭐ ${label} colocou uma peça no centro!`);
    }

    if (awaitingMove && currentDice !== null) {
      validMovesCache = E.getValidMoves(gameState, color, currentDice);
    }

    renderSidebar();
    renderPieces(awaitingMove ? validMovesCache : []);

    if (outcome.winner) {
      handleVictory(outcome.winner);
      return;
    }

    const finishCallback = () => {
      if (awaitingMove && validMovesCache.length === 0) {
        awaitingMove = false;
        advanceToNextTurn();
        return;
      }
      if (onDone) onDone();
    };

    if (outcome.starLanded && outcome.skillAwarded) {
      showRouletteModal(color, outcome.skillAwarded, Boolean(gameState.bots[color]), finishCallback);
    } else {
      if (outcome.starLanded && outcome.inventoryFull) {
        addLog(`⭐ ${label} caiu na estrela, mas o inventário está cheio (3/3).`);
      }
      finishCallback();
    }
  }

  // --- Skill Roulette Modal ---
  function showRouletteModal(playerColor, awardedSkill, isBot, onComplete) {
    isAnimating = true;
    const allSkills = S.getAllSkills();
    const stripItems = [];
    const targetIndex = 22;

    for (let i = 0; i < 28; i++) {
      if (i === targetIndex) {
        stripItems.push(awardedSkill);
      } else {
        stripItems.push(allSkills[Math.floor(Math.random() * allSkills.length)]);
      }
    }

    rouletteSubtitle.textContent = `${E.COLOR_LABELS[playerColor]} ${isBot ? '(BOT)' : '(Você)'} caiu em uma Casa Estrela!`;
    rouletteResult.classList.add('hidden');
    rouletteCloseBtn.classList.add('hidden');
    rouletteStrip.style.transition = 'none';
    rouletteStrip.style.transform = 'translateX(0px)';

    rouletteStrip.innerHTML = stripItems
      .map(
        (sk, idx) => `
        <div class="roulette-item" data-idx="${idx}">
          <span class="roulette-item-icon">${sk.icon}</span>
          <span class="roulette-item-name">${sk.name}</span>
        </div>`
      )
      .join('');

    rouletteModal.classList.remove('hidden');

    const itemWidth = 118; // 110px + 8px horizontal margin
    const viewportWidth = rouletteStrip.parentElement.clientWidth || 440;
    const targetOffset = targetIndex * itemWidth + itemWidth / 2 - viewportWidth / 2;
    const durationMs = isBot ? 950 : 1650;

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        rouletteStrip.style.transition = `transform ${durationMs}ms cubic-bezier(0.12, 0.82, 0.18, 1)`;
        rouletteStrip.style.transform = `translateX(-${targetOffset}px)`;
      });
    });

    const tickCount = isBot ? 5 : 9;
    for (let t = 0; t < tickCount; t++) {
      playTone(400 + t * 25, 0.035, 'triangle', 0.04, (durationMs / 1000) * (t / tickCount) * 0.85);
    }

    let finished = false;
    const closeAndResume = () => {
      if (finished) return;
      finished = true;
      rouletteModal.classList.add('hidden');
      isAnimating = false;
      renderSidebar();
      if (onComplete) onComplete();
    };

    setTimeout(() => {
      const winnerCard = rouletteStrip.querySelector(`[data-idx="${targetIndex}"]`);
      if (winnerCard) winnerCard.classList.add('winner-item');

      rouletteResultIcon.textContent = awardedSkill.icon;
      rouletteResultName.textContent = awardedSkill.name;
      rouletteResultDesc.textContent = awardedSkill.description;
      rouletteResult.classList.remove('hidden');
      playRouletteWinSound();

      addLog(`🎁 ${E.COLOR_LABELS[playerColor]} ganhou a habilidade ${awardedSkill.icon} ${awardedSkill.name}!`);

      if (isBot) {
        setTimeout(closeAndResume, 850);
      } else {
        rouletteCloseBtn.classList.remove('hidden');
        rouletteCloseBtn.onclick = closeAndResume;
      }
    }, durationMs + 60);
  }

  // --- Turn & Dice Flow ---
  function advanceToNextTurn() {
    E.nextTurn(gameState);
    if (gameState.lastSkippedPlayers && gameState.lastSkippedPlayers.length > 0) {
      for (const skippedColor of gameState.lastSkippedPlayers) {
        addLog(`❄️ ${E.COLOR_LABELS[skippedColor]} estava congelado e perdeu a vez!`);
      }
      playTone(300, 0.15, 'sine', 0.06);
    }
    startTurn();
  }

  function startTurn() {
    if (!gameState || gameState.winner) return;
    awaitingMove = false;
    validMovesCache = [];
    currentDice = null;
    clearSkillSubUI();
    renderSidebar();
    renderPieces([]);

    const currentColor = gameState.activeColors[gameState.currentTurnIndex];
    if (gameState.bots[currentColor]) {
      diceBtn.disabled = true;
      statusText.textContent = `${E.COLOR_LABELS[currentColor]} (BOT) está pensando...`;
      setTimeout(runBotTurn, 600);
    } else {
      diceBtn.disabled = false;
      statusText.textContent = 'Sua vez! Role o dado ou use uma habilidade.';
    }
  }

  function rollDiceAnimated(color, callback) {
    isAnimating = true;
    diceBtn.disabled = true;
    clearSkillSubUI();
    renderSkillInventory();
    diceFace.classList.add('rolling');
    playTone(320, 0.08, 'triangle');

    let ticks = 0;
    const interval = setInterval(() => {
      const tempVal = Math.floor(Math.random() * 6) + 1;
      diceFace.setAttribute('data-value', String(tempVal));
      ticks++;
      if (ticks >= 7) {
        clearInterval(interval);
        diceFace.classList.remove('rolling');
        const rolled = E.rollDice(gameState, color);
        diceFace.setAttribute('data-value', String(rolled.value));
        isAnimating = false;
        callback(rolled.value, rolled.wasForced);
      }
    }, 55);
  }

  function handleDiceRoll() {
    if (isAnimating || awaitingMove || !gameState || gameState.winner) return;
    const currentColor = gameState.activeColors[gameState.currentTurnIndex];
    if (gameState.bots[currentColor]) return;

    rollDiceAnimated(currentColor, (val, wasForced) => processDiceResult(val, wasForced));
  }

  function runBotTurn() {
    if (!gameState || gameState.winner) return;
    const color = gameState.activeColors[gameState.currentTurnIndex];
    const botSkill = E.chooseBotSkill(gameState, color);

    if (botSkill) {
      executeSkill(color, botSkill.skillId, botSkill.target || {}, () => {
        if (!gameState || gameState.winner) return;
        setTimeout(() => {
          rollDiceAnimated(color, (val, wasForced) => processDiceResult(val, wasForced));
        }, 550);
      });
    } else {
      rollDiceAnimated(color, (val, wasForced) => processDiceResult(val, wasForced));
    }
  }

  function processDiceResult(val, wasForced) {
    currentDice = val;
    const color = gameState.activeColors[gameState.currentTurnIndex];
    const label = `${E.COLOR_LABELS[color]} ${gameState.bots[color] ? '(BOT)' : '(Você)'}`;

    if (val === 6) {
      gameState.consecutiveSixes++;
      if (gameState.consecutiveSixes >= 3) {
        addLog(`${label} tirou três 6 seguidos e perdeu a vez.`);
        statusText.textContent = 'Três 6 seguidos! Passou a vez.';
        playTone(180, 0.2, 'sawtooth');
        setTimeout(() => {
          advanceToNextTurn();
        }, 850);
        return;
      }
    } else {
      gameState.consecutiveSixes = 0;
    }

    const validMoves = E.getValidMoves(gameState, color, val);
    validMovesCache = validMoves;
    addLog(`${label} tirou ${val}${wasForced ? ' (🎯 Dado Viciado)' : ''}.`);

    if (validMoves.length === 0) {
      statusText.textContent = `${label} tirou ${val} — sem jogadas possíveis.`;
      playTone(220, 0.14, 'sine');
      setTimeout(() => {
        advanceToNextTurn();
      }, 850);
      return;
    }

    if (gameState.bots[color]) {
      statusText.textContent = `${label} tirou ${val} e vai mover...`;
      setTimeout(() => {
        const chosen = E.chooseBotMove(gameState, color, val);
        executeMove(color, chosen, val);
      }, 480);
    } else {
      awaitingMove = true;
      statusText.textContent = `Você tirou ${val}! Clique em uma peça destacada.`;
      renderSidebar();
      renderPieces(validMoves);
    }
  }

  function handleHumanPieceClick(pieceIndex) {
    if (!awaitingMove || isAnimating) return;
    const color = gameState.activeColors[gameState.currentTurnIndex];
    executeMove(color, pieceIndex, currentDice);
  }

  function executeMove(color, pieceIndex, dice) {
    awaitingMove = false;
    validMovesCache = [];
    clearSkillSubUI();

    const outcome = E.applyMove(gameState, color, pieceIndex, dice);
    const label = `${E.COLOR_LABELS[color]} ${gameState.bots[color] ? '(BOT)' : '(Você)'}`;

    playMoveSound();

    if (outcome.captured.length > 0) {
      playCaptureSound();
      const [r, c] = E.getPieceCoords(color, pieceIndex, outcome.toPos);
      const pt = boardCoordToScreen(r, c);
      spawnBurst(pt.x, pt.y, [getColorHex(color), getColorHex(outcome.captured[0].color), '#ffffff'], 32);
      const capNames = outcome.captured.map((x) => E.COLOR_LABELS[x.color]).join(', ');
      addLog(`💥 ${label} capturou peça de ${capNames}!`);
    }

    if (outcome.shieldBlocked && outcome.shieldBlocked.length > 0) {
      addLog(`🛡️ Escudo bloqueou a captura de ${E.COLOR_LABELS[outcome.shieldBlocked[0].color]}!`);
    }

    if (outcome.finishedPiece) {
      playFinishSound();
      const pt = boardCoordToScreen(7, 7);
      spawnBurst(pt.x, pt.y, [getColorHex(color), '#f59e0b', '#ffffff'], 36);
      addLog(`⭐ ${label} colocou uma peça no centro!`);
    }

    renderSidebar();
    renderPieces([]);

    if (outcome.winner) {
      handleVictory(outcome.winner);
      return;
    }

    const proceedTurn = () => {
      setTimeout(() => {
        if (outcome.bonusTurn) {
          statusText.textContent = `${label} ganhou uma jogada bônus!`;
          startTurn();
        } else {
          advanceToNextTurn();
        }
      }, 420);
    };

    if (outcome.starLanded && outcome.skillAwarded) {
      showRouletteModal(color, outcome.skillAwarded, Boolean(gameState.bots[color]), proceedTurn);
    } else {
      if (outcome.starLanded && outcome.inventoryFull) {
        addLog(`⭐ ${label} caiu na estrela, mas o inventário está cheio (3/3).`);
      }
      proceedTurn();
    }
  }

  function handleVictory(winnerColor) {
    playVictorySound();
    spawnVictoryConfetti();
    diceBtn.disabled = true;

    winTitle.textContent = `${E.COLOR_LABELS[winnerColor]} venceu!`;
    winSubtitle.textContent = gameState.bots[winnerColor]
      ? 'O BOT levou todas as 4 peças ao centro primeiro.'
      : 'Parabéns! Você levou todas as 4 peças ao centro primeiro!';

    const stats = E.getMatchStats(gameState);
    const rows = gameState.activeColors
      .map((c) => {
        const st = stats[c];
        const crown = c === winnerColor ? '👑 ' : '';
        return `
          <tr>
            <td>
              <span class="team-dot" style="background:${getColorHex(c)};width:10px;height:10px;vertical-align:middle;margin-right:4px;"></span>
              ${crown}${st.label} ${st.isBot ? '(BOT)' : '(Você)'}
            </td>
            <td>${st.finishedCount}/4</td>
            <td>${st.captures}</td>
            <td>${st.skillsUsed}</td>
            <td>${st.rolls}</td>
          </tr>
        `;
      })
      .join('');

    winStatsSummary.innerHTML = `
      <div class="stats-meta">Total de turnos jogados: <strong>${gameState.turnCount || 1}</strong></div>
      <table class="stats-table">
        <thead>
          <tr>
            <th>Jogador</th>
            <th>Centro</th>
            <th>Capturas</th>
            <th>Skills</th>
            <th>Dados</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;

    winModal.classList.remove('hidden');
  }

  function startNewGame() {
    clearSkillSubUI();
    gameState = E.createGame({
      humanColor: selectedSetupColor,
      botCount: selectedBotCount
    });
    eventLog.innerHTML = '';
    addLog(`Partida iniciada: Você (${E.COLOR_LABELS[selectedSetupColor]}) vs ${selectedBotCount} BOT(s).`);
    setupModal.classList.add('hidden');
    winModal.classList.add('hidden');
    rouletteModal.classList.add('hidden');
    diceFace.setAttribute('data-value', '1');
    startTurn();
  }

  // --- Event Listeners ---
  diceBtn.addEventListener('click', handleDiceRoll);

  cancelSkillBtn.addEventListener('click', () => {
    clearSkillSubUI();
    renderSkillInventory();
    renderPieces(awaitingMove ? validMovesCache : []);
  });

  document.addEventListener('keydown', (e) => {
    if (
      e.code === 'Space' &&
      setupModal.classList.contains('hidden') &&
      winModal.classList.contains('hidden') &&
      rouletteModal.classList.contains('hidden')
    ) {
      e.preventDefault();
      handleDiceRoll();
    }
  });

  document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setTheme(btn.dataset.themeChoice);
    });
  });

  document.getElementById('color-picker').addEventListener('click', (e) => {
    const btn = e.target.closest('.color-option');
    if (!btn) return;
    document.querySelectorAll('.color-option').forEach((b) => b.classList.remove('selected'));
    btn.classList.add('selected');
    selectedSetupColor = btn.dataset.color;
  });

  document.getElementById('bot-picker').addEventListener('click', (e) => {
    const btn = e.target.closest('.bot-option');
    if (!btn) return;
    document.querySelectorAll('.bot-option').forEach((b) => b.classList.remove('selected'));
    btn.classList.add('selected');
    selectedBotCount = Number(btn.dataset.bots);
  });

  document.getElementById('start-game-btn').addEventListener('click', startNewGame);
  document.getElementById('new-game-btn').addEventListener('click', () => setupModal.classList.remove('hidden'));
  document.getElementById('play-again-btn').addEventListener('click', () => {
    winModal.classList.add('hidden');
    setupModal.classList.remove('hidden');
  });

  soundToggle.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    soundToggle.textContent = soundEnabled ? '🔊 Som: Ligado' : '🔇 Som: Desligado';
  });

  window.addEventListener('resize', resizeFxCanvas);

  // Initialize
  resizeFxCanvas();
  try {
    const savedTheme = localStorage.getItem('ludo_theme');
    if (savedTheme && THEME_COLOR_HEX[savedTheme]) {
      currentTheme = savedTheme;
    }
  } catch (_) {}
  setTheme(currentTheme);
})();
