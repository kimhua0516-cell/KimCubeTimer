"use strict";
const STORAGE_KEY = "cubing_timer_lab_v1";
const DEFAULT_CUBES = ["3x3", "2x2", "4x4", "5x5", "Pyraminx", "Skewb", "Clock", "OH", "Feet"];
const SCRAMBLE_LENGTHS = {
    "2x2": 10,
    "3x3": 20,
    "4x4": 40,
    "5x5": 60,
    Pyraminx: 10,
    Skewb: 10,
    Clock: 12,
    OH: 20,
    Feet: 20,
};
const HERO_MEDIA = [
    {
        title: "Speedcube close-up",
        subtitle: "The six classic sticker colors define the whole visual direction.",
        imageUrl: "https://commons.wikimedia.org/wiki/Special:FilePath/Speed%20Cube.jpg",
        sourceUrl: "https://commons.wikimedia.org/wiki/File:Speed_Cube.jpg",
        credit: "Photo: MinhVN123 / Wikimedia Commons",
    },
    {
        title: "Feliks Zemdegs",
        subtitle: "One of the most recognizable names in modern speedcubing.",
        imageUrl: "https://commons.wikimedia.org/wiki/Special:FilePath/Feliks%20Zemdegs%2010000.jpg",
        sourceUrl: "https://commons.wikimedia.org/wiki/File:Feliks_Zemdegs_10000.jpg",
        credit: "Photo: Lembasts / Wikimedia Commons",
    },
    {
        title: "Max Park",
        subtitle: "Competition-floor intensity and world-class execution.",
        imageUrl: "https://commons.wikimedia.org/wiki/Special:FilePath/Max%20Park%20WR%20Average.jpg",
        sourceUrl: "https://commons.wikimedia.org/wiki/File:Max_Park_WR_Average.jpg",
        credit: "Photo: Just a cuber / Wikimedia Commons",
    },
];
const CUBING_ICONS = [
    {
        name: "Feliks Zemdegs",
        detail: "Smooth turning, elite accuracy, and a generation of PB chasing.",
    },
    {
        name: "Max Park",
        detail: "Big-cube power, fast recognition, and competition pressure handling.",
    },
    {
        name: "WCA atmosphere",
        detail: "Scrambles, averages, nerves, judges, and clean execution under the clock.",
    },
];
class CubingTimerApp {
    constructor(root) {
        this.root = root;
        this.timerState = "idle";
        this.holdStartAt = 0;
        this.runStartAt = 0;
        this.animationFrame = 0;
        this.displayTimeMs = 0;
        this.lastSolveId = null;
        this.tick = () => {
            if (this.timerState === "holding") {
                const heldFor = performance.now() - this.holdStartAt;
                if (heldFor >= this.state.settings.holdDelayMs) {
                    this.timerState = "ready";
                    this.render();
                }
            }
            if (this.timerState === "running") {
                this.displayTimeMs = performance.now() - this.runStartAt;
                const display = this.root.querySelector(".time-display");
                if (display)
                    display.textContent = this.formatTime(this.displayTimeMs);
            }
            this.animationFrame = window.requestAnimationFrame(this.tick);
        };
        this.state = this.loadState();
        this.render();
        this.bindGlobalEvents();
        this.tick();
    }
    loadState() {
        const fallbackCubeType = "3x3";
        const now = new Date().toISOString();
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed?.sessions?.length) {
                    return parsed;
                }
            }
        }
        catch {
            // Ignore malformed storage and rebuild a fresh state.
        }
        const sessionId = crypto.randomUUID();
        return {
            cubeTypes: [...DEFAULT_CUBES],
            selectedCubeType: fallbackCubeType,
            selectedSessionId: sessionId,
            currentScramble: this.generateScramble(fallbackCubeType),
            settings: {
                theme: "system",
                triggerMode: "space",
                holdDelayMs: 500,
                autoSave: true,
                displayPrecision: "centiseconds",
                soundEnabled: false,
                sortOrder: "desc",
            },
            sessions: [
                {
                    id: sessionId,
                    name: "Main Session",
                    cubeType: fallbackCubeType,
                    createdAt: now,
                },
            ],
            solves: [],
        };
    }
    saveState() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    }
    get activeSession() {
        return (this.state.sessions.find((session) => session.id === this.state.selectedSessionId) ??
            this.state.sessions[0]);
    }
    get visibleSolves() {
        const filtered = this.state.solves.filter((solve) => solve.sessionId === this.activeSession.id);
        return [...filtered].sort((a, b) => {
            const compare = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
            return this.state.settings.sortOrder === "asc" ? compare : -compare;
        });
    }
    get chronologicalSolves() {
        return [...this.visibleSolves].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    }
    render() {
        this.applyTheme();
        const stats = this.computeStats(this.chronologicalSolves);
        const chartData = this.buildTrendChart(this.chronologicalSolves);
        const averageChart = this.buildAverageChart(this.chronologicalSolves, 5);
        const distributionChart = this.buildDistributionChart(this.chronologicalSolves);
        const recentSolve = this.visibleSolves[0] ?? null;
        this.root.innerHTML = `
      <main class="shell">
        <section class="hero">
          <div class="panel hero-main">
            <div class="eyebrow">Competition Timer / Speedcubing Culture</div>
            <div class="hero-showcase">
              <div class="hero-copy">
                <h1>Cube fast.<br/>See every split.<br/>Feel the comp vibe.</h1>
                <p>
                  A clearer, sharper timer for practice blocks, scramble drilling, session tracking,
                  and personal best hunting. This version leans into real speedcube colors, competition
                  energy, and recognizable faces from the scene instead of a generic dashboard look.
                </p>
                <div class="hero-chips">
                  <span class="hero-chip">WCA-style events</span>
                  <span class="hero-chip">PB tracking</span>
                  <span class="hero-chip">Session analytics</span>
                  <span class="hero-chip">Keyboard or touch start</span>
                </div>
                <div class="cube-grid" aria-hidden="true">
                  <span class="sticker white"></span>
                  <span class="sticker green"></span>
                  <span class="sticker red"></span>
                  <span class="sticker blue"></span>
                  <span class="sticker yellow"></span>
                  <span class="sticker orange"></span>
                  <span class="sticker red"></span>
                  <span class="sticker white"></span>
                  <span class="sticker green"></span>
                </div>
              </div>
              ${this.renderHeroGallery()}
            </div>
          </div>
          <div class="panel hero-side">
            <div class="mini-stat"><label>Current Event</label><strong>${this.escapeHtml(this.state.selectedCubeType)}</strong></div>
            <div class="mini-stat"><label>Current Session</label><strong>${this.escapeHtml(this.activeSession.name)}</strong></div>
            <div class="mini-stat"><label>Last Solve</label><strong>${recentSolve ? this.formatSolve(recentSolve) : "No solves yet"}</strong></div>
            <div class="mini-stat"><label>Total Solves</label><strong>${stats.total}</strong></div>
            <div class="legend-stack">${this.renderLegendCards()}</div>
          </div>
        </section>
        <section class="dashboard">
          <div class="stack">
            <section class="panel timer-card">
              <div class="toolbar">
                <div class="field">
                  <label for="cubeType">Event</label>
                  <select id="cubeType">${this.renderCubeOptions()}</select>
                </div>
                <div class="field">
                  <label for="sessionSelect">Session</label>
                  <select id="sessionSelect">${this.renderSessionOptions()}</select>
                </div>
                <div class="field">
                  <label for="newSessionName">New Session</label>
                  <input id="newSessionName" type="text" placeholder="Evening drilling block" />
                </div>
                <div class="field">
                  <label>&nbsp;</label>
                  <button class="button" id="createSessionButton">Create Session</button>
                </div>
              </div>
              <div class="scramble-card">
                <div class="section-head">
                  <div><h3>Scramble</h3><small>Standardized move strings per event</small></div>
                  <button class="ghost-button" id="newScrambleButton">New scramble</button>
                </div>
                <p class="scramble">${this.escapeHtml(this.state.currentScramble)}</p>
              </div>
              <div class="timer-stage" id="timerPad" tabindex="0" aria-label="Timer pad">
                <div class="tag">${this.renderStateLabel()}</div>
                <div class="time-display ${this.timerStateClass()}">${this.formatTime(this.displayTimeMs)}</div>
                <div class="time-hint">
                  Hold <strong>Space</strong> or press and hold the timer pad until it turns ready, then release to start.
                  Tap again or press <strong>Space</strong> to stop.
                </div>
              </div>
              <div class="timer-actions">
                <button class="time-button" data-penalty="none">Normal</button>
                <button class="time-button" data-penalty="+2">+2 Penalty</button>
                <button class="time-button" data-penalty="DNF">DNF</button>
                <button class="ghost-button" id="deleteLastButton">Delete last solve</button>
              </div>
            </section>
            <section class="panel section">
              <div class="section-head">
                <div><h2>Session Stats</h2><small>PBs, rolling averages, and stability for the active session</small></div>
                <span class="helper">${stats.total} solves</span>
              </div>
              <div class="stats-grid">
                ${this.renderStatCard("PB", this.formatNullable(stats.pb))}
                ${this.renderStatCard("Worst", this.formatNullable(stats.worst))}
                ${this.renderStatCard("Mean", this.formatNullable(stats.mean))}
                ${this.renderStatCard("Stability", stats.standardDeviation === null ? "--" : `${stats.standardDeviation.toFixed(2)}s sigma`)}
                ${this.renderStatCard("Current Ao5", this.formatNullable(stats.ao5))}
                ${this.renderStatCard("Current Ao12", this.formatNullable(stats.ao12))}
                ${this.renderStatCard("Best Ao5", this.formatNullable(stats.bestAo5))}
                ${this.renderStatCard("Best Ao12", this.formatNullable(stats.bestAo12))}
              </div>
            </section>
            <section class="panel section">
              <div class="section-head">
                <div><h2>History & Charts</h2><small>Session performance, rolling averages, and solve distribution</small></div>
              </div>
              <div class="history-grid">
                <div class="chart-card"><div class="section-head"><h2>Trend</h2><small>All valid solves</small></div>${chartData}</div>
                <div class="chart-card"><div class="section-head"><h2>Ao5 Flow</h2><small>Rolling average by solve</small></div>${averageChart}</div>
                <div class="chart-card"><div class="section-head"><h2>Distribution</h2><small>Grouped valid solve ranges</small></div>${distributionChart}</div>
                <div class="chart-card">
                  <div class="section-head"><h2>Milestones</h2><small>Consistency and penalties</small></div>
                  <div class="stats-grid">
                    ${this.renderStatCard("DNFs", String(stats.dnfCount))}
                    ${this.renderStatCard("+2", String(stats.plusTwoCount))}
                    ${this.renderStatCard("Completion", stats.total === 0 ? "--" : `${Math.round(((stats.total - stats.dnfCount) / stats.total) * 100)}%`)}
                    ${this.renderStatCard("Sessions", String(this.state.sessions.filter((session) => session.cubeType === this.state.selectedCubeType).length))}
                  </div>
                </div>
              </div>
            </section>
            <section class="panel section">
              <div class="section-head">
                <div><h2>Project & Data Controls</h2><small>Event setup, import/export, and session cleanup</small></div>
              </div>
              <div class="manage-grid">
                <div class="field"><label for="customCubeInput">Add custom event</label><input id="customCubeInput" type="text" placeholder="6x6 / FMC / Relay" /></div>
                <div class="field"><label>&nbsp;</label><button class="button" id="addCubeButton">Add event</button></div>
                <div class="field"><label>Export data</label><button class="ghost-button" id="exportJsonButton">Export JSON</button></div>
                <div class="field"><label>Export current session</label><button class="ghost-button" id="exportCsvButton">Export CSV</button></div>
                <div class="field"><label for="importFileInput">Import backup</label><input id="importFileInput" type="file" accept=".json,application/json" /></div>
                <div class="field"><label>Clear active session</label><button class="ghost-button" id="clearSessionButton">Delete all solves</button></div>
              </div>
            </section>
            <section class="panel section">
              <div class="section-head"><div><h2>Settings</h2><small>Theme, trigger behavior, display precision, and sorting</small></div></div>
              <div class="settings-grid">
                <div class="field"><label for="themeSelect">Theme</label><select id="themeSelect">
                  ${this.renderSelectedOption("light", "Light", this.state.settings.theme)}
                  ${this.renderSelectedOption("dark", "Dark", this.state.settings.theme)}
                  ${this.renderSelectedOption("system", "System", this.state.settings.theme)}
                </select></div>
                <div class="field"><label for="triggerSelect">Trigger mode</label><select id="triggerSelect">
                  ${this.renderSelectedOption("space", "Space key", this.state.settings.triggerMode)}
                  ${this.renderSelectedOption("touch", "Touch / pointer", this.state.settings.triggerMode)}
                </select></div>
                <div class="field"><label for="delaySelect">Hold delay</label><select id="delaySelect">
                  ${this.renderSelectedOption("300", "0.3s", String(this.state.settings.holdDelayMs))}
                  ${this.renderSelectedOption("500", "0.5s", String(this.state.settings.holdDelayMs))}
                  ${this.renderSelectedOption("1000", "1.0s", String(this.state.settings.holdDelayMs))}
                </select></div>
                <div class="field"><label for="precisionSelect">Display precision</label><select id="precisionSelect">
                  ${this.renderSelectedOption("centiseconds", "Seconds with 2 decimals", this.state.settings.displayPrecision)}
                  ${this.renderSelectedOption("milliseconds", "Milliseconds", this.state.settings.displayPrecision)}
                </select></div>
                <div class="field"><label for="sortSelect">Solve order</label><select id="sortSelect">
                  ${this.renderSelectedOption("desc", "Newest first", this.state.settings.sortOrder)}
                  ${this.renderSelectedOption("asc", "Oldest first", this.state.settings.sortOrder)}
                </select></div>
                <div class="field"><label>&nbsp;</label><button class="ghost-button" id="toggleAutosaveButton">Autosave: ${this.state.settings.autoSave ? "On" : "Off"}</button></div>
              </div>
              <p class="footer-note">Stackmat and cloud sync are future integrations; the app already separates timer state, sessions, and persistence for those next steps.</p>
            </section>
          </div>
          <aside class="panel side-panel">
            <div class="section-head"><div><h2>Solves</h2><small>Penalty edits, timestamps, and scramble history</small></div><span class="helper">${this.escapeHtml(this.activeSession.name)}</span></div>
            <div class="solve-list">${this.renderSolveList()}</div>
          </aside>
        </section>
      </main>
    `;
        this.attachEvents();
    }
    attachEvents() {
        this.getById("cubeType").onchange = (event) => {
            this.changeCubeType(event.currentTarget.value);
        };
        this.getById("sessionSelect").onchange = (event) => {
            this.state.selectedSessionId = event.currentTarget.value;
            this.saveAndRender();
        };
        this.getById("createSessionButton").onclick = () => {
            const input = this.getById("newSessionName");
            const name = input.value.trim() || `${this.state.selectedCubeType} Session ${this.countSessionsForCube() + 1}`;
            this.createSession(name);
            input.value = "";
        };
        this.getById("newScrambleButton").onclick = () => {
            this.state.currentScramble = this.generateScramble(this.state.selectedCubeType);
            this.saveAndRender();
        };
        this.getById("deleteLastButton").onclick = () => {
            const latest = this.visibleSolves[0];
            if (!latest)
                return;
            this.state.solves = this.state.solves.filter((solve) => solve.id !== latest.id);
            this.lastSolveId = null;
            this.saveAndRender();
        };
        this.getById("addCubeButton").onclick = () => {
            const input = this.getById("customCubeInput");
            const label = input.value.trim();
            if (!label)
                return;
            if (!this.state.cubeTypes.includes(label)) {
                this.state.cubeTypes.push(label);
            }
            this.changeCubeType(label);
            input.value = "";
        };
        this.getById("exportJsonButton").onclick = () => this.downloadJson();
        this.getById("exportCsvButton").onclick = () => this.downloadCsv();
        this.getById("importFileInput").onchange = (event) => this.importJson(event);
        this.getById("clearSessionButton").onclick = () => {
            this.state.solves = this.state.solves.filter((solve) => solve.sessionId !== this.activeSession.id);
            this.lastSolveId = null;
            this.saveAndRender();
        };
        this.getById("themeSelect").onchange = (event) => {
            this.state.settings.theme = event.currentTarget.value;
            this.saveAndRender();
        };
        this.getById("triggerSelect").onchange = (event) => {
            this.state.settings.triggerMode = event.currentTarget.value;
            this.saveAndRender();
        };
        this.getById("delaySelect").onchange = (event) => {
            this.state.settings.holdDelayMs = Number(event.currentTarget.value);
            this.saveAndRender();
        };
        this.getById("precisionSelect").onchange = (event) => {
            this.state.settings.displayPrecision = event.currentTarget.value;
            this.saveAndRender();
        };
        this.getById("sortSelect").onchange = (event) => {
            this.state.settings.sortOrder = event.currentTarget.value;
            this.saveAndRender();
        };
        this.getById("toggleAutosaveButton").onclick = () => {
            this.state.settings.autoSave = !this.state.settings.autoSave;
            this.saveAndRender();
        };
        const timerPad = this.getById("timerPad");
        timerPad.onpointerdown = (event) => {
            event.preventDefault();
            this.handlePress();
        };
        timerPad.onpointerup = (event) => {
            event.preventDefault();
            this.handleRelease();
        };
        timerPad.onpointerleave = () => {
            if (this.timerState === "holding" || this.timerState === "ready") {
                this.timerState = "idle";
                this.render();
            }
        };
        this.root.querySelectorAll("[data-penalty]").forEach((button) => {
            const penalty = button.dataset.penalty;
            if (this.lastSolveId && this.findSolve(this.lastSolveId)?.penalty === penalty) {
                button.classList.add("active");
            }
            button.onclick = () => this.applyPenaltyToLastSolve(penalty);
        });
        this.root.querySelectorAll("[data-edit-penalty]").forEach((button) => {
            button.onclick = () => {
                const solveId = button.dataset.solveId;
                const penalty = button.dataset.editPenalty;
                if (solveId)
                    this.applyPenalty(solveId, penalty);
            };
        });
        this.root.querySelectorAll("[data-delete-solve]").forEach((button) => {
            button.onclick = () => {
                const solveId = button.dataset.solveId;
                if (!solveId)
                    return;
                this.state.solves = this.state.solves.filter((solve) => solve.id !== solveId);
                if (this.lastSolveId === solveId)
                    this.lastSolveId = null;
                this.saveAndRender();
            };
        });
    }
    bindGlobalEvents() {
        window.addEventListener("keydown", (event) => {
            if (event.code !== "Space" || this.state.settings.triggerMode !== "space")
                return;
            if (event.target?.tagName === "INPUT")
                return;
            event.preventDefault();
            if (!event.repeat)
                this.handlePress();
        });
        window.addEventListener("keyup", (event) => {
            if (event.code !== "Space" || this.state.settings.triggerMode !== "space")
                return;
            event.preventDefault();
            this.handleRelease();
        });
    }
    handlePress() {
        if (this.timerState === "running") {
            this.stopTimer();
            return;
        }
        if (this.timerState !== "idle")
            return;
        this.timerState = "holding";
        this.holdStartAt = performance.now();
        this.render();
    }
    handleRelease() {
        if (this.timerState === "ready") {
            this.startTimer();
            return;
        }
        if (this.timerState === "holding") {
            this.timerState = "idle";
            this.render();
        }
    }
    startTimer() {
        this.timerState = "running";
        this.runStartAt = performance.now();
        this.displayTimeMs = 0;
        this.render();
        this.playBeep(880, 0.04);
    }
    stopTimer() {
        const elapsed = Math.max(0, performance.now() - this.runStartAt);
        this.displayTimeMs = elapsed;
        this.timerState = "idle";
        this.saveSolve(elapsed);
        this.playBeep(540, 0.06);
        this.render();
    }
    saveSolve(rawTimeMs) {
        const solve = {
            id: crypto.randomUUID(),
            rawTimeMs,
            finalTimeMs: rawTimeMs,
            penalty: "none",
            scramble: this.state.currentScramble,
            cubeType: this.state.selectedCubeType,
            sessionId: this.activeSession.id,
            createdAt: new Date().toISOString(),
        };
        this.state.solves.push(solve);
        this.lastSolveId = solve.id;
        this.state.currentScramble = this.generateScramble(this.state.selectedCubeType);
        if (this.state.settings.autoSave)
            this.saveState();
    }
    applyPenaltyToLastSolve(penalty) {
        if (!this.lastSolveId)
            return;
        this.applyPenalty(this.lastSolveId, penalty);
    }
    applyPenalty(solveId, penalty) {
        const solve = this.findSolve(solveId);
        if (!solve)
            return;
        solve.penalty = penalty;
        solve.finalTimeMs = penalty === "DNF" ? null : penalty === "+2" ? solve.rawTimeMs + 2000 : solve.rawTimeMs;
        this.saveAndRender();
    }
    findSolve(id) {
        return this.state.solves.find((solve) => solve.id === id);
    }
    changeCubeType(cubeType) {
        this.state.selectedCubeType = cubeType;
        const matchingSession = this.state.sessions.find((session) => session.cubeType === cubeType);
        if (matchingSession) {
            this.state.selectedSessionId = matchingSession.id;
        }
        else {
            this.createSession("Main Session", cubeType);
            return;
        }
        this.state.currentScramble = this.generateScramble(cubeType);
        this.saveAndRender();
    }
    createSession(name, cubeType = this.state.selectedCubeType) {
        const session = {
            id: crypto.randomUUID(),
            name,
            cubeType,
            createdAt: new Date().toISOString(),
        };
        this.state.sessions.push(session);
        this.state.selectedCubeType = cubeType;
        this.state.selectedSessionId = session.id;
        this.state.currentScramble = this.generateScramble(cubeType);
        this.saveAndRender();
    }
    countSessionsForCube() {
        return this.state.sessions.filter((session) => session.cubeType === this.state.selectedCubeType).length;
    }
    computeStats(solves) {
        const valid = solves.filter((solve) => solve.finalTimeMs !== null).map((solve) => solve.finalTimeMs);
        const pb = valid.length ? Math.min(...valid) : null;
        const worst = valid.length ? Math.max(...valid) : null;
        const mean = valid.length ? valid.reduce((sum, time) => sum + time, 0) / valid.length : null;
        const standardDeviation = valid.length > 1 && mean !== null
            ? Math.sqrt(valid.reduce((sum, time) => sum + (time - mean) ** 2, 0) / valid.length) / 1000
            : null;
        return {
            pb,
            worst,
            mean,
            standardDeviation,
            ao5: this.computeAverageOf(solves, 5),
            ao12: this.computeAverageOf(solves, 12),
            bestAo5: this.computeBestAverageOf(solves, 5),
            bestAo12: this.computeBestAverageOf(solves, 12),
            total: solves.length,
            dnfCount: solves.filter((solve) => solve.penalty === "DNF").length,
            plusTwoCount: solves.filter((solve) => solve.penalty === "+2").length,
        };
    }
    computeAverageOf(solves, size) {
        if (solves.length < size)
            return null;
        return this.computeTrimmedAverage(solves.slice(-size));
    }
    computeBestAverageOf(solves, size) {
        if (solves.length < size)
            return null;
        let best = null;
        for (let index = size; index <= solves.length; index += 1) {
            const average = this.computeTrimmedAverage(solves.slice(index - size, index));
            if (average !== null && (best === null || average < best))
                best = average;
        }
        return best;
    }
    computeTrimmedAverage(window) {
        const values = window.map((solve) => solve.finalTimeMs);
        const dnfCount = values.filter((value) => value === null).length;
        if (dnfCount > 1)
            return null;
        const sortable = values.map((value) => value ?? Number.POSITIVE_INFINITY).sort((a, b) => a - b);
        const trimmed = sortable.slice(1, -1);
        if (!trimmed.length || trimmed.some((value) => !Number.isFinite(value)))
            return null;
        return trimmed.reduce((sum, value) => sum + value, 0) / trimmed.length;
    }
    buildTrendChart(solves) {
        const valid = solves
            .map((solve, index) => ({ x: index + 1, y: solve.finalTimeMs }))
            .filter((point) => point.y !== null);
        return this.buildLineChart(valid, "No valid solves yet");
    }
    buildAverageChart(solves, windowSize) {
        const points = [];
        for (let index = windowSize; index <= solves.length; index += 1) {
            const average = this.computeTrimmedAverage(solves.slice(index - windowSize, index));
            if (average !== null)
                points.push({ x: index, y: average });
        }
        return this.buildLineChart(points, `Need at least ${windowSize} solves`);
    }
    buildLineChart(points, emptyLabel) {
        if (!points.length)
            return `<div class="empty">${emptyLabel}</div>`;
        const width = 460;
        const height = 220;
        const padding = 24;
        const values = points.map((point) => point.y);
        const min = Math.min(...values);
        const max = Math.max(...values);
        const range = Math.max(max - min, 1);
        const xMax = Math.max(...points.map((point) => point.x));
        const path = points
            .map((point, index) => {
            const x = padding + ((width - padding * 2) * point.x) / Math.max(xMax, 1);
            const y = height - padding - ((height - padding * 2) * (point.y - min)) / range;
            return `${index === 0 ? "M" : "L"} ${x.toFixed(2)} ${y.toFixed(2)}`;
        })
            .join(" ");
        const circles = points
            .map((point) => {
            const x = padding + ((width - padding * 2) * point.x) / Math.max(xMax, 1);
            const y = height - padding - ((height - padding * 2) * (point.y - min)) / range;
            return `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="4.5" fill="#ff6b35"></circle>`;
        })
            .join("");
        return `
      <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Performance chart">
        <rect x="0" y="0" width="${width}" height="${height}" rx="20" fill="rgba(255,255,255,0.45)"></rect>
        <path d="${path}" fill="none" stroke="#e5521d" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"></path>
        ${circles}
        <text x="${padding}" y="${padding}" fill="#6c6258" font-size="12">Fastest ${this.formatTime(min)}</text>
        <text x="${padding}" y="${height - 8}" fill="#6c6258" font-size="12">Slowest ${this.formatTime(max)}</text>
      </svg>
    `;
    }
    buildDistributionChart(solves) {
        const validSeconds = solves.filter((solve) => solve.finalTimeMs !== null).map((solve) => solve.finalTimeMs / 1000);
        if (!validSeconds.length)
            return `<div class="empty">Solve a few times to see your range buckets</div>`;
        const min = Math.floor(Math.min(...validSeconds));
        const max = Math.ceil(Math.max(...validSeconds));
        const bucketCount = Math.min(6, Math.max(1, max - min || 1));
        const width = 460;
        const height = 220;
        const barWidth = 48;
        const gap = 18;
        const counts = Array.from({ length: bucketCount }, (_, index) => {
            const start = min + index;
            const end = start + 1;
            const count = validSeconds.filter((value) => value >= start && value < end).length;
            return { start, end, count };
        });
        const peak = Math.max(...counts.map((bucket) => bucket.count), 1);
        const bars = counts.map((bucket, index) => {
            const x = 32 + index * (barWidth + gap);
            const barHeight = (bucket.count / peak) * 128;
            const y = 168 - barHeight;
            return `
        <rect x="${x}" y="${y}" width="${barWidth}" height="${barHeight}" rx="12" fill="#ffb36b"></rect>
        <text x="${x + barWidth / 2}" y="188" text-anchor="middle" fill="#6c6258" font-size="11">${bucket.start}-${bucket.end}s</text>
        <text x="${x + barWidth / 2}" y="${Math.max(y - 8, 18)}" text-anchor="middle" fill="#1f1c16" font-size="12">${bucket.count}</text>
      `;
        }).join("");
        return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Solve distribution chart"><rect x="0" y="0" width="${width}" height="${height}" rx="20" fill="rgba(255,255,255,0.45)"></rect>${bars}</svg>`;
    }
    generateScramble(cubeType) {
        const length = SCRAMBLE_LENGTHS[cubeType] ?? 20;
        if (cubeType === "Clock") {
            const pins = ["UR", "DR", "DL", "UL"];
            const moves = ["U", "R", "D", "L", "ALL"];
            return Array.from({ length }, (_, index) => {
                const move = moves[index % moves.length];
                const value = Math.floor(Math.random() * 12) - 5;
                const pin = pins[Math.floor(Math.random() * pins.length)];
                return `${move}${value >= 0 ? "+" : ""}${value} ${pin}`;
            }).join(" / ");
        }
        const family = cubeType === "Pyraminx" || cubeType === "Skewb"
            ? ["R", "L", "U", "B"]
            : ["R", "L", "U", "D", "F", "B"];
        const suffixes = ["", "'", "2"];
        const sequence = [];
        let previous = "";
        while (sequence.length < length) {
            const base = family[Math.floor(Math.random() * family.length)];
            if (base === previous)
                continue;
            previous = base;
            const suffix = suffixes[Math.floor(Math.random() * suffixes.length)];
            sequence.push(`${base}${suffix}`);
        }
        if (cubeType === "Pyraminx") {
            const tips = ["l", "r", "u", "b"].filter(() => Math.random() > 0.45).map((move) => `${move}${Math.random() > 0.5 ? "'" : ""}`);
            sequence.push(...tips);
        }
        return sequence.join(" ");
    }
    renderCubeOptions() {
        return this.state.cubeTypes.map((cube) => this.renderSelectedOption(cube, cube, this.state.selectedCubeType)).join("");
    }
    renderSessionOptions() {
        return this.state.sessions
            .filter((session) => session.cubeType === this.state.selectedCubeType)
            .map((session) => this.renderSelectedOption(session.id, session.name, this.state.selectedSessionId))
            .join("");
    }
    renderSelectedOption(value, label, selectedValue) {
        const selected = value === selectedValue ? "selected" : "";
        return `<option value="${this.escapeHtml(value)}" ${selected}>${this.escapeHtml(label)}</option>`;
    }
    renderStateLabel() {
        if (this.timerState === "holding")
            return "Holding";
        if (this.timerState === "ready")
            return "Ready";
        if (this.timerState === "running")
            return "Running";
        return "Idle";
    }
    timerStateClass() {
        if (this.timerState === "ready")
            return "ready";
        if (this.timerState === "running")
            return "running";
        return "";
    }
    renderHeroGallery() {
        return `
      <div class="photo-wall">
        ${HERO_MEDIA.map((item, index) => `
          <article class="photo-card ${index === 0 ? "wide" : ""}">
            <img src="${this.escapeHtml(item.imageUrl)}" alt="${this.escapeHtml(item.title)}" loading="lazy" />
            <div class="photo-overlay">
              <strong>${this.escapeHtml(item.title)}</strong>
              <p>${this.escapeHtml(item.subtitle)}</p>
              <a href="${this.escapeHtml(item.sourceUrl)}" target="_blank" rel="noreferrer">${this.escapeHtml(item.credit)}</a>
            </div>
          </article>
        `).join("")}
      </div>
    `;
    }
    renderLegendCards() {
        return CUBING_ICONS.map((item) => `
      <article class="legend-card">
        <span class="legend-kicker">Cubing icon</span>
        <strong>${this.escapeHtml(item.name)}</strong>
        <p>${this.escapeHtml(item.detail)}</p>
      </article>
    `).join("");
    }
    renderStatCard(label, value) {
        return `<article class="stat-card"><span>${this.escapeHtml(label)}</span><strong>${this.escapeHtml(value)}</strong></article>`;
    }
    renderSolveList() {
        if (!this.visibleSolves.length) {
            return `<div class="empty">No solves in this session yet. Start the timer and your history will appear here.</div>`;
        }
        return this.visibleSolves.map((solve, index) => {
            const created = new Date(solve.createdAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
            return `
        <article class="solve-row">
          <div>
            <strong>#${this.visibleSolves.length - index} ${this.formatSolve(solve)}</strong>
            <div class="solve-meta">
              <span>${created}</span>
              <span>${this.escapeHtml(solve.cubeType)}</span>
              ${solve.penalty === "+2" ? '<span class="pill">+2 applied</span>' : ""}
              ${solve.penalty === "DNF" ? '<span class="pill warn">DNF</span>' : ""}
            </div>
            <div class="solve-meta">${this.escapeHtml(solve.scramble)}</div>
          </div>
          <div class="solve-actions">
            <button class="ghost-button" data-edit-penalty="none" data-solve-id="${solve.id}">Normal</button>
            <button class="ghost-button" data-edit-penalty="+2" data-solve-id="${solve.id}">+2</button>
            <button class="ghost-button" data-edit-penalty="DNF" data-solve-id="${solve.id}">DNF</button>
            <button class="ghost-button" data-delete-solve="true" data-solve-id="${solve.id}">Delete</button>
          </div>
        </article>
      `;
        }).join("");
    }
    formatSolve(solve) {
        return solve.penalty === "DNF" ? "DNF" : this.formatTime(solve.finalTimeMs ?? solve.rawTimeMs);
    }
    formatNullable(timeMs) {
        return timeMs === null ? "--" : this.formatTime(timeMs);
    }
    formatTime(timeMs) {
        const totalMs = Math.max(0, Math.floor(timeMs));
        const minutes = Math.floor(totalMs / 60000);
        const seconds = Math.floor((totalMs % 60000) / 1000);
        const milliseconds = totalMs % 1000;
        if (this.state.settings.displayPrecision === "milliseconds") {
            if (minutes > 0)
                return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(milliseconds).padStart(3, "0")}`;
            return `${seconds}.${String(milliseconds).padStart(3, "0")}`;
        }
        const centiseconds = Math.floor(milliseconds / 10);
        if (minutes > 0)
            return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(centiseconds).padStart(2, "0")}`;
        return `${seconds}.${String(centiseconds).padStart(2, "0")}`;
    }
    applyTheme() {
        const theme = this.state.settings.theme;
        const isDark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
        const body = document.body;
        if (!isDark) {
            body.style.setProperty("--bg", "#eff4ff");
            body.style.setProperty("--bg-2", "#d9e8ff");
            body.style.setProperty("--surface", "rgba(255, 255, 255, 0.95)");
            body.style.setProperty("--surface-2", "rgba(245, 249, 255, 0.98)");
            body.style.setProperty("--surface-3", "rgba(232, 240, 252, 0.98)");
            body.style.setProperty("--line", "rgba(27, 54, 97, 0.12)");
            body.style.setProperty("--text", "#0f1c2f");
            body.style.setProperty("--muted", "#4e6487");
            return;
        }
        body.style.setProperty("--bg", "#07111f");
        body.style.setProperty("--bg-2", "#0d1c30");
        body.style.setProperty("--surface", "rgba(9, 18, 31, 0.92)");
        body.style.setProperty("--surface-2", "rgba(12, 25, 43, 0.96)");
        body.style.setProperty("--surface-3", "rgba(18, 35, 58, 0.96)");
        body.style.setProperty("--line", "rgba(166, 197, 255, 0.16)");
        body.style.setProperty("--text", "#f6fbff");
        body.style.setProperty("--muted", "#9eb1cb");
    }
    downloadJson() {
        const blob = new Blob([JSON.stringify(this.state, null, 2)], { type: "application/json" });
        this.downloadBlob(blob, `cubing-timer-backup-${this.state.selectedCubeType}.json`);
    }
    downloadCsv() {
        const header = ["id", "createdAt", "cubeType", "session", "penalty", "rawTimeMs", "finalTimeMs", "scramble"];
        const rows = this.chronologicalSolves.map((solve) => [
            solve.id,
            solve.createdAt,
            solve.cubeType,
            this.activeSession.name,
            solve.penalty,
            String(Math.round(solve.rawTimeMs)),
            solve.finalTimeMs === null ? "DNF" : String(Math.round(solve.finalTimeMs)),
            `"${solve.scramble.replace(/"/g, '""')}"`,
        ]);
        const csv = [header.join(","), ...rows.map((row) => row.join(","))].join("\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
        this.downloadBlob(blob, `${this.state.selectedCubeType}-${this.activeSession.name.replace(/\s+/g, "-").toLowerCase()}.csv`);
    }
    downloadBlob(blob, fileName) {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = fileName;
        anchor.click();
        URL.revokeObjectURL(url);
    }
    importJson(event) {
        const input = event.currentTarget;
        const file = input.files?.[0];
        if (!file)
            return;
        const reader = new FileReader();
        reader.onload = () => {
            try {
                this.state = JSON.parse(String(reader.result));
                this.lastSolveId = null;
                this.saveAndRender();
            }
            catch {
                window.alert("Could not import that JSON backup.");
            }
        };
        reader.readAsText(file);
    }
    saveAndRender() {
        this.saveState();
        this.render();
    }
    getById(id) {
        const element = this.root.querySelector(`#${id}`);
        if (!element)
            throw new Error(`Missing element: ${id}`);
        return element;
    }
    escapeHtml(value) {
        return value
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }
    playBeep(frequency, durationSeconds) {
        if (!this.state.settings.soundEnabled)
            return;
        const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextCtor)
            return;
        const context = new AudioContextCtor();
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = "triangle";
        oscillator.frequency.value = frequency;
        gain.gain.value = 0.03;
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start();
        oscillator.stop(context.currentTime + durationSeconds);
        oscillator.onended = () => void context.close();
    }
}
const root = document.querySelector("#app");
if (!root)
    throw new Error("App root not found.");
new CubingTimerApp(root);
