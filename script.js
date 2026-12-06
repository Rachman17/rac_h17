// ==================== VARIABEL STATE PERMAINAN ====================
let vocabularyBank = []; // Diisi otomatis dari kosakata.json
let lives = 3;
let correctScore = 0;
let elapsedSeconds = 0;
let timerInterval = null;
let currentWord = null;
let questionPool = [];
let wrongWords = [];
let isAnswering = false;
let sfxEnabled = true;

// ==================== REFERENSI ELEMEN DOM ====================
const homeScreen = document.getElementById("home-screen");
const gameScreen = document.getElementById("game-screen");
const gameoverScreen = document.getElementById("gameover-screen");

const btnStart = document.getElementById("btn-start");
const levelSelect = document.getElementById("hsk-level");
const difficultySelect = document.getElementById("difficulty-select");
const currentLevelBadge = document.getElementById("current-level-badge");
const livesDisplay = document.getElementById("lives-display");
const timerDisplay = document.getElementById("timer-display");
const scoreDisplay = document.getElementById("score-display");
const wordLevelInfo = document.getElementById("word-level-info");
const hanziDisplay = document.getElementById("hanzi-display");
const feedbackBanner = document.getElementById("feedback-banner");
const optionsGrid = document.getElementById("options-grid");
const btnToggleSfx = document.getElementById("btn-toggle-sfx");
const wrongWordsList = document.getElementById("wrong-words-list");

// ==================== BARU: HITUNG JUMLAH KATA SESUAI LEVEL HSK ====================
function updateStartButtonText() {
  if (vocabularyBank.length === 0) return;

  const selectedLevel = levelSelect.value;
  let totalWords = 0;

  if (selectedLevel === "all") {
    totalWords = vocabularyBank.length;
  } else {
    const levelNum = Number(selectedLevel);
    totalWords = vocabularyBank.filter(item => item.level === levelNum).length;
  }

  if (totalWords === 0) {
    btnStart.disabled = true;
    btnStart.textContent = "BELUM ADA KATA DI LEVEL INI";
  } else {
    btnStart.disabled = false;
    btnStart.textContent = `MULAI SIMULASI (${totalWords} KATA)`;
  }
}

// ==================== MEMUAT DATA DARI KOSAKATA.JSON ====================
async function loadVocabulary() {
  btnStart.disabled = true;
  btnStart.textContent = "MEMUAT KOSAKATA...";

  try {
    const response = await fetch("bank_kosakata.json");

    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }

    vocabularyBank = await response.json();

    // Tampilkan jumlah kata sesuai opsi HSK yang sedang terpilih
    updateStartButtonText();
  } catch (error) {
    console.error("Gagal memuat bank_kosakata.json:", error);
    btnStart.textContent = "GAGAL MEMUAT DATA";
    alert(
      "File bank_kosakata.json gagal dimuat.\n\n" +
      "Pastikan kamu menjalankan index.html menggunakan Live Server di VS Code."
    );
  }
}

// ==================== SISTEM SUARA (WEB SPEECH & WEB AUDIO) ====================
function speakHanzi(text) {
  if (!("speechSynthesis" in window)) {
    alert("Browser Anda tidak mendukung fitur suara otomatis.");
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "zh-CN";
  utterance.rate = 0.85;
  window.speechSynthesis.speak(utterance);
}

function playSoundEffect(type) {
  if (!sfxEnabled) return;

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  const ctx = new AudioCtx();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);

  const now = ctx.currentTime;

  switch (type) {
    case "correct":
      osc.type = "sine";
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.1);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.3);
      break;

    case "wrong":
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.linearRampToValueAtTime(110, now + 0.28);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.3);
      break;

    case "gameover":
      osc.type = "triangle";
      osc.frequency.setValueAtTime(300, now);
      osc.frequency.linearRampToValueAtTime(120, now + 0.6);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      osc.start(now);
      osc.stop(now + 0.65);
      break;
  }
}

// ==================== FUNGSI BANTUAN ====================
function shuffleArray(array) {
  const cloned = [...array];
  for (let i = cloned.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cloned[i], cloned[j]] = [cloned[j], cloned[i]];
  }
  return cloned;
}

function formatTime(totalSeconds) {
  const mins = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const secs = String(totalSeconds % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function showScreen(targetScreen) {
  [homeScreen, gameScreen, gameoverScreen].forEach(screen => {
    screen.classList.remove("active");
  });
  targetScreen.classList.add("active");
}

function updateHUD() {
  let hearts = "";
  for (let i = 0; i < 3; i++) {
    hearts += i < lives ? "❤️ " : "🖤 ";
  }
  livesDisplay.textContent = hearts.trim();
  scoreDisplay.textContent = correctScore;
}

function getEasyDistractors(targetWord) {
  const otherWords = vocabularyBank.filter(
    item => item.pinyin !== targetWord.pinyin
  );

  const shuffled = shuffleArray(otherWords);
  const randomPinyins = [];

  for (let i = 0; i < shuffled.length; i++) {
    const candidate = shuffled[i].pinyin;
    if (!randomPinyins.includes(candidate)) {
      randomPinyins.push(candidate);
    }
    if (randomPinyins.length === 3) {
      break;
    }
  }

  return randomPinyins;
}

// ==================== LOGIKA ALUR PERMAINAN ====================
function buildQuestionPool() {
  const selectedLevel = levelSelect.value;
  const modeLabel = difficultySelect.value.toUpperCase();

  if (selectedLevel === "all") {
    currentLevelBadge.textContent = `HSK 1–4 • ${modeLabel}`;
    questionPool = shuffleArray(vocabularyBank);
  } else {
    const levelNum = Number(selectedLevel);
    currentLevelBadge.textContent = `HSK ${levelNum} • ${modeLabel}`;
    const filtered = vocabularyBank.filter(item => item.level === levelNum);
    questionPool = shuffleArray(filtered);
  }
}

function startTimer() {
  clearInterval(timerInterval);
  elapsedSeconds = 0;
  timerDisplay.textContent = "00:00";

  timerInterval = setInterval(() => {
    elapsedSeconds++;
    timerDisplay.textContent = formatTime(elapsedSeconds);
  }, 1000);
}

function stopTimer() {
  clearInterval(timerInterval);
}

function startGame() {
  if (vocabularyBank.length === 0) return;

  lives = 3;
  correctScore = 0;
  wrongWords = [];
  isAnswering = false;

  buildQuestionPool();
  updateHUD();
  startTimer();
  showScreen(gameScreen);
  loadNextQuestion();
}

function loadNextQuestion() {
  isAnswering = false;

  if (questionPool.length === 0) {
    buildQuestionPool();
  }

  currentWord = questionPool.pop();

  hanziDisplay.textContent = currentWord.hanzi;
  wordLevelInfo.textContent = `MATERI: HSK ${currentWord.level} (${difficultySelect.value.toUpperCase()})`;
  feedbackBanner.className = "feedback-banner";
  feedbackBanner.textContent = "Pilih Pinyin yang tepat untuk karakter di atas";

  let distractorsList = [];
  if (difficultySelect.value === "easy") {
    distractorsList = getEasyDistractors(currentWord);
  } else {
    distractorsList = currentWord.distractors;
  }

  const choices = shuffleArray([currentWord.pinyin, ...distractorsList]);

  optionsGrid.innerHTML = "";
  choices.forEach(pinyinText => {
    const btn = document.createElement("button");
    btn.className = "option-btn";
    btn.textContent = pinyinText;
    btn.addEventListener("click", () => handleAnswer(btn, pinyinText));
    optionsGrid.appendChild(btn);
  });

  speakHanzi(currentWord.hanzi);
}

function handleAnswer(selectedButton, selectedPinyin) {
  if (isAnswering) return;
  isAnswering = true;

  const allButtons = document.querySelectorAll(".option-btn");
  allButtons.forEach(btn => (btn.disabled = true));

  if (selectedPinyin === currentWord.pinyin) {
    correctScore++;
    selectedButton.classList.add("correct-choice");
    feedbackBanner.className = "feedback-banner correct";
    feedbackBanner.textContent = `✔ Benar! "${currentWord.hanzi}" (${currentWord.pinyin}) = ${currentWord.meaning}`;
    playSoundEffect("correct");
  } else {
    lives--;
    wrongWords.push(currentWord);
    selectedButton.classList.add("wrong-choice");
    feedbackBanner.className = "feedback-banner wrong";
    feedbackBanner.textContent = `✘ Salah! Jawaban tepat: ${currentWord.pinyin} (${currentWord.meaning})`;
    playSoundEffect("wrong");

    allButtons.forEach(btn => {
      if (btn.textContent === currentWord.pinyin) {
        btn.classList.add("correct-choice");
      }
    });
  }

  updateHUD();

  setTimeout(() => {
    if (lives <= 0) {
      triggerGameOver();
    } else {
      loadNextQuestion();
    }
  }, 2000);
}

function renderWrongWords() {
  wrongWordsList.innerHTML = "";

  wrongWords.forEach(item => {
    const card = document.createElement("div");
    card.className = "wrong-word-item";

    card.innerHTML = `
      <div class="wrong-word-left">
        <span class="wrong-hanzi">${item.hanzi}</span>
        <div class="wrong-details">
          <span class="wrong-pinyin">
            ${item.pinyin}
            <span class="wrong-level-pill">HSK ${item.level}</span>
          </span>
          <span class="wrong-meaning">${item.meaning}</span>
        </div>
      </div>
      <button class="btn-mini-audio" title="Dengar Pelafalan ${item.hanzi}">🔊</button>
    `;

    const audioBtn = card.querySelector(".btn-mini-audio");
    audioBtn.addEventListener("click", () => speakHanzi(item.hanzi));

    wrongWordsList.appendChild(card);
  });
}

function triggerGameOver() {
  stopTimer();
  playSoundEffect("gameover");

  document.getElementById("final-score").textContent = correctScore;
  document.getElementById("final-time").textContent = formatTime(elapsedSeconds);

  const rankMessage = document.getElementById("rank-message");
  if (correctScore >= 15) {
    rankMessage.textContent = "Luar biasa! Penguasaan nada HSK Anda sangat tajam.";
  } else if (correctScore >= 7) {
    rankMessage.textContent = "Bagus! Terus latih kepekaan nada Pinyin Anda.";
  } else {
    rankMessage.textContent = "Jangan menyerah! Dengarkan ulang kata di bawah untuk menghafal nadanya.";
  }

  renderWrongWords();
  showScreen(gameoverScreen);
}

function returnToHome() {
  stopTimer();
  window.speechSynthesis.cancel();
  showScreen(homeScreen);
}

// ==================== EVENT LISTENERS ====================
// BARU: Update angka jumlah kata setiap kali pilihan level HSK diganti
levelSelect.addEventListener("change", updateStartButtonText);

btnStart.addEventListener("click", startGame);
document.getElementById("btn-restart").addEventListener("click", startGame);
document.getElementById("btn-home").addEventListener("click", returnToHome);
document.getElementById("btn-gameover-home").addEventListener("click", returnToHome);

document.getElementById("btn-speak").addEventListener("click", () => {
  if (currentWord) speakHanzi(currentWord.hanzi);
});

btnToggleSfx.addEventListener("click", () => {
  sfxEnabled = !sfxEnabled;
  btnToggleSfx.textContent = sfxEnabled ? "🔔 Efek Suara: ON" : "🔕 Efek Suara: OFF";
});

document.addEventListener("keydown", event => {
  if (event.code === "Space" && gameScreen.classList.contains("active")) {
    event.preventDefault();
    if (currentWord) speakHanzi(currentWord.hanzi);
  }
});

// ==================== INISIALISASI AWAL ====================
loadVocabulary();