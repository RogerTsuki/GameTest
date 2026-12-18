/**
 * 《街市買餸消消樂》可愛街市合成音效引擎（純 Web Audio API，免外部音檔）
 * 包含清脆金錢/硬幣叮噹聲、連擊五聲音階、切菜刀/大菜籃/超級購物袋特效音與靜音開關
 */

window.MarketSound = (() => {
  const MUTE_KEY = 'market_crush_muted_v1';
  const BGM_MUTE_KEY = 'market_crush_bgm_muted_v1';

  let ctx = null;
  let bgmMasterGain = null;
  let muted = false;
  let bgmMuted = false;

  try {
    muted = localStorage.getItem(MUTE_KEY) === '1';
    bgmMuted = localStorage.getItem(BGM_MUTE_KEY) === '1';
  } catch {
    muted = false;
    bgmMuted = false;
  }

  function getAudioContext() {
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

  function ensureContext() {
    if (muted) return null;
    return getAudioContext();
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

  const BGM_TARGET_GAIN = 0.42;

  function unlockAudioContext() {
    const audio = getAudioContext();
    if (!audio) return null;

    if (audio.state === 'suspended') {
      audio.resume().then(() => {
        if (bgmRunning && !bgmMuted) {
          bgmNextTime = audio.currentTime + 0.04;
          bgmSchedulerTick();
        }
      }).catch(() => {});
    }

    // iOS Safari 經典解鎖：播放極短靜音緩衝確保音訊通道立刻啟動
    try {
      const silentBuf = audio.createBuffer(1, 1, 22050);
      const src = audio.createBufferSource();
      src.buffer = silentBuf;
      src.connect(audio.destination);
      src.start(0);
    } catch {
      // 忽略瀏覽器差異
    }

    return audio;
  }

  function isAudioRunning() {
    return Boolean(ctx && ctx.state === 'running');
  }

  // ==================== 可愛輕快純音樂 BGM 引擎 ====================
  const NOTE_FREQ = {
    C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94,
    C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
    C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0, B5: 987.77,
    C6: 1046.5, D6: 1174.66, E6: 1318.51,
  };

  // 16 小節可愛輕快街市純音樂（每小節 8 個八分音符，116 BPM）
  const BGM_BPM = 116;
  const STEP_SEC = 60 / BGM_BPM / 2; // 一個八分音符長度

  const BGM_BARS = [
    // A 段：晨早開市輕快漫步
    { chord: ['C4', 'E4', 'G4'], bass: ['C3', 'G3'], melody: ['E5', null, 'G5', 'A5', 'G5', null, 'E5', 'D5'] },
    { chord: ['G4', 'B4', 'D5'], bass: ['G3', 'D3'], melody: ['D5', null, 'E5', 'G5', 'D5', null, null, null] },
    { chord: ['A4', 'C5', 'E5'], bass: ['A3', 'E3'], melody: ['C5', null, 'E5', 'G5', 'A5', null, 'G5', 'E5'] },
    { chord: ['E4', 'G4', 'B4'], bass: ['E3', 'B3'], melody: ['G5', null, 'E5', 'D5', 'E5', null, null, null] },
    { chord: ['F4', 'A4', 'C5'], bass: ['F3', 'C3'], melody: ['A5', null, 'A5', 'G5', 'F5', null, 'E5', 'D5'] },
    { chord: ['C4', 'E4', 'G4'], bass: ['C3', 'G3'], melody: ['E5', null, 'G5', 'C6', 'G5', null, null, null] },
    { chord: ['D4', 'F4', 'A4'], bass: ['D3', 'A3'], melody: ['F5', 'E5', 'D5', 'E5', 'F5', null, 'A5', null] },
    { chord: ['G4', 'B4', 'D5'], bass: ['G3', 'D3'], melody: ['G5', null, 'E5', 'D5', 'G5', null, null, null] },

    // B 段：陽光滿載可愛副歌
    { chord: ['F4', 'A4', 'C5'], bass: ['F3', 'C3'], melody: ['C6', null, 'A5', 'G5', 'A5', null, 'C6', null] },
    { chord: ['G4', 'B4', 'D5'], bass: ['G3', 'D3'], melody: ['B5', null, 'G5', 'A5', 'B5', null, 'D6', null] },
    { chord: ['E4', 'G4', 'B4'], bass: ['E3', 'B3'], melody: ['E6', null, 'D6', 'C6', 'B5', null, 'G5', null] },
    { chord: ['A4', 'C5', 'E5'], bass: ['A3', 'E3'], melody: ['A5', null, 'G5', 'E5', 'A5', null, null, null] },
    { chord: ['D4', 'F4', 'A4'], bass: ['D3', 'A3'], melody: ['F5', null, 'A5', 'G5', 'F5', null, 'E5', 'D5'] },
    { chord: ['G4', 'B4', 'D5'], bass: ['G3', 'D3'], melody: ['G5', null, 'A5', 'B5', 'D6', null, 'B5', null] },
    { chord: ['C4', 'E4', 'G4'], bass: ['C3', 'G3'], melody: ['C6', null, 'G5', 'E5', 'G5', 'A5', 'C6', null] },
    { chord: ['C4', 'E4', 'G4'], bass: ['C3', 'G3'], melody: ['C6', null, null, null, 'G5', null, null, null] },
  ];

  const TOTAL_STEPS = BGM_BARS.length * 8;
  let bgmTimer = null;
  let bgmStep = 0;
  let bgmNextTime = 0;
  let bgmRunning = false;

  function isBgmMuted() {
    return bgmMuted;
  }

  function ensureBgmBus(audio) {
    if (!bgmMasterGain || bgmMasterGain.context !== audio) {
      bgmMasterGain = audio.createGain();
      bgmMasterGain.gain.setValueAtTime(bgmMuted ? 0.0001 : BGM_TARGET_GAIN, audio.currentTime);
      bgmMasterGain.connect(audio.destination);
    }
    return bgmMasterGain;
  }

  function scheduleMelodyNote(audio, bus, noteName, startTime) {
    const freq = NOTE_FREQ[noteName];
    if (!freq) return;

    // 可愛木琴 / 音樂盒主音（柔和低通三角波 + 輕微八度閃光）
    const osc = audio.createOscillator();
    const filter = audio.createBiquadFilter();
    const vol = audio.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, startTime);

    const dur = STEP_SEC * 1.45;
    vol.gain.setValueAtTime(0.0001, startTime);
    vol.gain.linearRampToValueAtTime(0.22, startTime + 0.012);
    vol.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    osc.connect(filter);
    filter.connect(vol);
    vol.connect(bus);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.02);

    // 輕盈八音盒高泛音點綴
    const sparkle = audio.createOscillator();
    const sVol = audio.createGain();
    sparkle.type = 'sine';
    sparkle.frequency.setValueAtTime(freq * 2, startTime);
    sVol.gain.setValueAtTime(0.0001, startTime);
    sVol.gain.linearRampToValueAtTime(0.045, startTime + 0.008);
    sVol.gain.exponentialRampToValueAtTime(0.0001, startTime + STEP_SEC * 0.9);

    sparkle.connect(sVol);
    sVol.connect(bus);
    sparkle.start(startTime);
    sparkle.stop(startTime + STEP_SEC + 0.02);
  }

  function scheduleChordStrum(audio, bus, notes, startTime) {
    // 輕快反拍烏克麗麗感撥弦
    notes.forEach((name, idx) => {
      const freq = NOTE_FREQ[name];
      if (!freq) return;
      const t = startTime + idx * 0.012;
      const osc = audio.createOscillator();
      const vol = audio.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      vol.gain.setValueAtTime(0.0001, t);
      vol.gain.linearRampToValueAtTime(0.055, t + 0.008);
      vol.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);

      osc.connect(vol);
      vol.connect(bus);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  function scheduleBassNote(audio, bus, noteName, startTime) {
    const freq = NOTE_FREQ[noteName];
    if (!freq) return;

    const osc = audio.createOscillator();
    const vol = audio.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    vol.gain.setValueAtTime(0.0001, startTime);
    vol.gain.linearRampToValueAtTime(0.24, startTime + 0.012);
    vol.gain.exponentialRampToValueAtTime(0.0001, startTime + STEP_SEC * 1.5);

    osc.connect(vol);
    vol.connect(bus);
    osc.start(startTime);
    osc.stop(startTime + STEP_SEC * 1.6);
  }

  function scheduleBgmStep(audio, bus, stepIndex, time) {
    const bar = BGM_BARS[Math.floor(stepIndex / 8)];
    const beatInBar = stepIndex % 8;

    // 1. 主旋律
    const melNote = bar.melody[beatInBar];
    if (melNote) {
      scheduleMelodyNote(audio, bus, melNote, time);
    }

    // 2. Q彈低音貝斯：落在第 0、4 步（正拍 1 與 3）
    if (beatInBar === 0) {
      scheduleBassNote(audio, bus, bar.bass[0], time);
    } else if (beatInBar === 4) {
      scheduleBassNote(audio, bus, bar.bass[1], time);
    }

    // 3. 可愛反拍和弦撥弦：落在第 2、6 步（反拍 2 與 4）
    if (beatInBar === 2 || beatInBar === 6) {
      scheduleChordStrum(audio, bus, bar.chord, time);
    }
  }

  function bgmSchedulerTick() {
    if (!bgmRunning || bgmMuted || document.hidden) return;
    const audio = getAudioContext();
    if (!audio || audio.state !== 'running') return;

    const bus = ensureBgmBus(audio);
    const lookAhead = 0.22;

    if (bgmNextTime < audio.currentTime - 0.1) {
      bgmNextTime = audio.currentTime + 0.04;
    }

    while (bgmNextTime < audio.currentTime + lookAhead) {
      scheduleBgmStep(audio, bus, bgmStep, bgmNextTime);
      bgmNextTime += STEP_SEC;
      bgmStep = (bgmStep + 1) % TOTAL_STEPS;
    }
  }

  function startBgm() {
    if (bgmMuted) return;
    const audio = unlockAudioContext();
    if (!audio) return;

    const bus = ensureBgmBus(audio);
    bus.gain.cancelScheduledValues(audio.currentTime);
    bus.gain.setTargetAtTime(BGM_TARGET_GAIN, audio.currentTime, 0.08);

    if (!bgmRunning) {
      bgmRunning = true;
      bgmNextTime = audio.currentTime + 0.06;
      if (!bgmTimer) {
        bgmTimer = setInterval(bgmSchedulerTick, 75);
      }
    }
    bgmSchedulerTick();
  }

  function stopBgm() {
    bgmRunning = false;
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
    if (ctx && bgmMasterGain) {
      bgmMasterGain.gain.cancelScheduledValues(ctx.currentTime);
      bgmMasterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
    }
  }

  function toggleBgm() {
    bgmMuted = !bgmMuted;
    try {
      localStorage.setItem(BGM_MUTE_KEY, bgmMuted ? '1' : '0');
    } catch {
      // 忽略寫入失敗
    }
    if (bgmMuted) {
      stopBgm();
    } else {
      startBgm();
    }
    return bgmMuted;
  }

  // 分頁切換背景時自動暫停，回到分頁時恢復播放
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (ctx && bgmMasterGain) {
          bgmMasterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
        }
      } else if (bgmRunning && !bgmMuted && ctx && bgmMasterGain) {
        bgmNextTime = ctx.currentTime + 0.06;
        bgmMasterGain.gain.setTargetAtTime(BGM_TARGET_GAIN, ctx.currentTime, 0.08);
      }
    });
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
    isBgmMuted,
    toggleBgm,
    startBgm,
    stopBgm,
    isAudioRunning,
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
