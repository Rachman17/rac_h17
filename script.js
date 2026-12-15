// ==================== KONSTANTA PENYIMPANAN SESI ANDROID ====================
const STORAGE_KEY = "hanzi_nexus_active_session";
const MATCH_STAGE_SIZE = 8; // 8 baris x 3 kolom (Hanzi, Pinyin, Terjemahan)

// ==================== VARIABEL STATE PERMAINAN ====================
let vocabularyBank = []; // Diisi otomatis dari kosakata.json
let lives = 3;
let correctScore = 0;
let answeredCount = 0;
let totalQuestions = 0;
let elapsedSeconds = 0;
let gameStartTime = null;
let timerInterval = null;
let currentWord = null;
let questionPool = [];
let wrongWords = [];
let isAnswering = false;
let sfxEnabled = true;
let activeLibraryLevel = "all";

// Variabel State khusus Mode Cocokkan Kartu (3x8)
let stageNumber = 0;
let stageWords = [];
let stageColumnOrders = { hanzi: [], pinyin: [], meaning: [] };
let matchedUids = [];
let selectedMatch = { hanzi: null, pinyin: null, meaning: null };
let isCheckingMatch = false;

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
const hanziStage = document.getElementById("hanzi-stage");
const hanziDisplay = document.getElementById("hanzi-display");
const feedbackBanner = document.getElementById("feedback-banner");
const optionsGrid = document.getElementById("options-grid");
const btnToggleSfx = document.getElementById("btn-toggle-sfx");
const wrongWordsList = document.getElementById("wrong-words-list");
const btnNextQuestion = document.getElementById("btn-next-question");

// Elemen khusus mode Tulis Hanzi
const writeArea = document.getElementById("write-area");
const hanziInput = document.getElementById("hanzi-input");
const btnSubmitHanzi = document.getElementById("btn-submit-hanzi");
const btnSkipWord = document.getElementById("btn-skip-word");

// Elemen khusus mode Cocokkan 3x8
const matchBoardArea = document.getElementById("match-board-area");
const matchGrid = document.getElementById("match-grid");

// Elemen khusus Sidebar Library
const librarySidebar = document.getElementById("library-sidebar");
const libraryBackdrop = document.getElementById("library-backdrop");
const btnCloseLibrary = document.getElementById("btn-close-library");
const libraryTabs = document.querySelectorAll(".lib-tab");
const librarySearch = document.getElementById("library-search");
const libraryCountInfo = document.getElementById("library-count-info");
const libraryList = document.getElementById("library-list");

// ==================== AUTO-SAVE & RESTORE SESI (SUPPORT ANDROID BACKGROUND) ====================
function saveGameState(pendingNext = false) {
  if (!gameScreen.classList.contains("active")) return;
  if (!isMatchMode() && !currentWord) return;
  if (isMatchMode() && stageWords.length === 0) return;

  const sessionData = {
    active: true,
    pendingNext,
    level: levelSelect.value,
    difficulty: difficultySelect.value,
    lives,
    correctScore,
    answeredCount,
    totalQuestions,
    gameStartTime,
    currentWord,
    questionPool,
    wrongWords,
    // State khusus mode Cocokkan 3x8
    stageNumber,
    stageWords,
    stageColumnOrders,
    matchedUids
  };

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessionData));
  } catch (err) {
    console.warn("Gagal menyimpan sesi permainan:", err);
  }
}

function clearGameState() {
  localStorage.removeItem(STORAGE_KEY);
}

function restoreGameState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return false;

  try {
    const state = JSON.parse(raw);
    if (!state || !state.active) {
      clearGameState();
      return false;
    }

    levelSelect.value = state.level || "all";
    difficultySelect.value = state.difficulty || "easy";
    updateStartButtonText();

    lives = state.lives;
    correctScore = state.correctScore;
    answeredCount = state.answeredCount;
    totalQuestions = state.totalQuestions;
    gameStartTime = state.gameStartTime || Date.now();
    currentWord = state.currentWord;
    questionPool = Array.isArray(state.questionPool) ? state.questionPool : [];
    wrongWords = Array.isArray(state.wrongWords) ? state.wrongWords : [];

    updateLevelBadge();
    updateHUD();
    startTimer(true);
    showScreen(gameScreen);

    if (isMatchMode()) {
      stageNumber = state.stageNumber || 1;
      stageWords = Array.isArray(state.stageWords) ? state.stageWords : [];
      stageColumnOrders = state.stageColumnOrders || { hanzi: [], pinyin: [], meaning: [] };
      matchedUids = Array.isArray(state.matchedUids) ? state.matchedUids : [];
      selectedMatch = { hanzi: null, pinyin: null, meaning: null };
      isCheckingMatch = false;

      if (stageWords.length === 0) {
        loadNextMatchStage();
      } else {
        renderMatchBoard();
      }
      return true;
    }

    if (!currentWord) {
      clearGameState();
      return false;
    }

    if (state.pendingNext) {
      if (lives <= 0 || questionPool.length === 0) {
        triggerEndGame();
      } else {
        loadNextQuestion();
      }
    } else {
      renderCurrentQuestion(false);
    }

    return true;
  } catch (err) {
    console.error("Gagal memulihkan sesi sebelumnya:", err);
    clearGameState();
    return false;
  }
}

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
    if (isMatchMode()) {
      const stages = Math.ceil(totalWords / MATCH_STAGE_SIZE);
      btnStart.textContent = `MULAI SIMULASI (${totalWords} KATA • ${stages} STAGE)`;
    } else {
      btnStart.textContent = `MULAI SIMULASI (${totalWords} KATA)`;
    }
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

    const rawData = await response.json();
    // Beri ID unik (uid) tiap kata agar akurat saat pencocokan papan 3x8
    vocabularyBank = rawData.map((item, index) => ({
      ...item,
      uid: index
    }));

    updateStartButtonText();

    btnOpenLibrary.disabled = false;
    btnOpenLibrary.textContent = `📚 LIHAT LIBRARY (${vocabularyBank.length} KATA)`;

    restoreGameState();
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

  let filtered = vocabularyBank;
  if (activeLibraryLevel !== "all") {
    const levelNum = Number(activeLibraryLevel);
    filtered = filtered.filter(item => item.level === levelNum);
  }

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
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

// ==================== SISTEM SUARA (WEB SPEECH & WEB AUDIO) ====================
function speakHanzi(text) {
  if (!("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "zh-CN";
    utterance.rate = 0.85;
    window.speechSynthesis.speak(utterance);
  } catch (err) {
    console.warn("Pemutaran suara dilewati:", err);
  }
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

function isMatchMode() {
  return difficultySelect.value === "match";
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

function updateLevelBadge() {
  const selectedLevel = levelSelect.value;
  let modeLabel = difficultySelect.value.toUpperCase();
  if (isWriteMode()) {
    modeLabel = "TULIS HANZI";
  } else if (isMatchMode()) {
    modeLabel = "COCOKKAN 3×8";
  }

  if (selectedLevel === "all") {
    currentLevelBadge.textContent = `HSK 1–4 • ${modeLabel}`;
  } else {
    currentLevelBadge.textContent = `HSK ${Number(selectedLevel)} • ${modeLabel}`;
  }
}

function updateHUD() {
  let hearts = "";
  for (let i = 0; i < 3; i++) {
    hearts += i < lives ? "❤️ " : "🖤 ";
  }
  livesDisplay.textContent = hearts.trim();
  scoreDisplay.textContent = correctScore;
}

function addUniqueWrongWord(wordObj) {
  if (!wordObj) return;
  const alreadyExists = wrongWords.some(item => item.uid === wordObj.uid);
  if (!alreadyExists) {
    wrongWords.push(wordObj);
  }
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

// ==================== KONTROL TOMBOL SOAL SELANJUTNYA ====================
function showNextButton() {
  if (lives <= 0 || questionPool.length === 0) {
    btnNextQuestion.textContent = "LIHAT HASIL AKHIR ➔";
  } else {
    btnNextQuestion.textContent = "SOAL SELANJUTNYA ➔";
  }
  btnNextQuestion.classList.remove("hidden");
}

function handleNextStep() {
  if (!isAnswering || isMatchMode()) return;
  btnNextQuestion.classList.add("hidden");

  if (lives <= 0 || questionPool.length === 0) {
    triggerEndGame();
  } else {
    loadNextQuestion();
  }
}

// ==================== LOGIKA ALUR PERMAINAN ====================
function buildQuestionPool() {
  const selectedLevel = levelSelect.value;
  updateLevelBadge();

  if (selectedLevel === "all") {
    questionPool = shuffleArray(vocabularyBank);
  } else {
    const levelNum = Number(selectedLevel);
    const filtered = vocabularyBank.filter(item => item.level === levelNum);
    questionPool = shuffleArray(filtered);
  }

  totalQuestions = questionPool.length;
}

function updateTimerDisplay() {
  if (!gameStartTime) return;
  elapsedSeconds = Math.max(0, Math.floor((Date.now() - gameStartTime) / 1000));
  timerDisplay.textContent = formatTime(elapsedSeconds);
}

function startTimer(resumeExisting = false) {
  clearInterval(timerInterval);
  if (!resumeExisting) {
    gameStartTime = Date.now();
  }
  updateTimerDisplay();
  timerInterval = setInterval(updateTimerDisplay, 1000);
}

function stopTimer() {
  clearInterval(timerInterval);
}

function startGame() {
  if (vocabularyBank.length === 0) return;

  closeLibrary();
  clearGameState();
  lives = 3;
  correctScore = 0;
  answeredCount = 0;
  wrongWords = [];
  isAnswering = false;
  stageNumber = 0;
  stageWords = [];
  matchedUids = [];
  selectedMatch = { hanzi: null, pinyin: null, meaning: null };
  isCheckingMatch = false;

  btnNextQuestion.classList.add("hidden");

  buildQuestionPool();
  updateHUD();
  startTimer(false);
  showScreen(gameScreen);

  if (isMatchMode()) {
    loadNextMatchStage();
  } else {
    loadNextQuestion();
  }
}

// ==================== MODE COCOKKAN KARTU (3 KOLOM x 8 BARIS) ====================
function loadNextMatchStage() {
  if (questionPool.length === 0) {
    triggerEndGame();
    return;
  }

  stageNumber++;
  const batchCount = Math.min(MATCH_STAGE_SIZE, questionPool.length);
  stageWords = questionPool.splice(0, batchCount);
  matchedUids = [];
  selectedMatch = { hanzi: null, pinyin: null, meaning: null };
  isCheckingMatch = false;

  const uids = stageWords.map(item => item.uid);
  stageColumnOrders = {
    hanzi: shuffleArray(uids),
    pinyin: shuffleArray(uids),
    meaning: shuffleArray(uids)
  };

  saveGameState(false);
  renderMatchBoard();
}

function renderMatchBoard() {
  // Sembunyikan elemen soal tunggal, tampilkan papan 3x8
  hanziStage.classList.add("hidden");
  optionsGrid.classList.add("hidden");
  writeArea.classList.add("hidden");
  btnNextQuestion.classList.add("hidden");
  matchBoardArea.classList.remove("hidden");

  const totalStages = Math.ceil(totalQuestions / MATCH_STAGE_SIZE);
  wordLevelInfo.textContent = `STAGE ${stageNumber} DARI ${totalStages} (${stageWords.length} PASANG)`;
  progressInfo.textContent = `Cocok: ${correctScore} / ${totalQuestions} Kata`;
  feedbackBanner.className = "feedback-banner";
  feedbackBanner.textContent = "Pilih 1 Hanzi, 1 Pinyin, dan 1 Terjemahan yang saling cocok";

  matchGrid.innerHTML = "";
  const wordMap = new Map(stageWords.map(item => [item.uid, item]));
  const rowCount = stageWords.length;

  for (let row = 0; row < rowCount; row++) {
    const columns = [
      { type: "hanzi", uid: stageColumnOrders.hanzi[row] },
      { type: "pinyin", uid: stageColumnOrders.pinyin[row] },
      { type: "meaning", uid: stageColumnOrders.meaning[row] }
    ];

    columns.forEach(col => {
      const wordObj = wordMap.get(col.uid);
      const card = document.createElement("button");
      card.type = "button";
      card.className = `match-card col-${col.type}`;
      card.dataset.col = col.type;
      card.dataset.uid = String(col.uid);

      if (col.type === "hanzi") {
        card.textContent = wordObj.hanzi;
      } else if (col.type === "pinyin") {
        card.textContent = wordObj.pinyin;
      } else {
        card.textContent = wordObj.meaning;
      }

      if (matchedUids.includes(col.uid)) {
        card.classList.add("matched-vanish");
        card.disabled = true;
      }

      card.addEventListener("click", () => handleMatchCardClick(card, col.type, wordObj));
      matchGrid.appendChild(card);
    });
  }
}

function handleMatchCardClick(cardEl, colType, wordObj) {
  if (isCheckingMatch || cardEl.classList.contains("matched-vanish")) return;

  // Putar pelafalan Mandarin saat pemain menekan kartu Hanzi
  if (colType === "hanzi") {
    speakHanzi(wordObj.hanzi);
  }

  // Jika kartu yang sama diklik ulang, batalkan pilihan pada kolom tersebut
  if (selectedMatch[colType] && selectedMatch[colType].uid === wordObj.uid) {
    cardEl.classList.remove("selected");
    selectedMatch[colType] = null;
    return;
  }

  // Hapus sorotan pilihan sebelumnya pada kolom yang sama
  matchGrid
    .querySelectorAll(`.match-card[data-col="${colType}"]`)
    .forEach(btn => btn.classList.remove("selected"));

  cardEl.classList.add("selected");
  selectedMatch[colType] = { uid: wordObj.uid, el: cardEl, word: wordObj };

  // Evaluasi otomatis begitu ketiga kolom (Hanzi, Pinyin, Terjemahan) terisi
  if (selectedMatch.hanzi && selectedMatch.pinyin && selectedMatch.meaning) {
    evaluateMatchSelection();
  }
}

function evaluateMatchSelection() {
  isCheckingMatch = true;

  const hSel = selectedMatch.hanzi;
  const pSel = selectedMatch.pinyin;
  const mSel = selectedMatch.meaning;
  const chosenCards = [hSel.el, pSel.el, mSel.el];

  const isExactMatch = hSel.uid === pSel.uid && pSel.uid === mSel.uid;

  if (isExactMatch) {
    const matchedWord = hSel.word;
    correctScore++;
    answeredCount++;
    matchedUids.push(matchedWord.uid);

    chosenCards.forEach(el => {
      el.classList.remove("selected");
      el.classList.add("match-correct");
      el.disabled = true;
    });

    feedbackBanner.className = "feedback-banner correct";
    feedbackBanner.textContent = `✔ Cocok! "${matchedWord.hanzi}" (${matchedWord.pinyin}) = ${matchedWord.meaning}`;
    progressInfo.textContent = `Cocok: ${correctScore} / ${totalQuestions} Kata`;

    playSoundEffect("correct");
    speakHanzi(matchedWord.hanzi);
    updateHUD();
    saveGameState(false);

    setTimeout(() => {
      // Hilangkan ketiga kartu kolom yang sudah cocok dari papan
      chosenCards.forEach(el => {
        el.classList.remove("match-correct");
        el.classList.add("matched-vanish");
      });

      selectedMatch = { hanzi: null, pinyin: null, meaning: null };
      isCheckingMatch = false;

      // Cek apakah seluruh pasangan pada stage ini sudah bersih
      if (matchedUids.length === stageWords.length) {
        if (questionPool.length === 0) {
          triggerEndGame();
        } else {
          feedbackBanner.className = "feedback-banner correct";
          feedbackBanner.textContent = `🎉 Stage ${stageNumber} selesai! Memuat kosakata berikutnya...`;
          setTimeout(() => {
            if (gameScreen.classList.contains("active") && isMatchMode()) {
              loadNextMatchStage();
            }
          }, 700);
        }
      }
    }, 320);
  } else {
    lives--;
    addUniqueWrongWord(hSel.word);

    chosenCards.forEach(el => {
      el.classList.remove("selected");
      el.classList.add("match-wrong");
    });

    feedbackBanner.className = "feedback-banner wrong";
    feedbackBanner.textContent = `✘ Tidak cocok! "${hSel.word.hanzi}" bukan pasangan "${pSel.word.pinyin}" / "${mSel.word.meaning}" (-1 ❤️)`;

    playSoundEffect("wrong");
    updateHUD();
    saveGameState(false);

    setTimeout(() => {
      chosenCards.forEach(el => el.classList.remove("match-wrong"));
      selectedMatch = { hanzi: null, pinyin: null, meaning: null };
      isCheckingMatch = false;

      if (lives <= 0) {
        triggerEndGame();
      }
    }, 600);
  }
}

// ==================== MODE SOAL TUNGGAL (EASY, HARD, TULIS HANZI) ====================
function renderCurrentQuestion(shouldSpeak = true) {
  isAnswering = false;
  matchBoardArea.classList.add("hidden");
  hanziStage.classList.remove("hidden");
  btnNextQuestion.classList.add("hidden");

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

    if (shouldSpeak) {
      speakHanzi(currentWord.hanzi);
    }
  }
}

function loadNextQuestion() {
  isAnswering = false;

  if (questionPool.length === 0) {
    triggerEndGame();
    return;
  }

  currentWord = questionPool.pop();
  saveGameState(false);
  renderCurrentQuestion(true);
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
    addUniqueWrongWord(currentWord);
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
  saveGameState(true);
  showNextButton();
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
    addUniqueWrongWord(currentWord);
    feedbackBanner.className = "feedback-banner wrong";
    feedbackBanner.textContent = `✘ Kurang tepat! Jawaban benar: ${currentWord.hanzi} (${currentWord.pinyin})`;
    playSoundEffect("wrong");
  }

  speakHanzi(currentWord.hanzi);
  updateHUD();
  saveGameState(true);
  showNextButton();
}

function handleSkipWord() {
  if (isAnswering || !isWriteMode()) return;

  isAnswering = true;
  answeredCount++;
  lives--;
  addUniqueWrongWord(currentWord);

  hanziInput.disabled = true;
  btnSubmitHanzi.disabled = true;
  btnSkipWord.disabled = true;

  feedbackBanner.className = "feedback-banner wrong";
  feedbackBanner.textContent = `⏭ Soal diganti (-1 ❤️)! Jawaban: ${currentWord.hanzi} (${currentWord.pinyin})`;
  playSoundEffect("wrong");
  speakHanzi(currentWord.hanzi);
  updateHUD();
  saveGameState(true);
  showNextButton();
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
  updateTimerDisplay();
  clearGameState();
  btnNextQuestion.classList.add("hidden");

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
    endBadge.textContent = "SELURUH KOSAKATA SELESAI // MISI TUNTAS";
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
  clearGameState();
  btnNextQuestion.classList.add("hidden");
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  showScreen(homeScreen);
}

// ==================== DETEKSI KELUAR / KEMBALI KE BROWSER ANDROID ====================
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (gameScreen.classList.contains("active")) {
      saveGameState(isAnswering);
    }
  } else {
    if (gameScreen.classList.contains("active")) {
      updateTimerDisplay();
    }
  }
});

window.addEventListener("pagehide", () => {
  if (gameScreen.classList.contains("active")) {
    saveGameState(isAnswering);
  }
});

// ==================== EVENT LISTENERS ====================
levelSelect.addEventListener("change", updateStartButtonText);
difficultySelect.addEventListener("change", updateStartButtonText);

btnStart.addEventListener("click", startGame);
document.getElementById("btn-restart").addEventListener("click", startGame);
document.getElementById("btn-home").addEventListener("click", returnToHome);
document.getElementById("btn-gameover-home").addEventListener("click", returnToHome);
btnNextQuestion.addEventListener("click", handleNextStep);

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
    event.stopPropagation();
    if (isAnswering) {
      handleNextStep();
    } else {
      handleWriteSubmit();
    }
  }
});

// Shortcut Spasi, Enter (lanjut soal), & Escape
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && librarySidebar.classList.contains("open")) {
    closeLibrary();
    return;
  }

  if (
    event.key === "Enter" &&
    !event.isComposing &&
    gameScreen.classList.contains("active") &&
    isAnswering &&
    !isMatchMode() &&
    document.activeElement !== hanziInput
  ) {
    event.preventDefault();
    handleNextStep();
    return;
  }

  if (
    event.code === "Space" &&
    gameScreen.classList.contains("active") &&
    !isMatchMode() &&
    document.activeElement !== hanziInput
  ) {
    event.preventDefault();
    if (currentWord) speakHanzi(currentWord.hanzi);
  }
});

// ==================== INISIALISASI AWAL ====================
loadVocabulary();
