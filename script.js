// ==================== VARIABEL STATE PERMAINAN ====================
let vocabularyBank = []; // Diisi otomatis dari kosakata.json
let lives = 3;
let correctScore = 0;
let answeredCount = 0;
let totalQuestions = 0;
let elapsedSeconds = 0;
let timerInterval = null;
let currentWord = null;
let questionPool = [];
let wrongWords = [];
let isAnswering = false;
let sfxEnabled = true;
let activeLibraryLevel = "all"; // Filter level aktif pada sidebar library

// ==================== REFERENSI ELEMEN DOM ====================
const homeScreen = document.getElementById("home-screen");
const gameScreen = document.getElementById("game-screen");
const gameoverScreen = document.getElementById("gameover-screen");

const btnStart = document.getElementById("btn-start");
const btnOpenLibrary = document.getElementById("btn-open-library");
const levelSelect = document.getElementById("hsk-level");
const difficultySelect = document.getElementById("difficulty-select");
const currentLevelBadge = document.getElementById("current-level-badge");
const livesDisplay = document.getElementById("lives-display");
const timerDisplay = document.getElementById("timer-display");
const scoreDisplay = document.getElementById("score-display");
const wordLevelInfo = document.getElementById("word-level-info");
const progressInfo = document.getElementById("progress-info");
const hanziDisplay = document.getElementById("hanzi-display");
const feedbackBanner = document.getElementById("feedback-banner");
const optionsGrid = document.getElementById("options-grid");
const btnToggleSfx = document.getElementById("btn-toggle-sfx");
const wrongWordsList = document.getElementById("wrong-words-list");

// Elemen khusus mode Tulis Hanzi
const writeArea = document.getElementById("write-area");
const hanziInput = document.getElementById("hanzi-input");
const btnSubmitHanzi = document.getElementById("btn-submit-hanzi");
const btnSkipWord = document.getElementById("btn-skip-word");

// Elemen khusus Sidebar Library
const librarySidebar = document.getElementById("library-sidebar");
const libraryBackdrop = document.getElementById("library-backdrop");
const btnCloseLibrary = document.getElementById("btn-close-library");
const libraryTabs = document.querySelectorAll(".lib-tab");
const librarySearch = document.getElementById("library-search");
const libraryCountInfo = document.getElementById("library-count-info");
const libraryList = document.getElementById("library-list");

// ==================== HITUNG JUMLAH KATA SESUAI LEVEL HSK ====================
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
    updateStartButtonText();

    // Aktifkan tombol Library setelah kosakata berhasil dimuat
    btnOpenLibrary.disabled = false;
    btnOpenLibrary.textContent = `📚 LIHAT LIBRARY (${vocabularyBank.length} KATA)`;
  } catch (error) {
    console.error("Gagal memuat kosakata.json:", error);
    btnStart.textContent = "GAGAL MEMUAT DATA";
    alert(
      "File kosakata.json gagal dimuat.\n\n" +
      "Pastikan kamu menjalankan index.html menggunakan Live Server di VS Code."
    );
  }
}

// ==================== SIDEBAR LIBRARY KOSAKATA ====================
function normalizePinyin(text) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function setActiveLibraryTab(levelValue) {
  activeLibraryLevel = levelValue;
  libraryTabs.forEach(tab => {
    tab.classList.toggle("active", tab.dataset.level === levelValue);
  });
}

function renderLibrary() {
  const keyword = librarySearch.value.trim().toLowerCase();
  const normalizedKeyword = normalizePinyin(keyword);

  // 1. Saring berdasarkan tab level HSK
  let filtered = vocabularyBank;
  if (activeLibraryLevel !== "all") {
    const levelNum = Number(activeLibraryLevel);
    filtered = filtered.filter(item => item.level === levelNum);
  }

  // 2. Saring berdasarkan kata kunci pencarian (Hanzi, Pinyin, atau Arti)
  if (keyword !== "") {
    filtered = filtered.filter(item => {
      const matchHanzi = item.hanzi.includes(keyword);
      const matchPinyin =
        item.pinyin.toLowerCase().includes(keyword) ||
        normalizePinyin(item.pinyin).includes(normalizedKeyword);
      const matchMeaning = item.meaning.toLowerCase().includes(keyword);
      return matchHanzi || matchPinyin || matchMeaning;
    });
  }

  const labelLevel =
    activeLibraryLevel === "all" ? "Semua Level HSK 1–4" : `HSK ${activeLibraryLevel}`;
  libraryCountInfo.textContent = `Menampilkan ${filtered.length} kosakata (${labelLevel})`;

  libraryList.innerHTML = "";

  if (filtered.length === 0) {
    libraryList.innerHTML = `
      <div class="library-empty">
        Kosakata tidak ditemukan untuk filter atau kata kunci tersebut.
      </div>
    `;
    return;
  }

  filtered.forEach(item => {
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

    libraryList.appendChild(card);
  });
}

function openLibrary() {
  if (vocabularyBank.length === 0) return;

  // Sinkronkan tab awal dengan pilihan level HSK pada halaman depan
  setActiveLibraryTab(levelSelect.value);
  librarySearch.value = "";
  renderLibrary();

  librarySidebar.classList.add("open");
  libraryBackdrop.classList.add("open");
  librarySidebar.setAttribute("aria-hidden", "false");
}

function closeLibrary() {
  librarySidebar.classList.remove("open");
  libraryBackdrop.classList.remove("open");
  librarySidebar.setAttribute("aria-hidden", "true");
  window.speechSynthesis.cancel();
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

    case "complete":
      osc.type = "sine";
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.12);
      osc.frequency.setValueAtTime(783.99, now + 0.24);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.start(now);
      osc.stop(now + 0.55);
      break;
  }
}

// ==================== FUNGSI BANTUAN ====================
function isWriteMode() {
  return difficultySelect.value === "write";
}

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
  let modeLabel = difficultySelect.value.toUpperCase();
  if (isWriteMode()) {
    modeLabel = "TULIS HANZI";
  }

  if (selectedLevel === "all") {
    currentLevelBadge.textContent = `HSK 1–4 • ${modeLabel}`;
    questionPool = shuffleArray(vocabularyBank);
  } else {
    const levelNum = Number(selectedLevel);
    currentLevelBadge.textContent = `HSK ${levelNum} • ${modeLabel}`;
    const filtered = vocabularyBank.filter(item => item.level === levelNum);
    questionPool = shuffleArray(filtered);
  }

  totalQuestions = questionPool.length;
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

  closeLibrary();
  lives = 3;
  correctScore = 0;
  answeredCount = 0;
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
    triggerEndGame();
    return;
  }

  currentWord = questionPool.pop();
  progressInfo.textContent = `Soal ${answeredCount + 1} dari ${totalQuestions}`;
  feedbackBanner.className = "feedback-banner";

  if (isWriteMode()) {
    wordLevelInfo.textContent = `MATERI: HSK ${currentWord.level} (TULIS HANZI)`;
    hanziDisplay.classList.add("meaning-prompt");
    hanziDisplay.textContent = currentWord.meaning;
    feedbackBanner.textContent = "Ketik karakter Hanzi yang sesuai dengan arti di atas";

    optionsGrid.classList.add("hidden");
    writeArea.classList.remove("hidden");

    hanziInput.value = "";
    hanziInput.disabled = false;
    btnSubmitHanzi.disabled = false;
    btnSkipWord.disabled = false;
    hanziInput.focus();
  } else {
    wordLevelInfo.textContent = `MATERI: HSK ${currentWord.level} (${difficultySelect.value.toUpperCase()})`;
    hanziDisplay.classList.remove("meaning-prompt");
    hanziDisplay.textContent = currentWord.hanzi;
    feedbackBanner.textContent = "Pilih Pinyin yang tepat untuk karakter di atas";

    writeArea.classList.add("hidden");
    optionsGrid.classList.remove("hidden");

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
}

// ==================== PENANGANAN JAWABAN MODE PILIHAN GANDA ====================
function handleAnswer(selectedButton, selectedPinyin) {
  if (isAnswering) return;
  isAnswering = true;
  answeredCount++;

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
    if (lives <= 0 || questionPool.length === 0) {
      triggerEndGame();
    } else {
      loadNextQuestion();
    }
  }, 1500);
}

// ==================== PENANGANAN JAWABAN & GANTI SOAL MODE TULIS HANZI ====================
function handleWriteSubmit() {
  if (isAnswering || !isWriteMode()) return;

  const userAnswer = hanziInput.value.replace(/\s+/g, "").trim();

  if (userAnswer === "") {
    feedbackBanner.className = "feedback-banner wrong";
    feedbackBanner.textContent = "Ketik karakter Hanzi terlebih dahulu sebelum mengirim!";
    hanziInput.focus();
    return;
  }

  isAnswering = true;
  answeredCount++;
  hanziInput.disabled = true;
  btnSubmitHanzi.disabled = true;
  btnSkipWord.disabled = true;

  if (userAnswer === currentWord.hanzi) {
    correctScore++;
    feedbackBanner.className = "feedback-banner correct";
    feedbackBanner.textContent = `✔ Tepat! "${currentWord.hanzi}" (${currentWord.pinyin}) = ${currentWord.meaning}`;
    playSoundEffect("correct");
  } else {
    lives--;
    wrongWords.push(currentWord);
    feedbackBanner.className = "feedback-banner wrong";
    feedbackBanner.textContent = `✘ Kurang tepat! Jawaban benar: ${currentWord.hanzi} (${currentWord.pinyin})`;
    playSoundEffect("wrong");
  }

  speakHanzi(currentWord.hanzi);
  updateHUD();

  setTimeout(() => {
    if (lives <= 0 || questionPool.length === 0) {
      triggerEndGame();
    } else {
      loadNextQuestion();
    }
  }, 1600);
}

function handleSkipWord() {
  if (isAnswering || !isWriteMode()) return;

  isAnswering = true;
  answeredCount++;
  lives--;
  wrongWords.push(currentWord);

  hanziInput.disabled = true;
  btnSubmitHanzi.disabled = true;
  btnSkipWord.disabled = true;

  feedbackBanner.className = "feedback-banner wrong";
  feedbackBanner.textContent = `⏭ Soal diganti (-1 ❤️)! Jawaban: ${currentWord.hanzi} (${currentWord.pinyin})`;
  playSoundEffect("wrong");
  speakHanzi(currentWord.hanzi);
  updateHUD();

  setTimeout(() => {
    if (lives <= 0 || questionPool.length === 0) {
      triggerEndGame();
    } else {
      loadNextQuestion();
    }
  }, 1600);
}

// ==================== LAYAR EVALUASI AKHIR ====================
function renderWrongWords() {
  wrongWordsList.innerHTML = "";

  if (wrongWords.length === 0) {
    wrongWordsList.innerHTML = `
      <p class="empty-review-msg">
        🎉 Luar biasa! Semua soal berhasil dijawab tanpa kesalahan.
      </p>
    `;
    return;
  }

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

function triggerEndGame() {
  stopTimer();

  const finalGrade =
    totalQuestions > 0 ? Math.round((correctScore / totalQuestions) * 100) : 0;

  const endBadge = document.getElementById("end-badge");
  const endTitle = document.getElementById("end-title");
  const rankMessage = document.getElementById("rank-message");

  if (lives <= 0) {
    playSoundEffect("gameover");
    endBadge.className = "badge-danger";
    endBadge.textContent = "ENERGI HABIS // SIMULASI BERHENTI";
    endTitle.className = "gameover-title";
    endTitle.textContent = "GAME OVER";
  } else {
    playSoundEffect("complete");
    endBadge.className = "badge-success";
    endBadge.textContent = "SELURUH SOAL SELESAI // MISI TUNTAS";
    endTitle.className = "complete-title";
    endTitle.textContent = "SIMULASI SELESAI";
  }

  document.getElementById("final-grade").textContent = `${finalGrade} / 100`;
  document.getElementById("final-answered").textContent = `${answeredCount} / ${totalQuestions}`;
  document.getElementById("final-score").textContent = `${correctScore} Benar`;
  document.getElementById("final-time").textContent = formatTime(elapsedSeconds);

  if (finalGrade >= 85) {
    rankMessage.textContent = "Sangat memuaskan! Penguasaan kosakata HSK Anda sudah sangat kuat.";
  } else if (finalGrade >= 70) {
    rankMessage.textContent = "Bagus! Sedikit lagi mencapai penguasaan penuh pada level ini.";
  } else if (finalGrade >= 50) {
    rankMessage.textContent = "Cukup baik! Pelajari ulang daftar kata di bawah untuk meningkatkan nilai.";
  } else {
    rankMessage.textContent = "Jangan menyerah! Gunakan tombol suara untuk melatih ingatan kata.";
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
levelSelect.addEventListener("change", updateStartButtonText);

btnStart.addEventListener("click", startGame);
document.getElementById("btn-restart").addEventListener("click", startGame);
document.getElementById("btn-home").addEventListener("click", returnToHome);
document.getElementById("btn-gameover-home").addEventListener("click", returnToHome);

// Event Sidebar Library
btnOpenLibrary.addEventListener("click", openLibrary);
btnCloseLibrary.addEventListener("click", closeLibrary);
libraryBackdrop.addEventListener("click", closeLibrary);

libraryTabs.forEach(tab => {
  tab.addEventListener("click", () => {
    setActiveLibraryTab(tab.dataset.level);
    renderLibrary();
  });
});

librarySearch.addEventListener("input", renderLibrary);

// Event Audio & Mode Tulis Hanzi
document.getElementById("btn-speak").addEventListener("click", () => {
  if (currentWord) speakHanzi(currentWord.hanzi);
});

btnToggleSfx.addEventListener("click", () => {
  sfxEnabled = !sfxEnabled;
  btnToggleSfx.textContent = sfxEnabled ? "🔔 Efek Suara: ON" : "🔕 Efek Suara: OFF";
});

btnSubmitHanzi.addEventListener("click", handleWriteSubmit);
btnSkipWord.addEventListener("click", handleSkipWord);

hanziInput.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.isComposing) {
    event.preventDefault();
    handleWriteSubmit();
  }
});

// Shortcut Spasi & Escape
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && librarySidebar.classList.contains("open")) {
    closeLibrary();
    return;
  }

  if (
    event.code === "Space" &&
    gameScreen.classList.contains("active") &&
    document.activeElement !== hanziInput
  ) {
    event.preventDefault();
    if (currentWord) speakHanzi(currentWord.hanzi);
  }
});

// ==================== INISIALISASI AWAL ====================
loadVocabulary();