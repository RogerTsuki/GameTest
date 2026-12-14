/**
 * 《街市買餸消消樂》遊戲設定檔
 * 定義食材資料、特殊道具說明、10 個買餸清單關卡與限時搶購模式參數
 */

window.MarketConfig = (() => {
  const BOARD_SIZE = 8;

  const ITEMS = [
    {
      id: 'cabbage',
      name: '大白菜',
      img: 'assets/item-cabbage.jpg',
      color: '#4CAF50',
      bgTint: '#EEF8EA',
      borderTint: '#8CD17D',
      emoji: '🥬',
    },
    {
      id: 'carrot',
      name: '紅蘿蔔',
      img: 'assets/item-carrot.jpg',
      color: '#F57C00',
      bgTint: '#FFF3E4',
      borderTint: '#FFB76B',
      emoji: '🥕',
    },
    {
      id: 'tomato',
      name: '紅番茄',
      img: 'assets/item-tomato.jpg',
      color: '#E53935',
      bgTint: '#FFECEB',
      borderTint: '#F48A87',
      emoji: '🍅',
    },
    {
      id: 'fish',
      name: '新鮮魚',
      img: 'assets/item-fish.jpg',
      color: '#1E88E5',
      bgTint: '#E9F4FF',
      borderTint: '#7BC0F7',
      emoji: '🐟',
    },
    {
      id: 'egg',
      name: '土雞蛋',
      img: 'assets/item-egg.jpg',
      color: '#FBC02D',
      bgTint: '#FFFBE6',
      borderTint: '#F6D66E',
      emoji: '🥚',
    },
    {
      id: 'mushroom',
      name: '厚花菇',
      img: 'assets/item-mushroom.jpg',
      color: '#7E57C2',
      bgTint: '#F4EEFA',
      borderTint: '#B99CE0',
      emoji: '🍄',
    },
  ];

  const SPECIALS = {
    ROW_CLEAVER: {
      id: 'row_cleaver',
      name: '橫切菜刀',
      desc: '4 連消合成，消除整橫排食材',
      img: 'assets/special-cleaver.jpg',
      badge: '↔',
    },
    COL_CLEAVER: {
      id: 'col_cleaver',
      name: '直切菜刀',
      desc: '4 連消合成，消除整直列食材',
      img: 'assets/special-cleaver.jpg',
      badge: '↕',
    },
    BASKET_BOMB: {
      id: 'basket_bomb',
      name: '大菜籃炸彈',
      desc: 'L / T 型消除合成，爆破周圍 3×3 區域',
      img: 'assets/special-basket.jpg',
      badge: '3×3',
    },
    SUPER_BAG: {
      id: 'super_bag',
      name: '超級購物袋',
      desc: '5 連消合成，與任一食材互換收走全場同款',
      img: 'assets/special-bag.jpg',
      badge: '★',
    },
  };

  // 10 個循序漸進的「買餸清單」關卡
  const LEVELS = [
    {
      id: 1,
      title: '晨早開市',
      subtitle: '先買點青菜和番茄回家煲湯吧！',
      moves: 18,
      itemCount: 5,
      targets: [
        { itemId: 'cabbage', count: 10 },
        { itemId: 'tomato', count: 10 },
      ],
      starScores: [1200, 2200, 3400],
    },
    {
      id: 2,
      title: '清甜甘筍湯',
      subtitle: '紅蘿蔔配花菇，清甜又開胃。',
      moves: 20,
      itemCount: 5,
      targets: [
        { itemId: 'carrot', count: 14 },
        { itemId: 'mushroom', count: 12 },
      ],
      starScores: [1600, 2800, 4200],
    },
    {
      id: 3,
      title: '鮮魚蛋餅',
      subtitle: '魚檔剛到新鮮靚魚，順便買些雞蛋！',
      moves: 20,
      itemCount: 5,
      targets: [
        { itemId: 'fish', count: 14 },
        { itemId: 'egg', count: 14 },
      ],
      starScores: [1800, 3200, 4800],
    },
    {
      id: 4,
      title: '三色家常菜',
      subtitle: '六種食材全登場，挑齊三樣配菜。',
      moves: 22,
      itemCount: 6,
      targets: [
        { itemId: 'cabbage', count: 12 },
        { itemId: 'carrot', count: 12 },
        { itemId: 'tomato', count: 12 },
      ],
      starScores: [2400, 4000, 5800],
    },
    {
      id: 5,
      title: '海鮮蒸蛋宴',
      subtitle: '鮮魚、雞蛋和花菇一次買齊！',
      moves: 22,
      itemCount: 6,
      targets: [
        { itemId: 'fish', count: 15 },
        { itemId: 'egg', count: 15 },
        { itemId: 'mushroom', count: 12 },
      ],
      starScores: [2800, 4600, 6600],
    },
    {
      id: 6,
      title: '特價菜籃大掃貨',
      subtitle: '善用切菜刀與大菜籃炸彈加速收集！',
      moves: 20,
      itemCount: 6,
      targets: [
        { itemId: 'cabbage', count: 18 },
        { itemId: 'tomato', count: 18 },
      ],
      starScores: [3000, 5000, 7200],
    },
    {
      id: 7,
      title: '週末打邊爐',
      subtitle: '打邊爐必備：白菜、花菇、鮮魚、雞蛋。',
      moves: 24,
      itemCount: 6,
      targets: [
        { itemId: 'cabbage', count: 14 },
        { itemId: 'mushroom', count: 14 },
        { itemId: 'fish', count: 14 },
        { itemId: 'egg', count: 14 },
      ],
      starScores: [3600, 5800, 8200],
    },
    {
      id: 8,
      title: '茄汁紅蘿蔔炆魚',
      subtitle: '步數緊湊，盡量製造連鎖反應！',
      moves: 19,
      itemCount: 6,
      targets: [
        { itemId: 'tomato', count: 18 },
        { itemId: 'carrot', count: 16 },
        { itemId: 'fish', count: 14 },
      ],
      starScores: [3600, 6000, 8600],
    },
    {
      id: 9,
      title: '街市大廚清單',
      subtitle: '每樣都要新鮮靚貨，考驗你的配對眼力！',
      moves: 24,
      itemCount: 6,
      targets: [
        { itemId: 'cabbage', count: 16 },
        { itemId: 'carrot', count: 16 },
        { itemId: 'egg', count: 16 },
        { itemId: 'mushroom', count: 16 },
      ],
      starScores: [4200, 6800, 9600],
    },
    {
      id: 10,
      title: '終極滿載而歸',
      subtitle: '全場特價大採購，把六款食材通通帶回家！',
      moves: 26,
      itemCount: 6,
      targets: [
        { itemId: 'cabbage', count: 14 },
        { itemId: 'carrot', count: 14 },
        { itemId: 'tomato', count: 14 },
        { itemId: 'fish', count: 14 },
        { itemId: 'egg', count: 14 },
        { itemId: 'mushroom', count: 14 },
      ],
      starScores: [5200, 8200, 11500],
    },
  ];

  const TIMED_MODE = {
    durationSeconds: 60,
    itemCount: 6,
    bonusPerCombo: 1, // 連擊 >= 3 時額外獎勵秒數上限控制
  };

  const SCORE_RULES = {
    perTile: 50,
    specialTriggerBonus: 180,
    superBagComboBonus: 500,
    remainingMoveBonus: 150,
  };

  const STORAGE_KEY = 'market_crush_save_v1';

  return {
    BOARD_SIZE,
    ITEMS,
    SPECIALS,
    LEVELS,
    TIMED_MODE,
    SCORE_RULES,
    STORAGE_KEY,
    getItemById(id) {
      return ITEMS.find((item) => item.id === id) || ITEMS[0];
    },
    getActiveItemIds(itemCount, requiredIds = []) {
      const targetCount = Math.max(
        requiredIds.length,
        Math.min(itemCount, ITEMS.length)
      );
      const selected = [];
      for (const id of requiredIds) {
        if (!selected.includes(id) && ITEMS.some((item) => item.id === id)) {
          selected.push(id);
        }
      }
      for (const item of ITEMS) {
        if (selected.length >= targetCount) break;
        if (!selected.includes(item.id)) {
          selected.push(item.id);
        }
      }
      return selected;
    },
  };
})();
