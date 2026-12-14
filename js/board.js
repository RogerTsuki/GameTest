/**
 * 《街市買餸消消樂》三消核心演算法模組
 * 負責棋盤生成、匹配偵測、特殊道具合成與連鎖引爆、下落補位、死局重排與提示搜尋
 */

window.MarketBoard = (() => {
  const { BOARD_SIZE, ITEMS } = window.MarketConfig;

  let nextTileUid = 1;

  function keyOf(r, c) {
    return `${r},${c}`;
  }

  function parseKey(key) {
    const [r, c] = key.split(',').map(Number);
    return { r, c };
  }

  function inBounds(r, c) {
    return r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE;
  }

  function isAdjacent(a, b) {
    return Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;
  }

  function resolveActiveItemIds(itemPoolOrCount) {
    if (Array.isArray(itemPoolOrCount) && itemPoolOrCount.length > 0) {
      return itemPoolOrCount;
    }
    return ITEMS.slice(0, Math.min(Number(itemPoolOrCount) || ITEMS.length, ITEMS.length)).map(
      (item) => item.id
    );
  }

  function createTile(type, special = null) {
    return {
      uid: nextTileUid++,
      type,
      special,
    };
  }

  function randomItemType(activeIds, forbidden = []) {
    const candidates = activeIds.filter((id) => !forbidden.includes(id));
    const pool = candidates.length > 0 ? candidates : activeIds;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  /**
   * 建立 8x8 初始棋盤，保證無開局三消且至少有一組可行移動
   */
  function createBoard(itemPoolOrCount) {
    const activeIds = resolveActiveItemIds(itemPoolOrCount);
    let grid = [];

    for (let attempt = 0; attempt < 30; attempt++) {
      grid = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null));
      for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
          const forbidden = [];
          if (c >= 2 && grid[r][c - 1].type === grid[r][c - 2].type) {
            forbidden.push(grid[r][c - 1].type);
          }
          if (r >= 2 && grid[r - 1][c].type === grid[r - 2][c].type) {
            forbidden.push(grid[r - 1][c].type);
          }
          grid[r][c] = createTile(randomItemType(activeIds, forbidden));
        }
      }
      if (findValidMove(grid)) {
        return grid;
      }
    }

    return grid;
  }

  function swapInGrid(grid, a, b) {
    const temp = grid[a.r][a.c];
    grid[a.r][a.c] = grid[b.r][b.c];
    grid[b.r][b.c] = temp;
  }

  /**
   * 偵測棋盤上所有 3 連以上的匹配群組，並計算應合成的特殊道具
   */
  function findMatches(grid, swapPositions = []) {
    const runs = [];

    // 掃描水平線段
    for (let r = 0; r < BOARD_SIZE; r++) {
      let c = 0;
      while (c < BOARD_SIZE) {
        const tile = grid[r][c];
        if (!tile || tile.type === 'rainbow') {
          c++;
          continue;
        }
        let end = c + 1;
        while (end < BOARD_SIZE && grid[r][end] && grid[r][end].type === tile.type) {
          end++;
        }
        const len = end - c;
        if (len >= 3) {
          const cells = [];
          for (let k = c; k < end; k++) {
            cells.push({ r, c: k });
          }
          runs.push({ orientation: 'h', type: tile.type, cells });
        }
        c = end;
      }
    }

    // 掃描垂直線段
    for (let c = 0; c < BOARD_SIZE; c++) {
      let r = 0;
      while (r < BOARD_SIZE) {
        const tile = grid[r][c];
        if (!tile || tile.type === 'rainbow') {
          r++;
          continue;
        }
        let end = r + 1;
        while (end < BOARD_SIZE && grid[end][c] && grid[end][c].type === tile.type) {
          end++;
        }
        const len = end - r;
        if (len >= 3) {
          const cells = [];
          for (let k = r; k < end; k++) {
            cells.push({ r: k, c });
          }
          runs.push({ orientation: 'v', type: tile.type, cells });
        }
        r = end;
      }
    }

    if (runs.length === 0) {
      return { matchedKeys: new Set(), specialsToCreate: [] };
    }

    // 將同類型且有共同格子的線段合併成群組（用以辨識 L / T 型）
    const visited = Array(runs.length).fill(false);
    const groups = [];

    for (let i = 0; i < runs.length; i++) {
      if (visited[i]) continue;
      visited[i] = true;
      const queue = [runs[i]];
      const groupRuns = [runs[i]];
      const groupKeys = new Set(runs[i].cells.map((p) => keyOf(p.r, p.c)));

      while (queue.length > 0) {
        const current = queue.shift();
        for (let j = 0; j < runs.length; j++) {
          if (visited[j] || runs[j].type !== current.type) continue;
          const overlaps = runs[j].cells.some((p) => groupKeys.has(keyOf(p.r, p.c)));
          if (overlaps) {
            visited[j] = true;
            queue.push(runs[j]);
            groupRuns.push(runs[j]);
            runs[j].cells.forEach((p) => groupKeys.add(keyOf(p.r, p.c)));
          }
        }
      }

      groups.push({
        type: runs[i].type,
        runs: groupRuns,
        keys: groupKeys,
      });
    }

    const matchedKeys = new Set();
    const specialsToCreate = [];

    for (const group of groups) {
      group.keys.forEach((k) => matchedKeys.add(k));

      const hasH = group.runs.some((run) => run.orientation === 'h');
      const hasV = group.runs.some((run) => run.orientation === 'v');
      const maxLen = Math.max(...group.runs.map((run) => run.cells.length));

      let special = null;
      let specialType = group.type;

      if (maxLen >= 5) {
        special = 'super_bag';
        specialType = 'rainbow';
      } else if (hasH && hasV) {
        special = 'basket_bomb';
      } else if (maxLen === 4) {
        const mainRun = group.runs.find((run) => run.cells.length === 4);
        special = mainRun.orientation === 'h' ? 'row_cleaver' : 'col_cleaver';
      }

      if (special) {
        // 優先選擇玩家剛交換的落點；若沒有則挑交點或中點
        let anchor = swapPositions.find((pos) => group.keys.has(keyOf(pos.r, pos.c)));

        if (!anchor && hasH && hasV) {
          const hKeys = new Set(
            group.runs
              .filter((run) => run.orientation === 'h')
              .flatMap((run) => run.cells.map((p) => keyOf(p.r, p.c)))
          );
          const vCell = group.runs
            .filter((run) => run.orientation === 'v')
            .flatMap((run) => run.cells)
            .find((p) => hKeys.has(keyOf(p.r, p.c)));
          anchor = vCell;
        }

        if (!anchor) {
          const allCells = Array.from(group.keys).map(parseKey);
          anchor = allCells[Math.floor(allCells.length / 2)];
        }

        specialsToCreate.push({
          r: anchor.r,
          c: anchor.c,
          type: specialType,
          special,
        });
      }
    }

    return { matchedKeys, specialsToCreate };
  }

  /**
   * 處理「特殊道具互換」直接觸發的效果（例如超級購物袋互換、雙特殊道具組合）
   * 若不是特殊互換，回傳 null
   */
  function resolveSpecialSwap(grid, a, b) {
    const tileA = grid[a.r][a.c];
    const tileB = grid[b.r][b.c];
    if (!tileA || !tileB) return null;

    const specA = tileA.special;
    const specB = tileB.special;

    if (!specA && !specB) return null;

    // 單一非 super_bag 的特殊道具與普通方塊互換，需靠正常三消來決定是否合法
    if (specA !== 'super_bag' && specB !== 'super_bag' && !(specA && specB)) {
      return null;
    }

    const removeKeys = new Set([keyOf(a.r, a.c), keyOf(b.r, b.c)]);
    const effects = [];
    let label = '';

    // 1. 雙超級購物袋：全場清光！
    if (specA === 'super_bag' && specB === 'super_bag') {
      for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
          if (grid[r][c]) removeKeys.add(keyOf(r, c));
        }
      }
      effects.push({ kind: 'bomb_wave', r: b.r, c: b.c });
      effects.push({ kind: 'row_beam', r: b.r });
      effects.push({ kind: 'col_beam', c: b.c });
      label = '超級購物袋大掃貨！';
      return { removeKeys, effects, label, isCombo: true };
    }

    // 2. 超級購物袋 + 普通食材 OR 另一特殊道具
    if (specA === 'super_bag' || specB === 'super_bag') {
      const otherPos = specA === 'super_bag' ? b : a;
      const otherTile = grid[otherPos.r][otherPos.c];
      const targetType = otherTile.type;
      const otherSpecial = otherTile.special;

      for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
          const cell = grid[r][c];
          if (cell && cell.type === targetType) {
            removeKeys.add(keyOf(r, c));
            // 如果與特殊道具互換，同款食材也會引發同款特殊效果
            if (otherSpecial === 'row_cleaver') {
              for (let col = 0; col < BOARD_SIZE; col++) removeKeys.add(keyOf(r, col));
              effects.push({ kind: 'row_beam', r });
            } else if (otherSpecial === 'col_cleaver') {
              for (let row = 0; row < BOARD_SIZE; row++) removeKeys.add(keyOf(row, c));
              effects.push({ kind: 'col_beam', c });
            } else if (otherSpecial === 'basket_bomb') {
              for (let dr = -1; dr <= 1; dr++) {
                for (let dc = -1; dc <= 1; dc++) {
                  if (inBounds(r + dr, c + dc)) removeKeys.add(keyOf(r + dr, c + dc));
                }
              }
              effects.push({ kind: 'bomb_wave', r, c });
            }
          }
        }
      }

      label = otherSpecial ? '超級購物袋連鎖爆發！' : '超級購物袋收走全場同款！';
      return { removeKeys, effects, label, isCombo: true };
    }

    // 3. 兩個非購物袋特殊道具互換
    const isCleaverA = specA === 'row_cleaver' || specA === 'col_cleaver';
    const isCleaverB = specB === 'row_cleaver' || specB === 'col_cleaver';

    if (isCleaverA && isCleaverB) {
      // 雙菜刀：十字斬
      for (let c = 0; c < BOARD_SIZE; c++) removeKeys.add(keyOf(b.r, c));
      for (let r = 0; r < BOARD_SIZE; r++) removeKeys.add(keyOf(r, b.c));
      effects.push({ kind: 'row_beam', r: b.r });
      effects.push({ kind: 'col_beam', c: b.c });
      label = '雙刀十字斬！';
      return { removeKeys, effects, label, isCombo: true };
    }

    if (specA === 'basket_bomb' && specB === 'basket_bomb') {
      // 雙菜籃：5x5 超級爆破
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          if (inBounds(b.r + dr, b.c + dc)) {
            removeKeys.add(keyOf(b.r + dr, b.c + dc));
          }
        }
      }
      effects.push({ kind: 'bomb_wave', r: b.r, c: b.c });
      label = '雙菜籃 5×5 大爆破！';
      return { removeKeys, effects, label, isCombo: true };
    }

    // 菜刀 + 菜籃炸彈：3 行 + 3 列大十字
    for (let dr = -1; dr <= 1; dr++) {
      const rr = b.r + dr;
      if (inBounds(rr, 0)) {
        for (let c = 0; c < BOARD_SIZE; c++) removeKeys.add(keyOf(rr, c));
        effects.push({ kind: 'row_beam', r: rr });
      }
    }
    for (let dc = -1; dc <= 1; dc++) {
      const cc = b.c + dc;
      if (inBounds(0, cc)) {
        for (let r = 0; r < BOARD_SIZE; r++) removeKeys.add(keyOf(r, cc));
        effects.push({ kind: 'col_beam', c: cc });
      }
    }
    effects.push({ kind: 'bomb_wave', r: b.r, c: b.c });
    label = '巨型十字大掃貨！';
    return { removeKeys, effects, label, isCombo: true };
  }

  /**
   * 連鎖展開：當消除集合中命中了既有特殊道具，持續展開範圍直到收斂
   */
  function expandSpecialTriggers(grid, initialKeys, skipKeys = new Set()) {
    const removeKeys = new Set(initialKeys);
    const triggered = new Set(skipKeys);
    const queue = Array.from(initialKeys);
    const effects = [];
    let specialTriggerCount = 0;

    while (queue.length > 0) {
      const k = queue.shift();
      if (triggered.has(k)) continue;
      const { r, c } = parseKey(k);
      const tile = grid[r]?.[c];
      if (!tile || !tile.special) continue;

      triggered.add(k);
      specialTriggerCount++;

      const addCell = (nr, nc) => {
        if (!inBounds(nr, nc) || !grid[nr][nc]) return;
        const nk = keyOf(nr, nc);
        if (!removeKeys.has(nk)) {
          removeKeys.add(nk);
          queue.push(nk);
        }
      };

      if (tile.special === 'row_cleaver') {
        effects.push({ kind: 'row_beam', r });
        for (let col = 0; col < BOARD_SIZE; col++) addCell(r, col);
      } else if (tile.special === 'col_cleaver') {
        effects.push({ kind: 'col_beam', c });
        for (let row = 0; row < BOARD_SIZE; row++) addCell(row, c);
      } else if (tile.special === 'basket_bomb') {
        effects.push({ kind: 'bomb_wave', r, c });
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            addCell(r + dr, c + dc);
          }
        }
      } else if (tile.special === 'super_bag') {
        // 被其他特殊道具波及時，隨機挑場上數量最多的一種食材全清
        const counts = new Map();
        for (let row = 0; row < BOARD_SIZE; row++) {
          for (let col = 0; col < BOARD_SIZE; col++) {
            const cell = grid[row][col];
            if (cell && cell.type !== 'rainbow') {
              counts.set(cell.type, (counts.get(cell.type) || 0) + 1);
            }
          }
        }
        let bestType = null;
        let bestCount = -1;
        counts.forEach((cnt, t) => {
          if (cnt > bestCount) {
            bestCount = cnt;
            bestType = t;
          }
        });
        if (bestType) {
          effects.push({ kind: 'bomb_wave', r, c });
          for (let row = 0; row < BOARD_SIZE; row++) {
            for (let col = 0; col < BOARD_SIZE; col++) {
              if (grid[row][col]?.type === bestType) {
                addCell(row, col);
              }
            }
          }
        }
      }
    }

    return { removeKeys, effects, specialTriggerCount };
  }

  /**
   * 執行消除與新特殊道具放置，回傳被消除的方塊資訊清單
   */
  function applyRemovals(grid, removeKeys, specialsToCreate = []) {
    const createMap = new Map();
    for (const sp of specialsToCreate) {
      createMap.set(keyOf(sp.r, sp.c), sp);
    }

    const removedTiles = [];

    removeKeys.forEach((k) => {
      const { r, c } = parseKey(k);
      const tile = grid[r][c];
      if (tile) {
        removedTiles.push({ r, c, tile });
      }

      if (createMap.has(k)) {
        const sp = createMap.get(k);
        grid[r][c] = createTile(sp.type, sp.special);
      } else {
        grid[r][c] = null;
      }
    });

    return removedTiles;
  }

  /**
   * 重力下落並在頂部補入新食材，回傳新生成的方塊清單（供動畫定位）
   */
  function applyGravityAndRefill(grid, itemPoolOrCount) {
    const activeIds = resolveActiveItemIds(itemPoolOrCount);
    const spawned = [];

    for (let c = 0; c < BOARD_SIZE; c++) {
      let writeRow = BOARD_SIZE - 1;
      for (let r = BOARD_SIZE - 1; r >= 0; r--) {
        if (grid[r][c] !== null) {
          if (writeRow !== r) {
            grid[writeRow][c] = grid[r][c];
            grid[r][c] = null;
          }
          writeRow--;
        }
      }

      let spawnOffset = 1;
      for (let r = writeRow; r >= 0; r--) {
        const tile = createTile(randomItemType(activeIds));
        grid[r][c] = tile;
        spawned.push({ r, c, tile, startRow: -spawnOffset });
        spawnOffset++;
      }
    }

    return spawned;
  }

  /**
   * 尋找棋盤上一個可行移動（用於提示與死局判定）
   */
  function findValidMove(grid) {
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const neighbors = [
          { r, c: c + 1 },
          { r: r + 1, c },
        ];
        for (const nb of neighbors) {
          if (!inBounds(nb.r, nb.c)) continue;
          const a = { r, c };
          const tileA = grid[a.r][a.c];
          const tileB = grid[nb.r][nb.c];
          if (!tileA || !tileB) continue;

          // 超級購物袋或雙特殊道具必然可交換
          if (
            tileA.special === 'super_bag' ||
            tileB.special === 'super_bag' ||
            (tileA.special && tileB.special)
          ) {
            return { a, b: nb };
          }

          if (tileA.type === tileB.type) continue;

          swapInGrid(grid, a, nb);
          const { matchedKeys } = findMatches(grid);
          swapInGrid(grid, a, nb);

          if (matchedKeys.size > 0) {
            return { a, b: nb };
          }
        }
      }
    }
    return null;
  }

  /**
   * 無步可走時自動重排普通食材，保留特殊道具位置
   */
  function shuffleBoard(grid, itemPoolOrCount) {
    const activeIds = resolveActiveItemIds(itemPoolOrCount);
    const normalPositions = [];
    const pool = [];

    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const tile = grid[r][c];
        if (tile && !tile.special) {
          normalPositions.push({ r, c });
          pool.push(tile.type);
        }
      }
    }

    for (let attempt = 0; attempt < 40; attempt++) {
      // Fisher-Yates 洗牌
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }

      normalPositions.forEach((pos, idx) => {
        grid[pos.r][pos.c] = createTile(pool[idx]);
      });

      const { matchedKeys } = findMatches(grid);
      if (matchedKeys.size === 0 && findValidMove(grid)) {
        return true;
      }
    }

    // 保底重建
    const fresh = createBoard(activeIds);
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        grid[r][c] = fresh[r][c];
      }
    }
    return true;
  }

  return {
    keyOf,
    parseKey,
    inBounds,
    isAdjacent,
    createBoard,
    swapInGrid,
    findMatches,
    resolveSpecialSwap,
    expandSpecialTriggers,
    applyRemovals,
    applyGravityAndRefill,
    findValidMove,
    shuffleBoard,
  };
})();
