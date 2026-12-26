// ===== 전역 상태 =====
let allWords = [];
let currentDay = 1;
let dayWords = [];
let remainingWords = [];
let solvedCount = 0;
let targetWord = null;
let showHint = true;
let isLocked = false;
let startTime = 0;
let bubbleObjects = [];
let animationId = null;
let confettiId = null;
let speakTimer = null;

// Web Audio API 컨텍스트 (효과음용)
let audioCtx = null;

// 파스텔 버튼 색상 팔레트
const DAY_COLORS = [
  'linear-gradient(135deg, #ff9a9e, #fecfef)',
  'linear-gradient(135deg, #a1c4fd, #c2e9fb)',
  'linear-gradient(135deg, #f6d365, #fda085)',
  'linear-gradient(135deg, #84fab0, #8fd3f4)',
  'linear-gradient(135deg, #d4fc79, #96e6a1)',
  'linear-gradient(135deg, #fbc2eb, #a6c1ee)'
];

const BUBBLE_TINTS = [
  'rgba(255, 179, 209, 0.38)',
  'rgba(173, 224, 255, 0.42)',
  'rgba(195, 255, 208, 0.40)',
  'rgba(255, 232, 163, 0.40)',
  'rgba(218, 198, 255, 0.40)'
];

// DOM 요소
const homeScreen = document.getElementById('home-screen');
const gameScreen = document.getElementById('game-screen');
const clearScreen = document.getElementById('clear-screen');
const dayGrid = document.getElementById('day-grid');
const loadingMsg = document.getElementById('loading-msg');
const bubbleArena = document.getElementById('bubble-arena');
const currentDayLabel = document.getElementById('current-day-label');
const progressText = document.getElementById('progress-text');
const feedbackToast = document.getElementById('feedback-toast');
const correctPopup = document.getElementById('correct-popup');
const popupEmoji = document.getElementById('popup-emoji');
const popupWord = document.getElementById('popup-word');
const popupMeaning = document.getElementById('popup-meaning');
const homeHintToggle = document.getElementById('home-hint-toggle');
const gameHintToggle = document.getElementById('game-hint-toggle');

// ===== 초기화 =====
async function init() {
  try {
    const res = await fetch('./words.json');
    if (!res.ok) throw new Error('words.json 로드 실패');
    allWords = await res.json();
    loadingMsg.style.display = 'none';
    renderDayButtons();
  } catch (err) {
    loadingMsg.textContent = 'words.json 파일을 찾을 수 없어요. 같은 폴더에 올려주세요!';
    console.error(err);
  }

  // 힌트 토글 동기화
  homeHintToggle.addEventListener('change', (e) => {
    showHint = e.target.checked;
    gameHintToggle.checked = showHint;
  });

  gameHintToggle.addEventListener('change', (e) => {
    showHint = e.target.checked;
    homeHintToggle.checked = showHint;
    updateBubbleHints();
  });

  // 버튼 이벤트
  document.getElementById('btn-back').addEventListener('click', goHome);
  document.getElementById('btn-replay').addEventListener('click', () => {
    unlockAudio();
    if (targetWord && !isLocked) speakWord(targetWord.word);
  });
  document.getElementById('btn-retry').addEventListener('click', () => startGame(currentDay));
  document.getElementById('btn-select-day').addEventListener('click', goHome);

  // 화면 크기 변경 시 물방울 위치 보정
  window.addEventListener('resize', () => {
    if (gameScreen.classList.contains('active')) {
      clampAllBubbles();
    }
  });
}

// Day 1 ~ Day 50 버튼 생성
function renderDayButtons() {
  const days = [...new Set(allWords.map((item) => item.day))].sort((a, b) => a - b);
  dayGrid.innerHTML = '';

  days.forEach((day, idx) => {
    const btn = document.createElement('button');
    btn.className = 'day-btn';
    btn.style.background = DAY_COLORS[idx % DAY_COLORS.length];
    const firstItem = allWords.find((w) => w.day === day);
    const emoji = firstItem ? firstItem.emoji : '🫧';
    btn.innerHTML = `<span class="day-emoji">${emoji}</span><span>Day ${day}</span>`;
    btn.addEventListener('click', () => {
      unlockAudio();
      startGame(day);
    });
    dayGrid.appendChild(btn);
  });
}

// 화면 전환
function showScreen(target) {
  [homeScreen, gameScreen, clearScreen].forEach((s) => s.classList.remove('active'));
  target.classList.add('active');
}

function goHome() {
  clearSpeakTimer();
  stopBubbleLoop();
  stopConfetti();
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  showScreen(homeScreen);
}

// ===== 타이머 및 모바일 오디오/음성 잠금 해제 =====
function clearSpeakTimer() {
  if (speakTimer) {
    clearTimeout(speakTimer);
    speakTimer = null;
  }
}

function unlockAudio() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      if (!audioCtx) audioCtx = new AudioContextClass();
      if (audioCtx.state === 'suspended') audioCtx.resume();
    }
  } catch (e) {
    console.warn('AudioContext 초기화 오류:', e);
  }
}

// ===== 효과음 생성 (Web Audio API) =====
function playCorrectSound() {
  if (!audioCtx) return;
  try {
    const now = audioCtx.currentTime;

    // 퐁! 소리
    const popOsc = audioCtx.createOscillator();
    const popGain = audioCtx.createGain();
    popOsc.type = 'sine';
    popOsc.frequency.setValueAtTime(320, now);
    popOsc.frequency.exponentialRampToValueAtTime(760, now + 0.08);
    popGain.gain.setValueAtTime(0.28, now);
    popGain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
    popOsc.connect(popGain).connect(audioCtx.destination);
    popOsc.start(now);
    popOsc.stop(now + 0.13);

    // 띠링! 소리 (화음)
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      const t = now + 0.08 + i * 0.06;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  } catch (e) {
    console.warn(e);
  }
}

function playWrongSound() {
  if (!audioCtx) return;
  try {
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.linearRampToValueAtTime(210, now + 0.16);
    osc.frequency.linearRampToValueAtTime(240, now + 0.28);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  } catch (e) {
    console.warn(e);
  }
}

// ===== 영어 발음 재생 (Web Speech API) =====
function speakWord(text) {
  if (!('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-US';
    utter.rate = 0.82; // 6세 아이가 듣기 좋은 속도
    utter.pitch = 1.08;

    const voices = window.speechSynthesis.getVoices();
    const enVoice =
      voices.find((v) => v.lang === 'en-US' && (v.name.includes('Samantha') || v.name.includes('Google'))) ||
      voices.find((v) => v.lang.startsWith('en-'));
    if (enVoice) utter.voice = enVoice;

    window.speechSynthesis.speak(utter);
  } catch (e) {
    console.warn('음성 재생 오류:', e);
  }
}

// ===== 게임 시작 =====
function startGame(day) {
  clearSpeakTimer();
  stopConfetti();
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();

  currentDay = day;
  // 해당 Day의 단어에 고유 uid를 부여해 중복 단어가 있어도 안전하게 관리
  dayWords = allWords
    .filter((w) => w.day === day)
    .map((w, idx) => ({ ...w, uid: `${day}-${w.id}-${idx}` }));

  remainingWords = [...dayWords];
  solvedCount = 0;
  isLocked = false;
  targetWord = null;
  startTime = Date.now();

  currentDayLabel.textContent = `Day ${day}`;
  updateProgress();
  feedbackToast.textContent = '귀 기울여 들어봐요!';
  correctPopup.classList.add('hidden');

  showScreen(gameScreen);

  // 레이아웃 계산 후 물방울 생성
  requestAnimationFrame(() => {
    createBubbles(dayWords);
    nextQuestion();
  });
}

function updateProgress() {
  progressText.textContent = `${solvedCount} / ${dayWords.length}`;
}

function updateBubbleHints() {
  bubbleObjects.forEach((b) => {
    b.el.classList.toggle('hide-hint', !showHint);
  });
}

// ===== 물방울 생성 및 물리 배치 (겹침 최소화) =====
function createBubbles(words) {
  stopBubbleLoop();
  bubbleArena.innerHTML = '';
  bubbleObjects = [];

  const rect = bubbleArena.getBoundingClientRect();
  const w = Math.max(rect.width, 320);
  const h = Math.max(rect.height, 420);

  const count = words.length;
  const cols = w >= 900 ? 5 : 4;
  const rows = Math.ceil(count / cols);
  const cellW = w / cols;
  const cellH = h / rows;
  const size = Math.max(80, Math.min(118, Math.floor(Math.min(cellW, cellH) * 0.86)));

  const shuffled = [...words].sort(() => Math.random() - 0.5);

  shuffled.forEach((item, index) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'bubble';
    if (!showHint) el.classList.add('hide-hint');
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
    el.style.backgroundColor = BUBBLE_TINTS[index % BUBBLE_TINTS.length];
    el.innerHTML = `
      <span class="bubble-emoji">${item.emoji}</span>
      <span class="bubble-word">${item.word}</span>
    `;

    const col = index % cols;
    const row = Math.floor(index / cols);
    const baseX = col * cellW + (cellW - size) / 2;
    const baseY = row * cellH + (cellH - size) / 2;
    const jitterX = (Math.random() - 0.5) * Math.max(4, (cellW - size) * 0.35);
    const jitterY = (Math.random() - 0.5) * Math.max(4, (cellH - size) * 0.35);

    const obj = {
      wordObj: item,
      el,
      size,
      x: Math.max(4, Math.min(w - size - 4, baseX + jitterX)),
      y: Math.max(4, Math.min(h - size - 4, baseY + jitterY)),
      vx: (Math.random() - 0.5) * 0.35,
      vy: (Math.random() - 0.5) * 0.35,
      active: true
    };

    el.addEventListener('click', () => handleBubbleClick(obj));
    bubbleArena.appendChild(el);
    bubbleObjects.push(obj);
  });

  startBubbleLoop();
}

function startBubbleLoop() {
  const step = () => {
    const rect = bubbleArena.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;

    for (let i = 0; i < bubbleObjects.length; i++) {
      const b = bubbleObjects[i];
      if (!b.active) continue;

      b.x += b.vx;
      b.y += b.vy;

      if (b.x <= 2) { b.x = 2; b.vx = Math.abs(b.vx); }
      if (b.x + b.size >= w - 2) { b.x = w - b.size - 2; b.vx = -Math.abs(b.vx); }
      if (b.y <= 2) { b.y = 2; b.vy = Math.abs(b.vy); }
      if (b.y + b.size >= h - 2) { b.y = h - b.size - 2; b.vy = -Math.abs(b.vy); }

      b.el.style.transform = `translate3d(${b.x}px, ${b.y}px, 0)`;
    }

    animationId = requestAnimationFrame(step);
  };
  animationId = requestAnimationFrame(step);
}

function stopBubbleLoop() {
  if (animationId) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }
}

function clampAllBubbles() {
  const rect = bubbleArena.getBoundingClientRect();
  bubbleObjects.forEach((b) => {
    if (!b.active) return;
    b.x = Math.max(2, Math.min(rect.width - b.size - 2, b.x));
    b.y = Math.max(2, Math.min(rect.height - b.size - 2, b.y));
  });
}

// ===== 문제 출제 및 정답 체크 =====
function nextQuestion() {
  clearSpeakTimer();

  // 화면에 실제로 남아있는(active === true) 물방울들 중에서만 정답을 뽑음!
  const activeBubbles = bubbleObjects.filter((b) => b.active);
  if (activeBubbles.length === 0) {
    finishGame();
    return;
  }

  const pick = activeBubbles[Math.floor(Math.random() * activeBubbles.length)];
  targetWord = pick.wordObj;
  feedbackToast.textContent = '소리를 듣고 물방울을 톡! 터트려요';

  speakTimer = setTimeout(() => {
    if (targetWord && gameScreen.classList.contains('active') && !isLocked) {
      speakWord(targetWord.word);
    }
  }, 260);
}

function handleBubbleClick(bubbleObj) {
  if (isLocked || !bubbleObj.active || !targetWord) return;
  unlockAudio();

  // uid 또는 같은 단어 문자열이 일치하면 정답 처리
  if (bubbleObj.wordObj.uid === targetWord.uid || bubbleObj.wordObj.word === targetWord.word) {
    isLocked = true;
    clearSpeakTimer();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();

    playCorrectSound();
    spawnParticles(bubbleObj.x + bubbleObj.size / 2, bubbleObj.y + bubbleObj.size / 2);

    // 1) 즉시 물방울 제거 & 비활성화
    bubbleObj.active = false;
    bubbleObj.el.style.display = 'none';
    bubbleObj.el.remove();

    // 2) 남은 목록에서 제거 및 카운트 +1
    remainingWords = remainingWords.filter((w) => w.uid !== bubbleObj.wordObj.uid);
    solvedCount += 1;
    updateProgress();

    // 3) 칭찬 팝업 표시
    popupEmoji.textContent = bubbleObj.wordObj.emoji;
    popupWord.textContent = bubbleObj.wordObj.word;
    popupMeaning.textContent = bubbleObj.wordObj.meaning;
    correctPopup.classList.remove('hidden');

    // 4) 다음 문제로 이동
    setTimeout(() => {
      correctPopup.classList.add('hidden');
      isLocked = false;
      nextQuestion();
    }, 1000);
  } else {
    // 오답 (부드러운 피드백)
    playWrongSound();
    feedbackToast.textContent = '다시 들어볼까? 😊';
    bubbleObj.el.classList.remove('wrong');
    void bubbleObj.el.offsetWidth;
    bubbleObj.el.classList.add('wrong');

    clearSpeakTimer();
    speakTimer = setTimeout(() => {
      if (targetWord && !isLocked) speakWord(targetWord.word);
    }, 350);
  }
}

// 별/하트 파티클 생성
function spawnParticles(cx, cy) {
  const icons = ['⭐', '✨', '💖', '🌟', '🫧'];
  for (let i = 0; i < 12; i++) {
    const p = document.createElement('span');
    p.className = 'particle';
    p.textContent = icons[i % icons.length];
    p.style.left = `${cx}px`;
    p.style.top = `${cy}px`;
    const angle = (Math.PI * 2 * i) / 12 + Math.random() * 0.3;
    const dist = 55 + Math.random() * 55;
    p.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    p.style.setProperty('--dy', `${Math.sin(angle) * dist}px`);
    bubbleArena.appendChild(p);
    setTimeout(() => p.remove(), 780);
  }
}

// ===== 게임 클리어 & 폭죽 애니메이션 =====
function finishGame() {
  clearSpeakTimer();
  stopBubbleLoop();
  const elapsedSec = Math.max(1, Math.floor((Date.now() - startTime) / 1000));
  const mins = Math.floor(elapsedSec / 60);
  const secs = elapsedSec % 60;

  document.getElementById('clear-day').textContent = `Day ${currentDay}`;
  document.getElementById('clear-time').textContent = mins > 0 ? `${mins}분 ${secs}초` : `${secs}초`;

  showScreen(clearScreen);
  startConfetti();
}

function startConfetti() {
  const canvas = document.getElementById('confetti-canvas');
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const colors = ['#ff7eb3', '#ffd166', '#4facfe', '#4cd964', '#a6c1ee', '#ff9a9e'];
  const pieces = Array.from({ length: 90 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * -canvas.height,
    r: 6 + Math.random() * 8,
    color: colors[Math.floor(Math.random() * colors.length)],
    vy: 2 + Math.random() * 3.5,
    vx: (Math.random() - 0.5) * 2
  }));

  const draw = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    pieces.forEach((p) => {
      p.y += p.vy;
      p.x += p.vx;
      if (p.y > canvas.height + 20) {
        p.y = -20;
        p.x = Math.random() * canvas.width;
      }
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    });
    confettiId = requestAnimationFrame(draw);
  };
  draw();
}

function stopConfetti() {
  if (confettiId) {
    cancelAnimationFrame(confettiId);
    confettiId = null;
  }
}

init();
