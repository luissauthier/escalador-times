"use strict";

const STORAGE_KEY = "volei-times-data";
const MAX_HISTORY = 20;
const EQUIVALENCE_MARGIN = 0.1;
const DEFAULT_RATING = 5;

const state = {
  players: [],
  ratings: [],
  history: [],
  selectedIds: new Set(),
  currentTeams: null,
};

function generateId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const rand = (Math.random() * 16) | 0;
    const value = ch === "x" ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

function round2(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function formatScore(value) {
  return round2(value).toFixed(2);
}

function formatDiff(value) {
  return round2(value).toFixed(2);
}

function nowLabel() {
  const d = new Date();
  const date = new Intl.DateTimeFormat("pt-BR").format(d);
  const time = new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
  return `${date} ${time}`;
}

function todayIso() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function saveData() {
  const payload = {
    players: state.players,
    ratings: state.ratings,
    history: state.history,
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (!isValidStore(data)) return;
    state.players = data.players;
    state.ratings = data.ratings;
    state.history = data.history || [];
  } catch (err) {
    console.warn("Não foi possível ler os dados salvos.", err);
  }
}

function isValidStore(data) {
  if (!data || !Array.isArray(data.players) || !Array.isArray(data.ratings)) return false;
  const playersOk = data.players.every(
    (p) => p && typeof p.id === "string" && typeof p.name === "string"
  );
  const ratingsOk = data.ratings.every(
    (r) =>
      r &&
      typeof r.evaluatorId === "string" &&
      typeof r.playerId === "string" &&
      typeof r.score === "number" &&
      r.score >= 1 &&
      r.score <= 10
  );
  const historyOk =
    !data.history ||
    (Array.isArray(data.history) &&
      data.history.every(
        (h) => h && Array.isArray(h.teamA) && Array.isArray(h.teamB)
      ));
  return playersOk && ratingsOk && historyOk;
}

function getPlayer(id) {
  return state.players.find((p) => p.id === id);
}

function getReceivedRatings(playerId) {
  return state.ratings.filter((r) => r.playerId === playerId);
}

function getAverage(playerId) {
  const received = getReceivedRatings(playerId);
  if (!received.length) return null;
  const sum = received.reduce((acc, r) => acc + r.score, 0);
  return round2(sum / received.length);
}

function ratingLabel(playerId) {
  const avg = getAverage(playerId);
  const count = getReceivedRatings(playerId).length;
  if (avg == null) return { avgText: "Sem avaliações", countText: "0 avaliações", avg };
  const countText = count === 1 ? "1 avaliação" : `${count} avaliações`;
  return { avgText: formatScore(avg), countText, avg };
}

function sortedPlayers() {
  return [...state.players].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

function toast(message, type) {
  const wrap = document.getElementById("toasts");
  const el = document.createElement("div");
  el.className = `toast${type === "error" ? " error" : ""}`;
  el.textContent = message;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 2800);
}

let dismissModal = null;

function closeModal() {
  document.getElementById("modal-overlay").classList.add("hidden");
  const fn = dismissModal;
  dismissModal = null;
  if (fn) fn();
}

function openModal({ title, html, actions }) {
  document.getElementById("modal-title").textContent = title;
  document.getElementById("modal-content").innerHTML = html || "";
  const box = document.getElementById("modal-actions");
  box.innerHTML = "";
  actions.forEach((action) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `btn ${action.className || "btn-secondary"}`;
    btn.textContent = action.label;
    btn.addEventListener("click", () => action.onClick());
    box.appendChild(btn);
  });
  document.getElementById("modal-overlay").classList.remove("hidden");
}

function confirmModal(title, message, confirmLabel, danger) {
  return new Promise((resolve) => {
    dismissModal = () => resolve(false);
    openModal({
      title,
      html: `<p>${escapeHtml(message)}</p>`,
      actions: [
        {
          label: "Cancelar",
          className: "btn-secondary",
          onClick: () => {
            dismissModal = null;
            closeModal();
            resolve(false);
          },
        },
        {
          label: confirmLabel,
          className: danger ? "btn-danger" : "btn-primary",
          onClick: () => {
            dismissModal = null;
            closeModal();
            resolve(true);
          },
        },
      ],
    });
  });
}

function showPage(page) {
  document.querySelectorAll(".page").forEach((el) => {
    el.classList.toggle("active", el.dataset.page === page);
  });
  document.querySelectorAll(".nav-btn").forEach((el) => {
    el.classList.toggle("active", el.dataset.page === page);
  });
  window.scrollTo({ top: 0, behavior: "smooth" });
  renderPage(page);
}

function renderPage(page) {
  if (page === "home") renderHome();
  if (page === "players") renderPlayers();
  if (page === "evaluate") renderEvaluate();
  if (page === "teams") renderTeamsPage();
}

function renderHome() {
  const last = state.history[0];
  const lastText = last
    ? `${last.date}<br>${escapeHtml(last.labelA || "Time A")} x ${escapeHtml(last.labelB || "Time B")}`
    : "Nenhuma ainda";

  document.getElementById("home-stats").innerHTML = `
    <article class="stat-card">
      <div class="stat-icon"><i class="fa-solid fa-users"></i></div>
      <div>
        <strong>${state.players.length}</strong>
        <span>Jogadores cadastrados</span>
      </div>
    </article>
    <article class="stat-card">
      <div class="stat-icon"><i class="fa-solid fa-star"></i></div>
      <div>
        <strong>${state.ratings.length}</strong>
        <span>Avaliações realizadas</span>
      </div>
    </article>
    <article class="stat-card">
      <div class="stat-icon"><i class="fa-solid fa-clock-rotate-left"></i></div>
      <div>
        <strong style="font-size:1rem">${lastText}</strong>
        <span>Última divisão de times</span>
      </div>
    </article>
  `;
}

function addPlayer(name) {
  const clean = name.trim().replace(/\s+/g, " ");
  if (!clean) {
    toast("Digite o nome do jogador.", "error");
    return false;
  }
  state.players.push({ id: generateId(), name: clean });
  saveData();
  toast("Jogador cadastrado");
  return true;
}

function renderPlayers() {
  const box = document.getElementById("players-list");
  if (!state.players.length) {
    box.innerHTML = `<div class="empty">Nenhum jogador ainda. Adicione o primeiro nome acima.</div>`;
    return;
  }

  box.innerHTML = sortedPlayers()
    .map((player) => {
      const info = ratingLabel(player.id);
      return `
        <article class="player-card">
          <div class="player-info">
            <strong>${escapeHtml(player.name)}</strong>
            <div class="player-meta">${info.avgText} · ${info.countText}</div>
          </div>
          <div class="player-actions">
            <button type="button" class="icon-btn" data-edit="${player.id}" aria-label="Editar ${escapeHtml(player.name)}">
              <i class="fa-solid fa-pen"></i>
            </button>
            <button type="button" class="icon-btn danger" data-delete="${player.id}" aria-label="Excluir ${escapeHtml(player.name)}">
              <i class="fa-solid fa-trash"></i>
            </button>
          </div>
        </article>
      `;
    })
    .join("");
}

async function editPlayer(id) {
  const player = getPlayer(id);
  if (!player) return;

  openModal({
    title: "Editar nome",
    html: `<label for="edit-name">Nome do jogador</label><input id="edit-name" type="text" maxlength="40" value="${escapeHtml(player.name)}">`,
    actions: [
      { label: "Cancelar", className: "btn-secondary", onClick: closeModal },
      {
        label: "Salvar",
        className: "btn-primary",
        onClick: () => {
          const input = document.getElementById("edit-name");
          const clean = input.value.trim().replace(/\s+/g, " ");
          if (!clean) {
            toast("O nome não pode ficar vazio.", "error");
            return;
          }
          player.name = clean;
          saveData();
          closeModal();
          renderPlayers();
          toast("Nome atualizado");
        },
      },
    ],
  });
  setTimeout(() => {
    const input = document.getElementById("edit-name");
    if (input) {
      input.focus();
      input.select();
    }
  }, 0);
}

async function deletePlayer(id) {
  const player = getPlayer(id);
  if (!player) return;
  const ok = await confirmModal(
    "Excluir jogador",
    `Excluir ${player.name}? As avaliações ligadas a essa pessoa também serão removidas.`,
    "Excluir",
    true
  );
  if (!ok) return;
  state.players = state.players.filter((p) => p.id !== id);
  state.ratings = state.ratings.filter((r) => r.evaluatorId !== id && r.playerId !== id);
  state.selectedIds.delete(id);
  saveData();
  renderPlayers();
  toast("Jogador removido");
}

function existingRating(evaluatorId, playerId) {
  return state.ratings.find((r) => r.evaluatorId === evaluatorId && r.playerId === playerId);
}

function renderEvaluate() {
  const select = document.getElementById("evaluator-select");
  const current = select.value;
  const players = sortedPlayers();

  select.innerHTML =
    `<option value="">Selecione seu nome</option>` +
    players.map((p) => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join("");

  if (current && getPlayer(current)) select.value = current;
  renderEvaluateList();
}

function renderEvaluateList() {
  const evaluatorId = document.getElementById("evaluator-select").value;
  const list = document.getElementById("evaluate-list");
  const actions = document.getElementById("evaluate-actions");
  const hint = document.getElementById("evaluator-hint");

  if (state.players.length < 2) {
    list.innerHTML = `<div class="empty">Cadastre pelo menos 2 jogadores para avaliar.</div>`;
    actions.classList.add("hidden");
    return;
  }

  if (!evaluatorId) {
    hint.textContent = "Usamos isso só para você não se avaliar.";
    list.innerHTML = `<div class="empty">Escolha quem está avaliando para ver os colegas.</div>`;
    actions.classList.add("hidden");
    return;
  }

  const evaluator = getPlayer(evaluatorId);
  hint.textContent = `Você está avaliando como: ${evaluator.name}`;
  const others = sortedPlayers().filter((p) => p.id !== evaluatorId);

  list.innerHTML = others
    .map((player) => {
      const prev = existingRating(evaluatorId, player.id);
      const value = prev ? prev.score : 5;
      const already = prev
        ? `<span class="badge">Você já avaliou este jogador.</span>`
        : "";
      return `
        <article class="rating-card" data-target="${player.id}">
          <div class="rating-head">
            <strong>${escapeHtml(player.name)}</strong>
            ${already}
          </div>
          <div class="stepper">
            <button type="button" data-step="-0.5" aria-label="Diminuir nota">−</button>
            <div class="rating-value">${formatScore(value)}</div>
            <button type="button" data-step="0.5" aria-label="Aumentar nota">+</button>
          </div>
          <input type="range" min="1" max="10" step="0.5" value="${value}">
          <label class="skip-row">
            <input type="checkbox" class="include-rating" checked>
            Incluir este jogador
          </label>
        </article>
      `;
    })
    .join("");

  actions.classList.remove("hidden");
}

function clampScore(value) {
  const snapped = Math.round(value * 2) / 2;
  return Math.min(10, Math.max(1, snapped));
}

function updateRatingCard(card, value) {
  const next = clampScore(value);
  card.querySelector(".rating-value").textContent = formatScore(next);
  card.querySelector("input[type=range]").value = String(next);
}

function saveRatings() {
  const evaluatorId = document.getElementById("evaluator-select").value;
  if (!evaluatorId) {
    toast("Escolha quem está avaliando.", "error");
    return;
  }

  const cards = [...document.querySelectorAll("#evaluate-list .rating-card")];
  let saved = 0;

  cards.forEach((card) => {
    const include = card.querySelector(".include-rating").checked;
    if (!include) return;
    const playerId = card.dataset.target;
    if (playerId === evaluatorId) return;
    const score = clampScore(Number(card.querySelector("input[type=range]").value));
    const current = existingRating(evaluatorId, playerId);
    if (current) {
      current.score = score;
    } else {
      state.ratings.push({ evaluatorId, playerId, score });
    }
    saved += 1;
  });

  if (!saved) {
    toast("Marque pelo menos um jogador para avaliar.", "error");
    return;
  }

  saveData();
  renderEvaluateList();
  toast("Avaliações salvas");
}

function renderTeamsPage() {
  const picker = document.getElementById("team-picker");
  if (!state.players.length) {
    picker.innerHTML = `<div class="empty">Cadastre jogadores antes de montar os times.</div>`;
  } else {
    picker.innerHTML = sortedPlayers()
      .map((player) => {
        const info = ratingLabel(player.id);
        const checked = state.selectedIds.has(player.id) ? "checked" : "";
        return `
          <article class="pick-card">
            <label>
              <input type="checkbox" value="${player.id}" ${checked}>
              <span>
                <strong>${escapeHtml(player.name)}</strong>
                <span class="player-meta">${info.avgText}</span>
              </span>
            </label>
          </article>
        `;
      })
      .join("");
  }
  updateSelectedCount();
  renderHistory();
  if (state.currentTeams) renderTeamResult(state.currentTeams);
  else document.getElementById("teams-result").classList.add("hidden");
}

function updateSelectedCount() {
  document.getElementById("selected-count").textContent =
    `Jogadores selecionados: ${state.selectedIds.size}`;
}

function partitionKey(teamA, teamB) {
  const a = teamA.map((p) => p.id).sort().join(",");
  const b = teamB.map((p) => p.id).sort().join(",");
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function forEachCombination(items, k, visit) {
  const n = items.length;
  const combo = [];
  function rec(start) {
    if (combo.length === k) {
      visit(combo);
      return;
    }
    const need = k - combo.length;
    for (let i = start; i <= n - need; i += 1) {
      combo.push(items[i]);
      rec(i + 1);
      combo.pop();
    }
  }
  rec(0);
}

function findBalancedTeams(players, excludeKey) {
  const n = players.length;
  const sizeA = Math.ceil(n / 2);
  const totalSum = players.reduce((sum, p) => sum + p.usedRating, 0);
  const indices = players.map((_, i) => i);
  const even = n % 2 === 0;

  let bestDiff = Infinity;
  const found = [];

  function consider(chosen) {
    const inA = new Set(chosen);
    const teamA = [];
    const teamB = [];
    let sumA = 0;
    players.forEach((player, i) => {
      if (inA.has(i)) {
        teamA.push(player);
        sumA += player.usedRating;
      } else {
        teamB.push(player);
      }
    });
    const sumB = totalSum - sumA;
    const diff = Math.abs(sumA - sumB);
    const key = partitionKey(teamA, teamB);
    if (excludeKey && key === excludeKey) return;
    if (diff < bestDiff) bestDiff = diff;
    found.push({ teamA, teamB, sumA, sumB, diff, key });
  }

  if (even) {
    forEachCombination(indices.slice(1), sizeA - 1, (rest) => {
      consider([0, ...rest]);
    });
  } else {
    forEachCombination(indices, sizeA, (combo) => consider(combo.slice()));
  }

  const limit = bestDiff + EQUIVALENCE_MARGIN;
  const equivalents = found.filter((item) => item.diff <= limit + 1e-9);
  if (!equivalents.length) return null;
  const pick = equivalents[Math.floor(Math.random() * equivalents.length)];
  pick.equivalentCount = equivalents.length;
  return pick;
}

function snakeFallback(players, excludeKey) {
  const sizeA = Math.ceil(players.length / 2);
  const sorted = [...players].sort((a, b) => b.usedRating - a.usedRating);
  const teamA = [];
  const teamB = [];

  sorted.forEach((player) => {
    const sumA = teamA.reduce((s, p) => s + p.usedRating, 0);
    const sumB = teamB.reduce((s, p) => s + p.usedRating, 0);
    if (teamA.length >= sizeA) teamB.push(player);
    else if (teamB.length >= players.length - sizeA) teamA.push(player);
    else if (sumA <= sumB) teamA.push(player);
    else teamB.push(player);
  });

  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 0; i < teamA.length; i += 1) {
      for (let j = 0; j < teamB.length; j += 1) {
        const sumA = teamA.reduce((s, p) => s + p.usedRating, 0);
        const sumB = teamB.reduce((s, p) => s + p.usedRating, 0);
        const current = Math.abs(sumA - sumB);
        const next = Math.abs(sumA - teamA[i].usedRating + teamB[j].usedRating - (sumB - teamB[j].usedRating + teamA[i].usedRating));
        if (next + 1e-9 < current) {
          const swap = teamA[i];
          teamA[i] = teamB[j];
          teamB[j] = swap;
          improved = true;
        }
      }
    }
  }

  const sumA = teamA.reduce((s, p) => s + p.usedRating, 0);
  const sumB = teamB.reduce((s, p) => s + p.usedRating, 0);
  const result = {
    teamA,
    teamB,
    sumA,
    sumB,
    diff: Math.abs(sumA - sumB),
    key: partitionKey(teamA, teamB),
  };
  if (excludeKey && result.key === excludeKey) return null;
  return result;
}

function buildTeamsFromSelection(useDefault, excludeKey) {
  const selected = state.players.filter((p) => state.selectedIds.has(p.id));
  const prepared = selected.map((p) => {
    const avg = getAverage(p.id);
    return {
      id: p.id,
      name: p.name,
      usedRating: avg == null ? DEFAULT_RATING : avg,
      hadRating: avg != null,
    };
  });

  if (!useDefault && prepared.some((p) => !p.hadRating)) {
    return { needsDefault: true, unnamed: prepared.filter((p) => !p.hadRating) };
  }

  const n = prepared.length;
  const result =
    n <= 20 ? findBalancedTeams(prepared, excludeKey) : snakeFallback(prepared, excludeKey);

  if (!result) return { none: true };

  const sortTeam = (team) =>
    [...team].sort((a, b) => b.usedRating - a.usedRating || a.name.localeCompare(b.name, "pt-BR"));

  const teamA = sortTeam(result.teamA);
  const teamB = sortTeam(result.teamB);
  const avgA = round2(result.sumA / teamA.length);
  const avgB = round2(result.sumB / teamB.length);

  return {
    teamA,
    teamB,
    labelA: "Time A",
    labelB: "Time B",
    colorA: "a",
    colorB: "b",
    sumA: round2(result.sumA),
    sumB: round2(result.sumB),
    avgA,
    avgB,
    diffTotal: round2(Math.abs(result.sumA - result.sumB)),
    diffAvg: round2(Math.abs(avgA - avgB)),
    key: result.key,
  };
}

function balanceMessage(diffAvg) {
  if (diffAvg <= 0.25) return { text: "✅ Times muito equilibrados", className: "great" };
  if (diffAvg <= 0.5) return { text: "👍 Times equilibrados", className: "ok" };
  return { text: "⚠️ Existe uma diferença maior entre os times", className: "warn" };
}

function teamCardHtml(team, label, sum, avg, sideClass) {
  const rows = team
    .map(
      (p) =>
        `<li><span>${escapeHtml(p.name)}</span><strong>${formatScore(p.usedRating)}</strong></li>`
    )
    .join("");
  return `
    <article class="team-card side-${sideClass}">
      <h3>${escapeHtml(label)} <span>${team.length}</span></h3>
      <ul class="team-list">${rows}</ul>
      <div class="team-totals">
        <span>Total: <strong>${formatScore(sum)}</strong></span>
        <span>Média: <strong>${formatScore(avg)}</strong></span>
      </div>
    </article>
  `;
}

function sideClass(color) {
  if (color === "blue") return "blue";
  if (color === "red") return "red";
  if (color === "b") return "b";
  return "a";
}

function renderTeamResult(result) {
  const box = document.getElementById("teams-result");
  const banner = balanceMessage(result.diffAvg);
  box.classList.remove("hidden");
  box.innerHTML = `
    <div class="balance-banner ${banner.className}">${banner.text}</div>
    <div class="teams-grid">
      ${teamCardHtml(result.teamA, result.labelA, result.sumA, result.avgA, sideClass(result.colorA))}
      ${teamCardHtml(result.teamB, result.labelB, result.sumB, result.avgB, sideClass(result.colorB))}
    </div>
    <div class="diff-box">
      <div>Diferença total: <strong>${formatDiff(result.diffTotal)}</strong></div>
      <div>Diferença média: <strong>${formatDiff(result.diffAvg)}</strong></div>
    </div>
    <div class="result-actions">
      <button type="button" class="btn btn-secondary" id="shuffle-sides-btn">🎲 Sortear lados</button>
      <button type="button" class="btn btn-primary" id="another-split-btn">🔄 Gerar Outra Divisão</button>
    </div>
  `;
}

function saveHistoryEntry(result) {
  state.history.unshift({
    date: nowLabel(),
    timestamp: Date.now(),
    labelA: result.labelA,
    labelB: result.labelB,
    teamA: result.teamA.map((p) => p.name),
    teamB: result.teamB.map((p) => p.name),
    diff: result.diffTotal,
  });
  state.history = state.history.slice(0, MAX_HISTORY);
  saveData();
}

function applyTeamResult(result, recordHistory) {
  state.currentTeams = result;
  if (recordHistory) saveHistoryEntry(result);
  renderTeamResult(result);
  renderHistory();
  renderHome();
}

async function startBuildTeams(excludeKey) {
  if (state.selectedIds.size < 2) {
    toast("Selecione pelo menos 2 jogadores.", "error");
    return;
  }

  const preview = buildTeamsFromSelection(false, excludeKey);
  if (preview.needsDefault) {
    const names = preview.unnamed.map((p) => p.name).join(", ");
    const ok = await confirmModal(
      "Jogadores sem avaliação",
      `${names} ainda não ${preview.unnamed.length === 1 ? "tem" : "têm"} avaliação. Continuar usando nota padrão 5?`,
      "Continuar com 5"
    );
    if (!ok) return;
  }

  const result = buildTeamsFromSelection(true, excludeKey);
  if (!result || result.none) {
    toast("Não foi possível gerar outra divisão tão equilibrada.", "error");
    return;
  }

  applyTeamResult(result, true);
  toast("Times gerados");
  document.getElementById("teams-result").scrollIntoView({ behavior: "smooth", block: "start" });
}

function shuffleSides() {
  const current = state.currentTeams;
  if (!current) return;
  const blueFirst = Math.random() < 0.5;
  current.labelA = blueFirst ? "Time Azul" : "Time Vermelho";
  current.labelB = blueFirst ? "Time Vermelho" : "Time Azul";
  current.colorA = blueFirst ? "blue" : "red";
  current.colorB = blueFirst ? "red" : "blue";
  if (state.history[0]) {
    state.history[0].labelA = current.labelA;
    state.history[0].labelB = current.labelB;
    saveData();
  }
  renderTeamResult(current);
  renderHistory();
}

function renderHistory() {
  const box = document.getElementById("history-list");
  if (!state.history.length) {
    box.innerHTML = `<div class="empty">As últimas divisões aparecem aqui.</div>`;
    return;
  }
  box.innerHTML = state.history
    .map(
      (item) => `
        <article class="history-card">
          <time>${escapeHtml(item.date)}</time>
          <p><strong>${escapeHtml(item.labelA || "Time A")}:</strong> ${escapeHtml(item.teamA.join(", "))}</p>
          <p><strong>${escapeHtml(item.labelB || "Time B")}:</strong> ${escapeHtml(item.teamB.join(", "))}</p>
          <p>Diferença: ${formatDiff(item.diff)}</p>
        </article>
      `
    )
    .join("");
}

function exportData() {
  const payload = {
    players: state.players,
    ratings: state.ratings,
    history: state.history,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `volei-backup-${todayIso()}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  toast("Dados exportados");
}

function importDataFile(file) {
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const data = JSON.parse(reader.result);
      if (!isValidStore(data)) {
        toast("Arquivo inválido. Use um backup exportado por este site.", "error");
        return;
      }
      const ok = await confirmModal(
        "Importar backup",
        "Importar este backup substituirá os dados atuais. Deseja continuar?",
        "Importar"
      );
      if (!ok) return;
      state.players = data.players;
      state.ratings = data.ratings;
      state.history = data.history || [];
      state.selectedIds = new Set();
      state.currentTeams = null;
      saveData();
      renderHome();
      toast("Backup importado");
    } catch (err) {
      toast("Não foi possível ler esse arquivo.", "error");
    }
  };
  reader.readAsText(file);
}

function sampleSkill(index) {
  const skills = [8.5, 8, 7, 8.2, 7.3, 6.5, 7.8, 6.8, 7.2, 6.4, 6.9, 7.1];
  return skills[index];
}

async function loadSampleData() {
  if (state.players.length) {
    const ok = await confirmModal(
      "Carregar exemplo",
      "Isso substitui os jogadores e avaliações atuais por dados de demonstração.",
      "Carregar exemplo"
    );
    if (!ok) return;
  }

  const names = [
    "João", "Pedro", "Lucas", "André", "Carlos", "Bruno",
    "Rafael", "Mateus", "Gustavo", "Felipe", "Marcos", "Diego",
  ];
  state.players = names.map((name) => ({ id: generateId(), name }));
  state.ratings = [];
  state.players.forEach((evaluator, i) => {
    state.players.forEach((target, j) => {
      if (i === j) return;
      const noise = ((i % 3) - 1) * 0.5;
      const score = clampScore(sampleSkill(j) + noise);
      state.ratings.push({ evaluatorId: evaluator.id, playerId: target.id, score });
    });
  });
  state.history = [];
  state.selectedIds = new Set(state.players.map((p) => p.id));
  state.currentTeams = null;
  saveData();
  renderHome();
  toast("Dados de exemplo carregados");
}

async function wipeData() {
  const ok = await confirmModal(
    "Apagar todos os dados",
    "Esta ação apagará todos os jogadores, avaliações e histórico.",
    "Apagar tudo",
    true
  );
  if (!ok) return;
  state.players = [];
  state.ratings = [];
  state.history = [];
  state.selectedIds = new Set();
  state.currentTeams = null;
  saveData();
  renderHome();
  toast("Todos os dados foram apagados");
}

function bindEvents() {
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => showPage(btn.dataset.page));
  });

  document.querySelectorAll("[data-go]").forEach((btn) => {
    btn.addEventListener("click", () => {
      showPage(btn.dataset.go);
      if (btn.dataset.go === "players") {
        setTimeout(() => document.getElementById("player-name").focus(), 150);
      }
    });
  });

  document.getElementById("player-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = document.getElementById("player-name");
    if (addPlayer(input.value)) {
      input.value = "";
      renderPlayers();
      input.focus();
    }
  });

  document.getElementById("players-list").addEventListener("click", (event) => {
    const editId = event.target.closest("[data-edit]")?.dataset.edit;
    const deleteId = event.target.closest("[data-delete]")?.dataset.delete;
    if (editId) editPlayer(editId);
    if (deleteId) deletePlayer(deleteId);
  });

  document.getElementById("evaluator-select").addEventListener("change", renderEvaluateList);

  document.getElementById("evaluate-list").addEventListener("click", (event) => {
    const stepBtn = event.target.closest("[data-step]");
    if (!stepBtn) return;
    const card = stepBtn.closest(".rating-card");
    const range = card.querySelector("input[type=range]");
    updateRatingCard(card, Number(range.value) + Number(stepBtn.dataset.step));
  });

  document.getElementById("evaluate-list").addEventListener("input", (event) => {
    if (event.target.type !== "range") return;
    updateRatingCard(event.target.closest(".rating-card"), Number(event.target.value));
  });

  document.getElementById("save-ratings-btn").addEventListener("click", saveRatings);

  document.getElementById("team-picker").addEventListener("change", (event) => {
    if (event.target.type !== "checkbox") return;
    if (event.target.checked) state.selectedIds.add(event.target.value);
    else state.selectedIds.delete(event.target.value);
    updateSelectedCount();
  });

  document.getElementById("select-all-btn").addEventListener("click", () => {
    state.players.forEach((p) => state.selectedIds.add(p.id));
    renderTeamsPage();
  });

  document.getElementById("clear-selection-btn").addEventListener("click", () => {
    state.selectedIds.clear();
    renderTeamsPage();
  });

  document.getElementById("build-teams-btn").addEventListener("click", () => startBuildTeams());

  document.getElementById("teams-result").addEventListener("click", (event) => {
    if (event.target.closest("#shuffle-sides-btn")) shuffleSides();
    if (event.target.closest("#another-split-btn")) {
      const currentKey = state.currentTeams?.key;
      startBuildTeams(currentKey);
    }
  });

  document.getElementById("clear-history-btn").addEventListener("click", async () => {
    const ok = await confirmModal("Limpar histórico", "Apagar as últimas divisões salvas?", "Limpar");
    if (!ok) return;
    state.history = [];
    saveData();
    renderHistory();
    toast("Histórico limpo");
  });

  document.getElementById("export-btn").addEventListener("click", exportData);
  document.getElementById("import-btn").addEventListener("click", () => {
    document.getElementById("import-file").click();
  });
  document.getElementById("import-file").addEventListener("change", (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (file) importDataFile(file);
  });
  document.getElementById("sample-btn").addEventListener("click", loadSampleData);
  document.getElementById("wipe-btn").addEventListener("click", wipeData);

  document.getElementById("modal-overlay").addEventListener("click", (event) => {
    if (event.target.id === "modal-overlay") closeModal();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeModal();
  });
}

function init() {
  loadData();
  bindEvents();
  renderHome();
}

init();
