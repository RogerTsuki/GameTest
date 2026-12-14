/**
 * 《街市買餸消消樂》可愛街市合成音效引擎（純 Web Audio API，免外部音檔）
 * 包含清脆金錢/硬幣叮噹聲、連擊五聲音階、切菜刀/大菜籃/超級購物袋特效音與靜音開關
 */

window.MarketSound = (() => {
  const MUTE_KEY = 'market_crush_muted_v1';

  let ctx = null;
  let muted = false;

  try {
    muted = localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    muted = false;
  }

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function isMuted() {
    return muted;
  }

  function toggleMute() {
    muted = !muted;
    try {
      localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch {
      // 忽略寫入失敗
    }
    if (!muted) {
      playCoin(0);
    }
    return muted;
  }

  /**
   * 播放單顆可愛音符
   */
  function playTone({
    freq,
    endFreq = null,
    type = 'sine',
    duration = 0.14,
    delay = 0,
    gain = 0.16,
    attack = 0.008,
  }) {
    const audio = ensureContext();
    if (!audio) return;

    const now = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const vol = audio.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    vol.gain.setValueAtTime(0.0001, now);
    vol.gain.linearRampToValueAtTime(gain, now + attack);
    vol.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(vol);
    vol.connect(audio.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /**
   * 播放濾波噪聲（用於切菜刀「唰」的聲音）
   */
  function playNoiseSweep({ duration = 0.16, delay = 0, gain = 0.12, startFreq = 2600, endFreq = 700 }) {
    const audio = ensureContext();
    if (!audio) return;

    const now = audio.currentTime + delay;
    const sampleCount = Math.floor(audio.sampleRate * duration);
    const buffer = audio.createBuffer(1, sampleCount, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = audio.createBufferSource();
    src.buffer = buffer;

    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(2.5, now);
    filter.frequency.setValueAtTime(startFreq, now);
    filter.frequency.exponentialRampToValueAtTime(endFreq, now + duration);

    const vol = audio.createGain();
    vol.gain.setValueAtTime(0.0001, now);
    vol.gain.linearRampToValueAtTime(gain, now + 0.015);
    vol.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(vol);
    vol.connect(audio.destination);

    src.start(now);
    src.stop(now + duration + 0.02);
  }

  /**
   * 可愛清脆金錢 / 硬幣「叮噹！」聲
   */
  function playCoin(delay = 0, pitchShift = 1) {
    // 第一聲清脆金屬叮 (B5 -> 987.77Hz)
    playTone({
      freq: 987.77 * pitchShift,
      type: 'triangle',
      duration: 0.09,
      delay,
      gain: 0.14,
      attack: 0.004,
    });
    // 第二聲高音亮噹 (E6 -> 1318.51Hz) + 泛音閃光
    playTone({
      freq: 1318.51 * pitchShift,
      type: 'sine',
      duration: 0.28,
      delay: delay + 0.065,
      gain: 0.15,
      attack: 0.004,
    });
    playTone({
      freq: 2637.02 * pitchShift,
      type: 'sine',
      duration: 0.18,
      delay: delay + 0.065,
      gain: 0.055,
      attack: 0.003,
    });
  }

  /**
   * 選取方塊 / 一般按鈕：圓潤可愛氣泡啵聲
   */
  function playSelect() {
    playTone({
      freq: 520,
      endFreq: 780,
      type: 'sine',
      duration: 0.085,
      gain: 0.13,
    });
  }

  /**
   * 交換方塊：輕巧滑音
   */
  function playSwap() {
    playTone({
      freq: 380,
      endFreq: 600,
      type: 'triangle',
      duration: 0.09,
      gain: 0.1,
    });
  }

  /**
   * 無效交換彈回：俏皮嘟嘟聲
   */
  function playInvalid() {
    playTone({ freq: 290, endFreq: 210, type: 'triangle', duration: 0.11, delay: 0, gain: 0.13 });
    playTone({ freq: 230, endFreq: 165, type: 'triangle', duration: 0.12, delay: 0.09, gain: 0.11 });
  }

  // 可愛明亮五聲音階（C5, D5, E5, G5, A5, C6, D6, E6）
  const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

  /**
   * 消除與連擊：音階越連越高 + 金錢叮噹聲
   */
  function playMatch(combo = 1, hitTarget = false) {
    const idx = Math.min(Math.max(0, combo - 1), PENTATONIC.length - 1);
    const root = PENTATONIC[idx];

    // Q彈泡泡木琴主音
    playTone({ freq: root, endFreq: root * 1.12, type: 'sine', duration: 0.14, delay: 0, gain: 0.16 });
    playTone({ freq: root * 1.25, type: 'triangle', duration: 0.16, delay: 0.05, gain: 0.11 });

    // 金錢入袋叮噹聲（連擊越高音調越亮）
    const pitchShift = 1 + Math.min(combo - 1, 6) * 0.055;
    playCoin(0.06, pitchShift);

    // 若命中買餸清單目標，再加一顆額外清脆硬幣聲
    if (hitTarget) {
      playCoin(0.15, pitchShift * 1.12);
    }
  }

  /**
   * 合成特殊道具：閃亮魔法上升和弦
   */
  function playSpecialCreate() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      playTone({
        freq: f,
        type: 'triangle',
        duration: 0.16,
        delay: i * 0.045,
        gain: 0.13,
      });
    });
    playCoin(0.18, 1.2);
  }

  /**
   * 切菜刀觸發：俐落可愛「唰嚓 + 叮！」
   */
  function playCleaver() {
    playNoiseSweep({ duration: 0.18, startFreq: 3200, endFreq: 850, gain: 0.14 });
    playTone({ freq: 1480, endFreq: 2217, type: 'sine', duration: 0.15, delay: 0.04, gain: 0.12 });
    playCoin(0.1, 1.15);
  }

  /**
   * 大菜籃炸彈：Q彈圓潤爆破 + 撒落金幣聲
   */
  function playBomb() {
    playTone({ freq: 220, endFreq: 68, type: 'sine', duration: 0.24, delay: 0, gain: 0.24 });
    playTone({ freq: 340, endFreq: 110, type: 'triangle', duration: 0.18, delay: 0.02, gain: 0.14 });
    playCoin(0.08, 1.0);
    playCoin(0.16, 1.18);
  }

  /**
   * 超級購物袋 / 組合技：彩虹豎琴爬音 + 連續金錢雨
   */
  function playSuperBag() {
    const arp = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51, 1567.98];
    arp.forEach((f, i) => {
      playTone({
        freq: f,
        type: 'sine',
        duration: 0.22,
        delay: i * 0.042,
        gain: 0.12,
      });
    });
    playCoin(0.12, 1.0);
    playCoin(0.22, 1.12);
    playCoin(0.32, 1.25);
  }

  /**
   * 老闆重新排貨（洗牌）
   */
  function playShuffle() {
    [440, 523.25, 659.25, 587.33, 783.99].forEach((f, i) => {
      playTone({ freq: f, type: 'triangle', duration: 0.09, delay: i * 0.055, gain: 0.11 });
    });
  }

  /**
   * 倒數最後幾秒輕巧木質滴答聲
   */
  function playTick(urgent = false) {
    playTone({
      freq: urgent ? 1020 : 760,
      endFreq: urgent ? 880 : 640,
      type: 'sine',
      duration: 0.055,
      gain: urgent ? 0.12 : 0.08,
    });
  }

  /**
   * 過關勝利 / 刷新紀錄：歡快街市收工號角 + 收銀機金錢聲
   */
  function playWin() {
    const melody = [
      { f: 523.25, d: 0.0 },
      { f: 659.25, d: 0.09 },
      { f: 783.99, d: 0.18 },
      { f: 1046.5, d: 0.28 },
      { f: 987.77, d: 0.38 },
      { f: 1046.5, d: 0.48 },
    ];
    melody.forEach((n) => {
      playTone({ freq: n.f, type: 'triangle', duration: 0.2, delay: n.d, gain: 0.15 });
    });
    playCoin(0.54, 1.05);
    playCoin(0.68, 1.22);
  }

  /**
   * 失敗 / 時間到：可愛柔和下降三音
   */
  function playLose() {
    playTone({ freq: 523.25, type: 'sine', duration: 0.18, delay: 0, gain: 0.13 });
    playTone({ freq: 440.0, type: 'sine', duration: 0.18, delay: 0.15, gain: 0.12 });
    playTone({ freq: 349.23, endFreq: 311.13, type: 'sine', duration: 0.34, delay: 0.3, gain: 0.12 });
  }

  return {
    isMuted,
    toggleMute,
    playCoin,
    playSelect,
    playSwap,
    playInvalid,
    playMatch,
    playSpecialCreate,
    playCleaver,
    playBomb,
    playSuperBag,
    playShuffle,
    playTick,
    playWin,
    playLose,
  };
})();
