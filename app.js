const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

$$(".nav-btn").forEach(button => button.addEventListener("click", () => {
  $$(".nav-btn").forEach(b => b.classList.remove("active"));
  $$(".game-view").forEach(v => v.classList.remove("active"));
  button.classList.add("active");
  document.getElementById(button.dataset.game).classList.add("active");
}));

// Tic-tac-toe
let board = Array(9).fill("");
let turn = "X";
let tttMode = "cpu";
let gameOver = false;
let scores = { X: 0, O: 0 };
let peer = null;
let connection = null;
let localPlayer = "X";
const wins = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];

function setTTTMode(mode) {
  tttMode = mode;
  $$(".mode-btn").forEach(b => b.classList.toggle("active", b.dataset.mode === mode));
  $("#onlinePanel").style.display = mode === "online" ? "block" : "none";
  $("#oName").textContent = mode === "cpu" ? "CPU" : mode === "local" ? "プレイヤー2" : "相手";
  $("#xName").textContent = mode === "online" ? "プレイヤーX" : "あなた";
  restartTTT();
}

function checkWinner(state = board) {
  for (const line of wins) {
    if (state[line[0]] && state[line[0]] === state[line[1]] && state[line[0]] === state[line[2]]) return { mark: state[line[0]], line };
  }
  return state.every(Boolean) ? { mark: "draw", line: [] } : null;
}

function updateTurnLabel(text) {
  $("#turnLabel").textContent = text;
}

function restartTTT() {
  board = Array(9).fill("");
  turn = "X";
  gameOver = false;
  $$(".cell").forEach((cell, i) => {
    cell.textContent = "";
    cell.className = "cell";
  });
  updateTurnLabel(tttMode === "cpu" ? "あなたのターン" : tttMode === "local" ? "プレイヤー1のターン" : "相手を待機中");
}

function finishTTT(result) {
  gameOver = true;
  if (result.mark === "draw") {
    updateTurnLabel("引き分け");
  } else {
    result.line.forEach(i => $$(".cell")[i].classList.add("win"));
    scores[result.mark]++;
    document.getElementById(result.mark === "X" ? "xScore" : "oScore").textContent = scores[result.mark];
    updateTurnLabel(result.mark === localPlayer ? "あなたの勝ち！" : "勝者：" + result.mark);
  }
}

function makeMove(index) {
  if (gameOver || board[index]) return;
  if (tttMode === "online" && turn !== localPlayer) return;

  board[index] = turn;
  const cell = $$(".cell")[index];
  cell.textContent = turn === "X" ? "×" : "○";
  cell.classList.add(turn.toLowerClass === "x" ? "x" : turn.toLowerCase());

  const result = checkWinner();
  if (result) { finishTTT(result); return; }

  turn = turn === "X" ? "O" : "X";

  if (tttMode === "cpu" && turn === "O") {
    updateTurnLabel("CPUが考え中...");
    setTimeout(cpuMove, 420);
  } else if (tttMode === "local") {
    updateTurnLabel(turn === "X" ? "プレイヤー1のターン" : "プレイヤー2のターン");
  } else {
    updateTurnLabel(turn === localPlayer ? "あなたのターン" : "相手のターン");
  }
  if (tttMode === "online" && connection?.open) connection.send({ type: "move", board, turn });
}

function cpuMove() {
  if (gameOver) return;
  const empty = board.map((v,i) => v ? null : i).filter(v => v !== null);
  let move = findTacticalMove("O") ?? findTacticalMove("X");
  if (move === undefined || move === null) move = empty.includes(4) ? 4 : empty[Math.floor(Math.random()*empty.length)];
  makeMove(move);
  if (!gameOver) updateTurnLabel("あなたのターン");
}

function findTacticalMove(mark) {
  for (let i = 0; i < 9; i++) {
    if (!board[i]) {
      const copy = [...board]; copy[i] = mark;
      if (checkWinner(copy)?.mark === mark) return i;
    }
  }
  return null;
}

$$(".cell").forEach(cell => cell.addEventListener("click", () => makeMove(Number(cell.dataset.index))));
$$(".mode-btn").forEach(button => button.addEventListener("click", () => setTTTMode(button.dataset.mode)));
$("#restartTTT").addEventListener("click", () => {
  restartTTT();
  if (tttMode === "online" && connection?.open) connection.send({ type: "restart" });
});

function addChatMessage(text, mine = false) {
  const message = document.createElement("div");
  message.className = "message" + (mine ? " mine" : "");
  message.textContent = text;
  $("#chatMessages").appendChild(message);
  $("#chatMessages").scrollTop = $("#chatMessages").scrollHeight;
}

$("#chatForm").addEventListener("submit", event => {
  event.preventEvent || event.preventDefault();
  const input = $("#chatInput");
  const text = input.value.trim();
  if (!text) return;
  addChatMessage(text, true);
  connection?.send({ type:"chat", text });
  input.value = "";
});

function setupConnection(conn) {
  connection = conn;
  conn.on("open", () => {
    $("#roomStatus").textContent = "接続完了 - 対戦開始";
    restartTTT();
  });
  conn.on("data", data => {
    if (data.type === "move") {
      board = data.board;
      turn = data.turn;
      $$(".cell").forEach((cell,i) => {
        cell.textContent = board[i] === "X" ? "×" : board[i] === "O" ? "○" : "";
        cell.className = "cell " + (board[i] ? board[i].toLowerCase() : "");
      });
      const result = checkWinner();
      if (result) finishTTT(result);
      else updateTurnLabel(turn === localPlayer ? "あなたのターン" : "相手のターン");
    } else if (data.type === "chat") addChatMessage(data.text);
    else if (data.type === "restart") restartTTT();
  });
}

$("#createRoom").addEventListener("click", () => {
  if (typeof Peer === "undefined") {
    $("#roomStatus").textContent = "オンライン機能を読み込めませんでした";
    return;
  }
  const code = "arcade-" + Math.random().toString(36).slice(2,8);
  peer = new Peer(code);
  peer.on("open", id => {
    $("#roomCode").value = id;
    $("#roomStatus").textContent = "ルーム作成済み: " + id;
  });
  peer.on("connection", conn => { localPlayer = "X"; setupConnection(conn); });
  peer.on("error", error => { $("#roomStatus").textContent = "接続エラー: " + error.type; });
});

$("#joinRoom").addEventListener("click", () => {
  if (typeof Peer === "undefined") { $("#roomStatus").textContent = "オンライン機能を読み込めませんでした"; return; }
  const code = $("#roomCode").value.trim();
  if (!code) return;
  peer = new Peer();
  peer.on("open", () => {
    localPlayer = "O";
    setupConnection(peer.connect(code));
    $("#roomStatus").textContent = "接呼中...";
  });
});

// Quiz
const quizQuestions = [
  ["日本で一番高い山は？","富士山","北岳","立山","奥日光","富士山"],
  ["宇宙で一番明るい星は？","ポラリス","シリウス","ベテルギウス","アルタイル","シリウス"],
  ["HTMLは何の略？","Hyper Text Markup Language","High Tool Multi Language","Home Terminal Modern Link","Hyperlink Text Manager","Hyper Text Markup Language"],
  ["水の化学式は？","CO2","O2","H2O","NaCl","H2O"],
  ["五大陸で最も人口が多いのは？","アジア","ヨーロッパ","アフリカ","南アメリカ","アジア"],
  ["ピアノは何に分類される楽器？","弦楽器","打弦楽器","管楽器","打楽器","打弦楽器"],
  ["光の三原色に含まれないものは？","赤","緑","青","黄色","黄色"],
  ["JavaScriptを発明した人物は？","ブレンダン・アイク","グイド・ヴァンロッサム","ジェームズ・ゴスリング","ビル・ゲイツ","ブレンダン・アイク"],
  ["オリンピックの五輪の数は？","4","5","6","7","5"],
  ["地球の衛星は？","太陽","月","火星","金星","月"]
];
let quizIndex = 0, quizScore = 0, quizSeconds = 15, quizTimer = null;

function showQuizQuestion() {
  if (quizIndex >= quizQuestions.length) {
    clearInterval(quizTimer);
    $("#quizQuestion").textContent = `終了！ ${quizScore} / 10問正解`;
    $("#quizAnswers").innerHTML = "";
    $("#quizProgress").textContent = "COMPLETE";
    $("#quizTimer").textContent = "✓";
    $("#startQuiz").style.display = "block";
    $("#startQuiz").textContent = "もう一度";
    return;
  }
  const q = quizQuestions[quizIndex];
  $("#quizProgress").textContent = `${quizIndex+1} / 10`;
  $("#quizQuestion").textContent = q[0];
  $("#quizAnswers").innerHTML = "";
  q.slice(1,5).forEach(answer => {
    const button = document.createElement("button");
    button.className = "answer";
    button.textContent = answer;
    button.addEventListener("click", () => answerQuiz(button, answer, q[5]));
    $("#quizAnswers").appendChild(button);
  });
  quizSeconds = 15;
  $("#quizTimer").textContent = quizSeconds;
  clearInterval(quizTimer);
  quizTimer = setInterval(() => {
    quizSeconds--;
    $("#quizTimer").textContent = quizSeconds;
    if (quizSeconds <= 0) {
      clearInterval(quizTimer);
      quizIndex++;
      showQuizQuestion();
    }
  }, 1000);
}

function answerQuiz(button, answer, correct) {
  $$(".answer").forEach(b => b.disabled = true);
  if (answer === correct) { quizScore++; button.classList.add("correct"); }
  else { button.classList.add("wrong"); $$(".answer").find(b => b.textContent === correct)?.classList.add("correct"); }
  clearInterval(quizTimer);
  setTimeout(() => { quizIndex++; showQuizQuestion(); }, 700);
}

$("#startQuiz").addEventListener("click", () => {
  quizIndex = 0; quizScore = 0;
  $("#startQuiz").style.display = "none";
  showQuizQuestion();
});

// Typing
const typingSamples = [
  "未来は今日の行動から始まります。小さな一歩を積み重ねて、目標へ進みましょう。",
  "キーボードの上で指がリズムを刻む。正確さと速さを意識して文章を入力します。",
  "挑戦を恐れずに、失敗から学び続けることが成長への一番の近道です。",
];
let typingSeconds = 60, typingTimer = null, typingTarget = "";

function renderTypingText(input = "") {
  $("#typingText").innerHTML = [...typingTarget].map((char,i) =>
    i < input.length ? `<span class="${input[i] === char ? "done" : "bad"}">${char}</span>` : char
  ).join("");
  const typed = input.length;
  const correct = [...input].filter((char,i) => char === typingTarget[i]).length;
  const elapsed = Math.max(1, 60 - typingSeconds);
  const wpm = elapsed ? Math.round((correct / 5) / (elapsed / 60)) : 0;
  const accuracy = typed ? Math.round(correct / typed * 100) : 100;
  $("#typingStats").textContent = `${wpm} WPM / ${accuracy}% 精度`;
  if (input.length >= typingTarget.length) finishTyping();
}

function finishTyping() {
  clearInterval(typingTimer);
  $("#typingInput").disabled = true;
  $("#startTyping").style.display = "block";
  $("#startTyping").textContent = "もう一度";
}

$("#startTyping").addEventListener("click", () => {
  typingSeconds = 60;
  typingTarget = typingSamples[Math.floor(Math.random()*typingSamples.length)];
  $("#typingTimer").textContent = typingSeconds;
  $("#typingInput").value = "";
  $("#typingInput").disabled = false;
  $("#typingInput").focus();
  $("#startTyping").style.display = "none";
  renderTypingText();
  clearInterval(typingTimer);
  typingTimer = setInterval(() => {
    typingSeconds--;
    $("#typingTimer").textContent = typingSeconds;
    if (typingSeconds <= 0) finishTyping();
  }, 1000);
});
$("#typingInput").addEventListener("input", event => renderTypingText(event.target.value));

setTTTMode("cpu");
