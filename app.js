(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  // Single-threaded Lite build works on Android Chrome without cross-origin isolation.
  const ENGINE_URL = "https://cdn.jsdelivr.net/npm/stockfish@19.0.2/src/stockfish-19-lite-single.js";

  let engine = null;
  let engineReady = false;
  let running = false;
  let lastScore = "—";

  function status(message, kind = "") {
    $("status").textContent = message;
    $("status").className = "status " + kind;
  }

  function validFenShape(fen) {
    const fields = fen.trim().split(/\s+/);
    if (fields.length !== 6) return false;
    const ranks = fields[0].split("/");
    if (ranks.length !== 8) return false;
    for (const rank of ranks) {
      let count = 0;
      for (const ch of rank) {
        if (/^[1-8]$/.test(ch)) count += Number(ch);
        else if (/^[prnbqkPRNBQK]$/.test(ch)) count += 1;
        else return false;
      }
      if (count !== 8) return false;
    }
    if (!/^[wb]$/.test(fields[1])) return false;
    if (!/^(?:-|K?Q?k?q?)$/.test(fields[2])) return false;
    if (!/^(?:-|[a-h][36])$/.test(fields[3])) return false;
    if (!/^\d+$/.test(fields[4]) || !/^\d+$/.test(fields[5])) return false;
    const board = fields[0];
    return (board.match(/K/g) || []).length === 1 && (board.match(/k/g) || []).length === 1;
  }

  function resetResult() {
    $("bestmove").textContent = "—";
    $("evaluation").textContent = "—";
    $("depth").textContent = "—";
    $("pv").textContent = "Здесь появится рассчитанная последовательность ходов.";
    lastScore = "—";
  }

  function setRunning(value) {
    running = value;
    $("analyze").disabled = value;
    $("stop").disabled = !value;
  }

  function startEngine() {
    if (engine) return;
    status("Загружаю Stockfish…");
    try {
      engine = new Worker(ENGINE_URL);
      engine.onmessage = (event) => {
        const line = String(event.data || "").trim();
        if (!line) return;

        if (line === "uciok") {
          engine.postMessage("isready");
          return;
        }
        if (line === "readyok") {
          engineReady = true;
          status("Stockfish готов", "good");
          return;
        }

        if (line.startsWith("info ")) {
          const depth = line.match(/\bdepth (\d+)/);
          const score = line.match(/\bscore (cp|mate) (-?\d+)/);
          const pv = line.match(/\bpv (.+)$/);

          if (depth) $("depth").textContent = depth[1];
          if (score) {
            const value = Number(score[2]);
            lastScore = score[1] === "mate" ? "Мат " + value : (value / 100).toFixed(2);
            $("evaluation").textContent = lastScore;
          }
          if (pv) $("pv").textContent = pv[1];
        }

        if (line.startsWith("bestmove ")) {
          const move = line.split(/\s+/)[1];
          $("bestmove").textContent = move && move !== "(none)" ? move : "Нет допустимого хода";
          status("Анализ завершён", "good");
          setRunning(false);
        }
      };
      engine.onerror = () => {
        status("Ошибка загрузки движка", "bad");
        $("pv").textContent = "Проверь интернет-соединение и обнови страницу. Если ошибка повторяется, сообщи об этом.";
        setRunning(false);
        engineReady = false;
        engine = null;
      };
      engine.postMessage("uci");
    } catch (error) {
      status("Не удалось запустить движок", "bad");
      setRunning(false);
    }
  }

  $("reset").addEventListener("click", () => {
    $("fen").value = START_FEN;
    resetResult();
    status(engineReady ? "Stockfish готов" : "Начальная позиция установлена");
  });

  $("analyze").addEventListener("click", () => {
    const fen = $("fen").value.trim();
    if (!validFenShape(fen)) {
      status("Проверь FEN", "bad");
      $("pv").textContent = "FEN должен содержать корректную расстановку фигур и шесть полей.";
      return;
    }
    if (!engine) startEngine();
    if (!engine) return;

    resetResult();
    setRunning(true);
    status("Анализирую позицию…");
    const begin = () => {
      if (!engine || !engineReady) {
        window.setTimeout(begin, 150);
        return;
      }
      engine.postMessage("stop");
      engine.postMessage("ucinewgame");
      engine.postMessage("position fen " + fen);
      engine.postMessage("go depth 16");
    };
    begin();
  });

  $("stop").addEventListener("click", () => {
    if (engine && running) {
      engine.postMessage("stop");
      status("Анализ остановлен");
      setRunning(false);
    }
  });

  window.addEventListener("beforeunload", () => {
    if (engine) engine.terminate();
  });

  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }
})();