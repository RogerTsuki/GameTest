/**
 * 《街市買餸消消樂》主遊戲控制器
 * 負責畫面切換、雙模式流程（買餸清單關卡 / 限時搶購）、拖曳與點擊交換、特效渲染與存檔
 */

(() => {
  const Config = window.MarketConfig;
  const Sound = window.MarketSound;
  const Board = window.MarketBoard;
  const { BOARD_SIZE, LEVELS, TIMED_MODE, SCORE_RULES, STORAGE_KEY } = Config;

  // ==================== DOM 參照 ====================
  const screens = {
    home: document.getElementById('screen-home'),
    levels: document.getElementById('screen-levels'),
    game: document.getElementById('screen-game'),
  };

  const els = {
    homeLevelProgress: document.getElementById('home-level-progress'),
    homeTimedBest: document.getElementById('home-timed-best'),
    levelsGrid: document.getElementById('levels-grid'),
    levelsTotalStars: document.getElementById('levels-total-stars'),

    hudModeTitle: document.getElementById('hud-mode-title'),
    hudModeSubtitle: document.getElementById('hud-mode-subtitle'),
    hudCounterBox: document.getElementById('hud-counter-box'),
    hudCounterLabel: document.getElementById('hud-counter-label'),
    hudCounterValue: document.getElementById('hud-counter-value'),
    hudTargetsWrap: document.getElementById('hud-targets-wrap'),
    hudTimerWrap: document.getElementById('hud-timer-wrap'),
    hudTimerFill: document.getElementById('hud-timer-fill'),
    hudComboBadge: document.getElementById('hud-combo-badge'),
    hudTimedBestInline: document.getElementById('hud-timed-best-inline'),
    hudScoreValue: document.getElementById('hud-score-value'),
    hudStarsRow: document.getElementById('hud-stars-row'),

    board: document.getElementById('game-board'),
    fxLayer: document.getElementById('fx-layer'),
    boardToast: document.getElementById('board-toast'),

    modalResult: document.getElementById('modal-result'),
    resultBadge: document.getElementById('result-badge'),
    resultTitle: document.getElementById('result-title'),
    resultSubtitle: document.getElementById('result-subtitle'),
    resultStars: document.getElementById('result-stars'),
    resultScore: document.getElementById('result-score'),
    resultExtraLabel: document.getElementById('result-extra-label'),
    resultExtraValue: document.getElementById('result-extra-value'),
    btnResultPrimary: document.getElementById('btn-result-primary'),
    btnResultSecondary: document.getElementById('btn-result-secondary'),

    modalGuide: document.getElementById('modal-guide'),
    btnHomeSound: document.getElementById('btn-home-sound'),
    btnGameSound: document.getElementById('btn-game-sound'),
    btnHomeBgm: document.getElementById('btn-home-bgm'),
    btnGameBgm: document.getElementById('btn-game-bgm'),
  };

  function syncSoundButtons() {
    const muted = Sound.isMuted();
    if (els.btnHomeSound) {
      els.btnHomeSound.textContent = muted ? '🔇 音效：關' : '🔊 音效：開';
    }
    if (els.btnGameSound) {
      els.btnGameSound.textContent = muted ? '🔇' : '🔊';
      els.btnGameSound.title = muted ? '開啟音效' : '靜音';
    }

    const bgmMuted = Sound.isBgmMuted();
    if (els.btnHomeBgm) {
      els.btnHomeBgm.textContent = bgmMuted ? '🎵 音樂：關' : '🎵 音樂：開';
    }
    if (els.btnGameBgm) {
      els.btnGameBgm.textContent = bgmMuted ? '🚫' : '🎵';
      els.btnGameBgm.title = bgmMuted ? '開啟背景音樂' : '關閉背景音樂';
    }
  }

  // ==================== 存檔讀寫 ====================
  function loadSave() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          unlockedLevel: Math.max(1, Number(parsed.unlockedLevel) || 1),
          levelStars: parsed.levelStars && typeof parsed.levelStars === 'object' ? parsed.levelStars : {},
          levelBestScores: parsed.levelBestScores && typeof parsed.levelBestScores === 'object' ? parsed.levelBestScores : {},
          timedBestScore: Math.max(0, Number(parsed.timedBestScore) || 0),
        };
      }
    } catch {
      // 忽略瀏覽器無痕或禁用 storage 的情況
    }
    return {
      unlockedLevel: 1,
      levelStars: {},
      levelBestScores: {},
      timedBestScore: 0,
    };
  }

  function persistSave(save) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    } catch {
      // 忽略寫入失敗
    }
  }

  let saveData = loadSave();

  // ==================== 遊戲狀態 ====================
  let state = {
    sessionId: 0,
    mode: 'levels', // 'levels' | 'timed'
    levelConfig: null,
    activeItemIds: [],
    grid: [],
    tileEls: new Map(), // uid -> HTMLElement
    selected: null,
    isBusy: false,
    isEnded: false,
    score: 0,
    movesLeft: 0,
    targetsRemaining: {}, // itemId -> number
    timeLeft: 0,
    timerInterval: null,
    hintTimeout: null,
    hintPair: null,
    dragStart: null,
    toastTimer: null,
  };

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  // ==================== 畫面切換 ====================
  function showScreen(name) {
    Object.entries(screens).forEach(([key, el]) => {
      el.classList.toggle('screen--active', key === name);
    });
    if (name === 'home') {
      refreshHomeStats();
    } else if (name === 'levels') {
      renderLevelSelect();
    }
  }

  function refreshHomeStats() {
    const completedCount = Object.keys(saveData.levelStars).length;
    els.homeLevelProgress.textContent = `已通關 ${completedCount} / ${LEVELS.length} 關`;
    els.homeTimedBest.textContent = `最高紀錄：${saveData.timedBestScore.toLocaleString()} 分`;
  }

  function renderLevelSelect() {
    const totalStars = Object.values(saveData.levelStars).reduce((acc, s) => acc + s, 0);
    els.levelsTotalStars.textContent = `★ ${totalStars} / ${LEVELS.length * 3}`;

    els.levelsGrid.innerHTML = '';
    LEVELS.forEach((lvl) => {
      const unlocked = lvl.id <= saveData.unlockedLevel;
      const earnedStars = saveData.levelStars[lvl.id] || 0;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'level-tile';
      btn.disabled = !unlocked;

      const targetsHtml = lvl.targets
        .map((t) => {
          const item = Config.getItemById(t.itemId);
          return `<img src="${item.img}" alt="${item.name}" title="${item.name} × ${t.count}" />`;
        })
        .join('');

      const starsHtml = [1, 2, 3]
        .map((n) => `<span class="${n <= earnedStars ? 'filled' : ''}">★</span>`)
        .join('');

      btn.innerHTML = `
        <span class="level-tile__num">第 ${lvl.id} 關</span>
        <span class="level-tile__title">${unlocked ? lvl.title : '尚未解鎖'}</span>
        <div class="level-tile__targets">${targetsHtml}</div>
        <div class="level-tile__stars">${starsHtml}</div>
      `;

      if (unlocked) {
        btn.addEventListener('click', () => {
          Sound.playSelect();
          startLevelMode(lvl.id);
        });
      }

      els.levelsGrid.appendChild(btn);
    });
  }

  // ==================== 啟動遊戲 ====================
  function clearTimers() {
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
    }
    if (state.hintTimeout) {
      clearTimeout(state.hintTimeout);
      state.hintTimeout = null;
    }
    if (state.toastTimer) {
      clearTimeout(state.toastTimer);
      state.toastTimer = null;
    }
  }

  function startLevelMode(levelId) {
    const lvl = LEVELS.find((item) => item.id === levelId) || LEVELS[0];
    clearTimers();
    els.modalResult.classList.add('hidden');

    const targetsRemaining = {};
    lvl.targets.forEach((t) => {
      targetsRemaining[t.itemId] = t.count;
    });
    const activeItemIds = Config.getActiveItemIds(
      lvl.itemCount,
      lvl.targets.map((t) => t.itemId)
    );

    state = {
      ...state,
      sessionId: state.sessionId + 1,
      mode: 'levels',
      levelConfig: lvl,
      activeItemIds,
      grid: Board.createBoard(activeItemIds),
      tileEls: new Map(),
      selected: null,
      isBusy: false,
      isEnded: false,
      score: 0,
      movesLeft: lvl.moves,
      targetsRemaining,
      timeLeft: 0,
      hintPair: null,
      dragStart: null,
    };

    showScreen('game');
    setupGameHud();
    renderBoardInitial();
    scheduleIdleHint();
  }

  function startTimedMode() {
    clearTimers();
    els.modalResult.classList.add('hidden');

    const activeItemIds = Config.getActiveItemIds(TIMED_MODE.itemCount);

    state = {
      ...state,
      sessionId: state.sessionId + 1,
      mode: 'timed',
      levelConfig: null,
      activeItemIds,
      grid: Board.createBoard(activeItemIds),
      tileEls: new Map(),
      selected: null,
      isBusy: false,
      isEnded: false,
      score: 0,
      movesLeft: 0,
      targetsRemaining: {},
      timeLeft: TIMED_MODE.durationSeconds,
      hintPair: null,
      dragStart: null,
    };

    showScreen('game');
    setupGameHud();
    renderBoardInitial();
    startCountdownTimer();
    scheduleIdleHint();
  }

  function startCountdownTimer() {
    const currentSession = state.sessionId;
    state.timerInterval = setInterval(() => {
      if (state.sessionId !== currentSession || state.isEnded) {
        clearInterval(state.timerInterval);
        state.timerInterval = null;
        return;
      }
      state.timeLeft = Math.max(0, state.timeLeft - 1);
      updateHudDynamic();

      if (state.timeLeft > 0 && state.timeLeft <= 5) {
        Sound.playTick(state.timeLeft <= 3);
      }

      if (state.timeLeft <= 0) {
        clearInterval(state.timerInterval);
        state.timerInterval = null;
        if (!state.isBusy) {
          finishTimedGame();
        }
      }
    }, 1000);
  }

  // ==================== HUD 更新 ====================
  function setupGameHud() {
    els.hudCounterBox.classList.remove('hud-card--danger');
    els.boardToast.classList.add('hidden');

    if (state.mode === 'levels') {
      const lvl = state.levelConfig;
      els.hudModeTitle.textContent = `第 ${lvl.id} 關・${lvl.title}`;
      els.hudModeSubtitle.textContent = lvl.subtitle;
      els.hudCounterLabel.textContent = '剩餘步數';
      els.hudTargetsWrap.classList.remove('hidden');
      els.hudTimerWrap.classList.add('hidden');
      els.hudStarsRow.classList.remove('hidden');
      renderTargetChips();
    } else {
      els.hudModeTitle.textContent = '限時搶購 60 秒';
      els.hudModeSubtitle.textContent = '瘋狂連消衝高分，善用特殊道具拿倍率加成！';
      els.hudCounterLabel.textContent = '剩餘秒數';
      els.hudTargetsWrap.classList.add('hidden');
      els.hudTimerWrap.classList.remove('hidden');
      els.hudStarsRow.classList.add('hidden');
      els.hudComboBadge.textContent = '連擊 x1';
      els.hudTimedBestInline.textContent = saveData.timedBestScore.toLocaleString();
    }

    updateHudDynamic();
  }

  function renderTargetChips() {
    els.hudTargetsWrap.innerHTML = '';
    state.levelConfig.targets.forEach((t) => {
      const item = Config.getItemById(t.itemId);
      const remain = state.targetsRemaining[t.itemId] ?? 0;
      const chip = document.createElement('div');
      chip.className = `target-chip ${remain <= 0 ? 'target-chip--done' : ''}`;
      chip.dataset.itemId = t.itemId;
      chip.innerHTML = `
        <img src="${item.img}" alt="${item.name}" />
        <span class="target-chip__count">${remain <= 0 ? '✓' : remain}</span>
      `;
      els.hudTargetsWrap.appendChild(chip);
    });
  }

  function updateTargetChips(bumpedIds = new Set()) {
    if (state.mode !== 'levels') return;
    els.hudTargetsWrap.querySelectorAll('.target-chip').forEach((chip) => {
      const id = chip.dataset.itemId;
      const remain = state.targetsRemaining[id] ?? 0;
      const countEl = chip.querySelector('.target-chip__count');
      countEl.textContent = remain <= 0 ? '✓' : String(remain);
      chip.classList.toggle('target-chip--done', remain <= 0);

      if (bumpedIds.has(id)) {
        chip.classList.remove('target-chip--bump');
        void chip.offsetWidth;
        chip.classList.add('target-chip--bump');
      }
    });
  }

  function computeEarnedStars(score, starScores) {
    let stars = 0;
    for (const threshold of starScores) {
      if (score >= threshold) stars++;
    }
    return stars;
  }

  function updateHudDynamic(combo = 1) {
    els.hudScoreValue.textContent = state.score.toLocaleString();

    if (state.mode === 'levels') {
      els.hudCounterValue.textContent = String(state.movesLeft);
      els.hudCounterBox.classList.toggle('hud-card--danger', state.movesLeft <= 5 && state.movesLeft > 0);

      const earned = computeEarnedStars(state.score, state.levelConfig.starScores);
      els.hudStarsRow.querySelectorAll('.star-dot').forEach((dot, idx) => {
        dot.classList.toggle('star-dot--earned', idx < earned);
      });
    } else {
      els.hudCounterValue.textContent = String(state.timeLeft);
      els.hudCounterBox.classList.toggle('hud-card--danger', state.timeLeft <= 10 && state.timeLeft > 0);

      const pct = Math.max(0, Math.min(100, (state.timeLeft / TIMED_MODE.durationSeconds) * 100));
      els.hudTimerFill.style.width = `${pct}%`;
      els.hudTimerFill.classList.toggle('timer-fill--low', state.timeLeft <= 10);
      els.hudComboBadge.textContent = `連擊 x${combo}`;
    }
  }

  // ==================== 棋盤幾何與 DOM 渲染 ====================
  function getBoardMetrics() {
    const pad = 6;
    const innerSize = els.board.clientWidth - pad * 2;
    const cellSize = innerSize / BOARD_SIZE;
    return { pad, cellSize, innerSize };
  }

  function positionElementAtCell(el, r, c, metrics = getBoardMetrics()) {
    const x = metrics.pad + c * metrics.cellSize;
    const y = metrics.pad + r * metrics.cellSize;
    el.style.width = `${metrics.cellSize}px`;
    el.style.height = `${metrics.cellSize}px`;
    el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  }

  function createTileElement(tile) {
    const el = document.createElement('div');
    el.className = 'tile';
    el.dataset.uid = String(tile.uid);

    const card = document.createElement('div');
    card.className = 'tile__card';

    const img = document.createElement('img');
    img.className = 'tile__img';
    img.draggable = false;

    updateTileVisual(el, card, img, tile);

    card.appendChild(img);
    el.appendChild(card);

    el.addEventListener('pointerdown', handleTilePointerDown);
    return el;
  }

  function updateTileVisual(el, card, img, tile) {
    el.classList.remove(
      'tile--special',
      'tile--special-row_cleaver',
      'tile--special-col_cleaver',
      'tile--special-basket_bomb',
      'tile--special-super_bag'
    );

    const existingBadge = card.querySelector('.tile__special-badge');
    if (existingBadge) existingBadge.remove();

    if (tile.special) {
      el.classList.add('tile--special', `tile--special-${tile.special}`);
      let specInfo = Config.SPECIALS.ROW_CLEAVER;
      if (tile.special === 'col_cleaver') specInfo = Config.SPECIALS.COL_CLEAVER;
      if (tile.special === 'basket_bomb') specInfo = Config.SPECIALS.BASKET_BOMB;
      if (tile.special === 'super_bag') specInfo = Config.SPECIALS.SUPER_BAG;

      img.src = specInfo.img;
      img.alt = specInfo.name;

      const badge = document.createElement('span');
      badge.className = 'tile__special-badge';
      badge.textContent = specInfo.badge;
      card.appendChild(badge);
    } else {
      const item = Config.getItemById(tile.type);
      img.src = item.img;
      img.alt = item.name;
      card.style.borderColor = item.borderTint;
    }
  }

  function renderBoardInitial() {
    els.board.innerHTML = '';
    els.fxLayer.innerHTML = '';
    state.tileEls.clear();

    const metrics = getBoardMetrics();

    // 鋪設棋盤格底紋
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const bg = document.createElement('div');
        bg.className = `board-cell-bg ${(r + c) % 2 === 0 ? 'board-cell-bg--alt' : ''}`;
        bg.style.left = `${metrics.pad + c * metrics.cellSize + 3}px`;
        bg.style.top = `${metrics.pad + r * metrics.cellSize + 3}px`;
        bg.style.width = `${metrics.cellSize - 6}px`;
        bg.style.height = `${metrics.cellSize - 6}px`;
        els.board.appendChild(bg);
      }
    }

    // 建立 64 個食材方塊
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const tile = state.grid[r][c];
        const el = createTileElement(tile);
        positionElementAtCell(el, r, c, metrics);
        els.board.appendChild(el);
        state.tileEls.set(tile.uid, el);
      }
    }
  }

  function syncAllTilePositions() {
    if (!screens.game.classList.contains('screen--active')) return;
    const metrics = getBoardMetrics();

    // 更新底紋格位
    const bgCells = els.board.querySelectorAll('.board-cell-bg');
    let idx = 0;
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const bg = bgCells[idx++];
        if (bg) {
          bg.style.left = `${metrics.pad + c * metrics.cellSize + 3}px`;
          bg.style.top = `${metrics.pad + r * metrics.cellSize + 3}px`;
          bg.style.width = `${metrics.cellSize - 6}px`;
          bg.style.height = `${metrics.cellSize - 6}px`;
        }
      }
    }

    // 更新方塊座標
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const tile = state.grid[r]?.[c];
        if (!tile) continue;
        const el = state.tileEls.get(tile.uid);
        if (el) {
          positionElementAtCell(el, r, c, metrics);
        }
      }
    }
  }

  function findCellByUid(uid) {
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (state.grid[r][c]?.uid === uid) {
          return { r, c };
        }
      }
    }
    return null;
  }

  // ==================== 互動控制（點擊 + 滑動拖曳） ====================
  function clearSelection() {
    if (state.selected) {
      const tile = state.grid[state.selected.r]?.[state.selected.c];
      if (tile) {
        const el = state.tileEls.get(tile.uid);
        if (el) el.classList.remove('tile--selected');
      }
      state.selected = null;
    }
  }

  function setSelection(pos) {
    clearSelection();
    state.selected = pos;
    const tile = state.grid[pos.r]?.[pos.c];
    if (tile) {
      const el = state.tileEls.get(tile.uid);
      if (el) el.classList.add('tile--selected');
    }
  }

  function clearHint() {
    if (state.hintTimeout) {
      clearTimeout(state.hintTimeout);
      state.hintTimeout = null;
    }
    els.board.querySelectorAll('.tile--hint').forEach((el) => el.classList.remove('tile--hint'));
    state.hintPair = null;
  }

  function scheduleIdleHint() {
    clearHint();
    if (state.isEnded) return;
    const currentSession = state.sessionId;
    state.hintTimeout = setTimeout(() => {
      if (state.sessionId !== currentSession || state.isBusy || state.isEnded) return;
      showHint();
    }, 5000);
  }

  function showHint() {
    clearHint();
    if (state.isBusy || state.isEnded) return;
    const move = Board.findValidMove(state.grid);
    if (!move) return;
    state.hintPair = move;
    const tileA = state.grid[move.a.r]?.[move.a.c];
    const tileB = state.grid[move.b.r]?.[move.b.c];
    if (tileA) state.tileEls.get(tileA.uid)?.classList.add('tile--hint');
    if (tileB) state.tileEls.get(tileB.uid)?.classList.add('tile--hint');
  }

  function handleTilePointerDown(event) {
    if (state.isBusy || state.isEnded) return;
    const tileEl = event.currentTarget;
    const uid = Number(tileEl.dataset.uid);
    const pos = findCellByUid(uid);
    if (!pos) return;

    state.dragStart = {
      pos,
      x: event.clientX,
      y: event.clientY,
      swapped: false,
    };
  }

  window.addEventListener('pointermove', (event) => {
    if (!state.dragStart || state.dragStart.swapped || state.isBusy || state.isEnded) return;
    const dx = event.clientX - state.dragStart.x;
    const dy = event.clientY - state.dragStart.y;
    const threshold = 22;

    if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;

    let dr = 0;
    let dc = 0;
    if (Math.abs(dx) > Math.abs(dy)) {
      dc = dx > 0 ? 1 : -1;
    } else {
      dr = dy > 0 ? 1 : -1;
    }

    const from = state.dragStart.pos;
    const to = { r: from.r + dr, c: from.c + dc };
    state.dragStart.swapped = true;

    if (Board.inBounds(to.r, to.c)) {
      clearSelection();
      attemptSwap(from, to);
    }
  });

  window.addEventListener('pointerup', () => {
    if (!state.dragStart) return;
    const { pos, swapped } = state.dragStart;
    state.dragStart = null;

    if (swapped || state.isBusy || state.isEnded) return;

    if (!state.selected) {
      Sound.playSelect();
      setSelection(pos);
      return;
    }

    if (state.selected.r === pos.r && state.selected.c === pos.c) {
      Sound.playSelect();
      clearSelection();
      return;
    }

    if (Board.isAdjacent(state.selected, pos)) {
      const first = state.selected;
      clearSelection();
      attemptSwap(first, pos);
    } else {
      Sound.playSelect();
      setSelection(pos);
    }
  });

  // ==================== 特效系統 ====================
  function spawnRowBeam(r) {
    const beam = document.createElement('div');
    beam.className = 'fx-beam-row';
    beam.style.top = `${((r + 0.5) / BOARD_SIZE) * 100}%`;
    els.fxLayer.appendChild(beam);
    setTimeout(() => beam.remove(), 400);
  }

  function spawnColBeam(c) {
    const beam = document.createElement('div');
    beam.className = 'fx-beam-col';
    beam.style.left = `${((c + 0.5) / BOARD_SIZE) * 100}%`;
    els.fxLayer.appendChild(beam);
    setTimeout(() => beam.remove(), 400);
  }

  function spawnBombWave(r, c) {
    const wave = document.createElement('div');
    wave.className = 'fx-shockwave';
    wave.style.left = `${((c + 0.5) / BOARD_SIZE) * 100}%`;
    wave.style.top = `${((r + 0.5) / BOARD_SIZE) * 100}%`;
    els.fxLayer.appendChild(wave);
    setTimeout(() => wave.remove(), 460);
  }

  function spawnParticlesAtCell(r, c, color) {
    const cx = ((c + 0.5) / BOARD_SIZE) * 100;
    const cy = ((r + 0.5) / BOARD_SIZE) * 100;

    for (let i = 0; i < 5; i++) {
      const p = document.createElement('div');
      p.className = 'fx-particle';
      p.style.left = `${cx}%`;
      p.style.top = `${cy}%`;
      p.style.background = color;
      const angle = (Math.PI * 2 * i) / 5 + Math.random() * 0.5;
      const dist = 24 + Math.random() * 26;
      p.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
      p.style.setProperty('--dy', `${Math.sin(angle) * dist}px`);
      els.fxLayer.appendChild(p);
      setTimeout(() => p.remove(), 500);
    }
  }

  function spawnFloatText(r, c, text, isCombo = false) {
    const el = document.createElement('div');
    el.className = `fx-float-text ${isCombo ? 'fx-float-text--combo' : ''}`;
    el.textContent = text;
    el.style.left = `${Math.min(84, Math.max(16, ((c + 0.5) / BOARD_SIZE) * 100))}%`;
    el.style.top = `${Math.min(86, Math.max(14, ((r + 0.5) / BOARD_SIZE) * 100))}%`;
    els.fxLayer.appendChild(el);
    setTimeout(() => el.remove(), 880);
  }

  function playEffects(effects) {
    effects.forEach((fx) => {
      if (fx.kind === 'row_beam') spawnRowBeam(fx.r);
      if (fx.kind === 'col_beam') spawnColBeam(fx.c);
      if (fx.kind === 'bomb_wave') spawnBombWave(fx.r, fx.c);
    });
  }

  function showBoardToast(message, duration = 1200) {
    els.boardToast.textContent = message;
    els.boardToast.classList.remove('hidden');
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      els.boardToast.classList.add('hidden');
    }, duration);
  }

  // ==================== 核心交換與連鎖消除循環 ====================
  async function attemptSwap(a, b) {
    if (state.isBusy || state.isEnded) return;
    const session = state.sessionId;
    state.isBusy = true;
    clearHint();

    // 執行交換並播放平移動畫
    Sound.playSwap();
    Board.swapInGrid(state.grid, a, b);
    syncAllTilePositions();
    await sleep(210);
    if (state.sessionId !== session) return;

    // 1. 檢查是否為特殊道具直接互換組合
    const specialSwap = Board.resolveSpecialSwap(state.grid, a, b);
    if (specialSwap) {
      Sound.playSuperBag();
      if (state.mode === 'levels') {
        state.movesLeft = Math.max(0, state.movesLeft - 1);
      }

      const expanded = Board.expandSpecialTriggers(
        state.grid,
        specialSwap.removeKeys,
        new Set([Board.keyOf(a.r, a.c), Board.keyOf(b.r, b.c)])
      );

      await processRemovalWave(
        expanded.removeKeys,
        [],
        [...specialSwap.effects, ...expanded.effects],
        1,
        specialSwap.label,
        b,
        true
      );
      if (state.sessionId !== session) return;

      await runCascadeLoop(session, 2);
      if (state.sessionId !== session) return;

      await finalizeTurn(session);
      return;
    }

    // 2. 檢查一般 3 連以上匹配
    const matchInfo = Board.findMatches(state.grid, [b, a]);
    if (matchInfo.matchedKeys.size === 0) {
      // 無效交換：彈回原位
      Sound.playInvalid();
      Board.swapInGrid(state.grid, a, b);
      syncAllTilePositions();
      await sleep(200);
      if (state.sessionId !== session) return;
      state.isBusy = false;
      scheduleIdleHint();
      return;
    }

    if (state.mode === 'levels') {
      state.movesLeft = Math.max(0, state.movesLeft - 1);
    }

    const expanded = Board.expandSpecialTriggers(state.grid, matchInfo.matchedKeys);
    await processRemovalWave(
      expanded.removeKeys,
      matchInfo.specialsToCreate,
      expanded.effects,
      1,
      '',
      b,
      expanded.specialTriggerCount > 0
    );
    if (state.sessionId !== session) return;

    await runCascadeLoop(session, 2);
    if (state.sessionId !== session) return;

    await finalizeTurn(session);
  }

  async function runCascadeLoop(session, startingCombo) {
    let combo = startingCombo;

    while (true) {
      const matchInfo = Board.findMatches(state.grid);
      if (matchInfo.matchedKeys.size === 0) break;

      const expanded = Board.expandSpecialTriggers(state.grid, matchInfo.matchedKeys);
      const firstKey = Array.from(expanded.removeKeys)[0];
      const anchor = Board.parseKey(firstKey);

      await processRemovalWave(
        expanded.removeKeys,
        matchInfo.specialsToCreate,
        expanded.effects,
        combo,
        '',
        anchor,
        expanded.specialTriggerCount > 0
      );
      if (state.sessionId !== session) return;

      combo++;
    }
  }

  async function processRemovalWave(
    removeKeys,
    specialsToCreate,
    effects,
    combo,
    specialLabel,
    anchorPos,
    hadSpecialTrigger
  ) {
    const session = state.sessionId;
    playEffects(effects);

    // 播放本波可愛消除與金錢音效
    const hasBeam = effects.some((fx) => fx.kind === 'row_beam' || fx.kind === 'col_beam');
    const hasBomb = effects.some((fx) => fx.kind === 'bomb_wave');

    // 標記消除動畫與粒子
    const bumpedTargets = new Set();
    const removedDomEls = [];

    removeKeys.forEach((k) => {
      const { r, c } = Board.parseKey(k);
      const tile = state.grid[r]?.[c];
      if (!tile) return;

      const el = state.tileEls.get(tile.uid);
      if (el) {
        el.classList.add('tile--removing');
        removedDomEls.push({ uid: tile.uid, el });
      }

      const itemInfo = tile.type === 'rainbow' ? { color: '#ff4081' } : Config.getItemById(tile.type);
      spawnParticlesAtCell(r, c, itemInfo.color);

      if (state.mode === 'levels' && state.targetsRemaining[tile.type] > 0) {
        state.targetsRemaining[tile.type]--;
        bumpedTargets.add(tile.type);
      }
    });

    if (!specialLabel) {
      if (hasBomb) {
        Sound.playBomb();
      } else if (hasBeam) {
        Sound.playCleaver();
      } else {
        Sound.playMatch(combo, bumpedTargets.size > 0);
      }
    }
    if (specialsToCreate.length > 0) {
      Sound.playSpecialCreate();
    }

    // 計分計算
    const basePoints = removeKeys.size * SCORE_RULES.perTile;
    const bonusPoints = hadSpecialTrigger ? SCORE_RULES.specialTriggerBonus : 0;
    const comboMultiplier = 1 + (combo - 1) * 0.45;
    const wavePoints = Math.round((basePoints + bonusPoints) * comboMultiplier);
    state.score += wavePoints;

    updateHudDynamic(combo);
    updateTargetChips(bumpedTargets);

    if (specialLabel) {
      spawnFloatText(anchorPos.r, anchorPos.c, specialLabel, true);
    } else if (combo >= 2) {
      spawnFloatText(anchorPos.r, anchorPos.c, `連消 x${combo}！+${wavePoints}`, true);
    } else {
      spawnFloatText(anchorPos.r, anchorPos.c, `+${wavePoints}`, false);
    }

    await sleep(230);
    if (state.sessionId !== session) return;

    // 移除舊 DOM 元素
    removedDomEls.forEach(({ uid, el }) => {
      el.remove();
      state.tileEls.delete(uid);
    });

    // 更新資料並放置新合成的特殊道具
    Board.applyRemovals(state.grid, removeKeys, specialsToCreate);

    const metrics = getBoardMetrics();
    specialsToCreate.forEach((sp) => {
      const newTile = state.grid[sp.r][sp.c];
      if (!newTile) return;
      const el = createTileElement(newTile);
      positionElementAtCell(el, sp.r, sp.c, metrics);
      els.board.appendChild(el);
      state.tileEls.set(newTile.uid, el);
    });

    // 重力下落與頂部補貨
    const spawned = Board.applyGravityAndRefill(state.grid, state.activeItemIds);
    spawned.forEach(({ c, tile, startRow }) => {
      const el = createTileElement(tile);
      el.style.transition = 'none';
      positionElementAtCell(el, startRow, c, metrics);
      els.board.appendChild(el);
      state.tileEls.set(tile.uid, el);
      void el.offsetWidth; // 強制 reflow 讓掉落過渡生效
      el.style.transition = '';
    });

    syncAllTilePositions();
    await sleep(230);
  }

  async function finalizeTurn(session) {
    if (state.sessionId !== session) return;

    // 關卡模式勝負判斷
    if (state.mode === 'levels') {
      const allDone = Object.values(state.targetsRemaining).every((cnt) => cnt <= 0);
      if (allDone) {
        finishLevelGame(true);
        return;
      }
      if (state.movesLeft <= 0) {
        finishLevelGame(false);
        return;
      }
    } else if (state.timeLeft <= 0) {
      finishTimedGame();
      return;
    }

    // 檢查死局並自動洗牌
    if (!Board.findValidMove(state.grid)) {
      Sound.playShuffle();
      showBoardToast('攤位沒法配對啦，老闆重新排貨！', 1300);
      await sleep(450);
      if (state.sessionId !== session) return;

      Board.shuffleBoard(state.grid, state.activeItemIds);
      renderBoardInitial();
      await sleep(320);
      if (state.sessionId !== session) return;
    }

    state.isBusy = false;
    scheduleIdleHint();
  }

  // ==================== 結算流程 ====================
  function finishLevelGame(isWin) {
    state.isEnded = true;
    state.isBusy = false;
    clearTimers();

    const lvl = state.levelConfig;
    let earnedStars = 0;

    if (isWin) {
      Sound.playWin();
      // 剩餘步數加分
      const moveBonus = state.movesLeft * SCORE_RULES.remainingMoveBonus;
      state.score += moveBonus;
      updateHudDynamic();

      earnedStars = Math.max(1, computeEarnedStars(state.score, lvl.starScores));
      saveData.levelStars[lvl.id] = Math.max(saveData.levelStars[lvl.id] || 0, earnedStars);
      saveData.levelBestScores[lvl.id] = Math.max(saveData.levelBestScores[lvl.id] || 0, state.score);
      if (lvl.id >= saveData.unlockedLevel && lvl.id < LEVELS.length) {
        saveData.unlockedLevel = lvl.id + 1;
      }
      persistSave(saveData);
    } else {
      Sound.playLose();
    }

    els.resultBadge.textContent = isWin ? '買齊收工！' : '差一點點！';
    els.resultTitle.textContent = isWin ? `第 ${lvl.id} 關過關` : `第 ${lvl.id} 關未完成`;
    els.resultSubtitle.textContent = isWin
      ? `剩餘 ${state.movesLeft} 步額外加分！新鮮食材滿滿一籃！`
      : '步數用完啦，再試一次把清單買齊吧！';

    els.resultStars.classList.remove('hidden');
    els.resultStars.querySelectorAll('.result-star').forEach((star, idx) => {
      star.classList.toggle('result-star--earned', isWin && idx < earnedStars);
    });

    els.resultScore.textContent = state.score.toLocaleString();
    els.resultExtraLabel.textContent = '本關最高';
    els.resultExtraValue.textContent = (saveData.levelBestScores[lvl.id] || state.score).toLocaleString();

    els.btnResultSecondary.textContent = '關卡清單';
    els.btnResultSecondary.onclick = () => {
      els.modalResult.classList.add('hidden');
      showScreen('levels');
    };

    if (isWin && lvl.id < LEVELS.length) {
      els.btnResultPrimary.textContent = `挑戰第 ${lvl.id + 1} 關`;
      els.btnResultPrimary.onclick = () => startLevelMode(lvl.id + 1);
    } else {
      els.btnResultPrimary.textContent = isWin ? '再玩一次' : '重新挑戰';
      els.btnResultPrimary.onclick = () => startLevelMode(lvl.id);
    }

    els.modalResult.classList.remove('hidden');
  }

  function finishTimedGame() {
    state.isEnded = true;
    state.isBusy = false;
    clearTimers();

    const isNewRecord = state.score > saveData.timedBestScore;
    if (isNewRecord) {
      saveData.timedBestScore = state.score;
      persistSave(saveData);
      Sound.playWin();
    } else {
      Sound.playLose();
    }

    els.resultBadge.textContent = isNewRecord ? '新紀錄誕生！' : '時間到！';
    els.resultTitle.textContent = '限時搶購結束';
    els.resultSubtitle.textContent = isNewRecord
      ? '太神啦！你刷新了自己的街市搶購最高分！'
      : '手速不錯，再來一局挑戰更高連擊吧！';

    els.resultStars.classList.add('hidden');
    els.resultScore.textContent = state.score.toLocaleString();
    els.resultExtraLabel.textContent = '個人最高紀錄';
    els.resultExtraValue.textContent = saveData.timedBestScore.toLocaleString();

    els.btnResultSecondary.textContent = '回主選單';
    els.btnResultSecondary.onclick = () => {
      els.modalResult.classList.add('hidden');
      showScreen('home');
    };

    els.btnResultPrimary.textContent = '再搶 60 秒';
    els.btnResultPrimary.onclick = () => startTimedMode();

    els.modalResult.classList.remove('hidden');
  }

  // ==================== 事件綁定 ====================
  document.getElementById('btn-mode-levels').addEventListener('click', () => {
    Sound.playSelect();
    showScreen('levels');
  });
  document.getElementById('btn-mode-timed').addEventListener('click', () => {
    Sound.playSelect();
    startTimedMode();
  });
  document.getElementById('btn-levels-back').addEventListener('click', () => {
    Sound.playSelect();
    showScreen('home');
  });

  document.getElementById('btn-game-back').addEventListener('click', () => {
    Sound.playSelect();
    clearTimers();
    state.sessionId++;
    state.isEnded = true;
    showScreen(state.mode === 'levels' ? 'levels' : 'home');
  });

  document.getElementById('btn-game-restart').addEventListener('click', () => {
    Sound.playSelect();
    if (state.mode === 'levels' && state.levelConfig) {
      startLevelMode(state.levelConfig.id);
    } else {
      startTimedMode();
    }
  });

  document.getElementById('btn-game-hint').addEventListener('click', () => {
    Sound.playSelect();
    showHint();
  });

  const handleToggleSound = () => {
    Sound.toggleMute();
    syncSoundButtons();
  };
  els.btnHomeSound.addEventListener('click', handleToggleSound);
  els.btnGameSound.addEventListener('click', handleToggleSound);

  const handleToggleBgm = () => {
    Sound.toggleBgm();
    syncSoundButtons();
  };
  els.btnHomeBgm.addEventListener('click', handleToggleBgm);
  els.btnGameBgm.addEventListener('click', handleToggleBgm);

  // 瀏覽器政策要求互動後才能解鎖音訊：同時監聽 click / touchend / pointerdown / keydown，
  // 直到 AudioContext 真正進入 running 狀態才解除監聽（相容桌機與 iOS Safari）
  const unlockBgmOnGesture = () => {
    if (Sound.isBgmMuted()) return;
    Sound.startBgm();
    if (Sound.isAudioRunning()) {
      window.removeEventListener('pointerdown', unlockBgmOnGesture);
      window.removeEventListener('touchend', unlockBgmOnGesture);
      window.removeEventListener('click', unlockBgmOnGesture);
      window.removeEventListener('keydown', unlockBgmOnGesture);
    }
  };
  window.addEventListener('pointerdown', unlockBgmOnGesture);
  window.addEventListener('touchend', unlockBgmOnGesture);
  window.addEventListener('click', unlockBgmOnGesture);
  window.addEventListener('keydown', unlockBgmOnGesture);

  const openGuide = () => {
    Sound.playSelect();
    els.modalGuide.classList.remove('hidden');
  };
  const closeGuide = () => {
    Sound.playSelect();
    els.modalGuide.classList.add('hidden');
  };
  document.getElementById('btn-open-guide').addEventListener('click', openGuide);
  document.getElementById('btn-game-guide').addEventListener('click', openGuide);
  document.getElementById('btn-close-guide').addEventListener('click', closeGuide);
  els.modalGuide.addEventListener('click', (e) => {
    if (e.target === els.modalGuide) closeGuide();
  });

  window.addEventListener('resize', () => {
    syncAllTilePositions();
  });

  // 初始化首頁統計與音效按鈕狀態
  syncSoundButtons();
  refreshHomeStats();
})();
