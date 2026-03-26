type TimerState = "idle" | "holding" | "ready" | "running";
type Penalty = "none" | "+2" | "DNF";
type Theme = "light" | "dark" | "system";
type SortOrder = "desc" | "asc";
type DisplayPrecision = "centiseconds" | "milliseconds";

interface SolveRecord {
  id: string;
  rawTimeMs: number;
  finalTimeMs: number | null;
  penalty: Penalty;
  scramble: string;
  cubeType: string;
  sessionId: string;
  createdAt: string;
}

interface SessionRecord {
  id: string;
  name: string;
  cubeType: string;
  createdAt: string;
}

interface SettingsState {
  theme: Theme;
  triggerMode: "space" | "touch";
  holdDelayMs: number;
  autoSave: boolean;
  displayPrecision: DisplayPrecision;
  soundEnabled: boolean;
  sortOrder: SortOrder;
}

interface AppState {
  cubeTypes: string[];
  selectedCubeType: string;
  sessions: SessionRecord[];
  selectedSessionId: string;
  solves: SolveRecord[];
  currentScramble: string;
  settings: SettingsState;
}

interface StatsSummary {
  pb: number | null;
  worst: number | null;
  mean: number | null;
  standardDeviation: number | null;
  ao5: number | null;
  ao12: number | null;
  bestAo5: number | null;
  bestAo12: number | null;
  total: number;
  dnfCount: number;
  plusTwoCount: number;
}

const STORAGE_KEY = "cubing_timer_lab_v1";
const DEFAULT_CUBES = ["3x3", "2x2", "4x4", "5x5", "Pyraminx", "Skewb", "Clock", "OH", "Feet"];
const SCRAMBLE_LENGTHS: Record<string, number> = {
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
] as const;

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
] as const;

class CubingTimerApp {
  private state: AppState;
  private timerState: TimerState = "idle";
  private holdStartAt = 0;
  private runStartAt = 0;
  private animationFrame = 0;
  private displayTimeMs = 0;
  private lastSolveId: string | null = null;

  constructor(private readonly root: HTMLElement) {
    this.state = this.loadState();
    this.render();
    this.bindGlobalEvents();
    this.tick();
  }

  private loadState(): AppState {
    const fallbackCubeType = "3x3";
    const now = new Date().toISOString();

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AppState;
        if (parsed?.sessions?.length) {
          return parsed;
        }
      }
    } catch {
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

  private saveState(): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
  }

  private get activeSession(): SessionRecord {
    return (
      this.state.sessions.find((session) => session.id === this.state.selectedSessionId) ??
      this.state.sessions[0]
    );
  }

  private get visibleSolves(): SolveRecord[] {
    const filtered = this.state.solves.filter((solve) => solve.sessionId === this.activeSession.id);
    return [...filtered].sort((a, b) => {
      const compare = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      return this.state.settings.sortOrder === "asc" ? compare : -compare;
    });
  }

  private get chronologicalSolves(): SolveRecord[] {
    return [...this.visibleSolves].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );
  }

  private render(): void {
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

  private attachEvents(): void {
    this.getById<HTMLSelectElement>("cubeType").onchange = (event) => {
      this.changeCubeType((event.currentTarget as HTMLSelectElement).value);
    };
    this.getById<HTMLSelectElement>("sessionSelect").onchange = (event) => {
      this.state.selectedSessionId = (event.currentTarget as HTMLSelectElement).value;
      this.saveAndRender();
    };
    this.getById<HTMLButtonElement>("createSessionButton").onclick = () => {
      const input = this.getById<HTMLInputElement>("newSessionName");
      const name = input.value.trim() || `${this.state.selectedCubeType} Session ${this.countSessionsForCube() + 1}`;
      this.createSession(name);
      input.value = "";
    };
    this.getById<HTMLButtonElement>("newScrambleButton").onclick = () => {
      this.state.currentScramble = this.generateScramble(this.state.selectedCubeType);
      this.saveAndRender();
    };
    this.getById<HTMLButtonElement>("deleteLastButton").onclick = () => {
      const latest = this.visibleSolves[0];
      if (!latest) return;
      this.state.solves = this.state.solves.filter((solve) => solve.id !== latest.id);
      this.lastSolveId = null;
      this.saveAndRender();
    };
    this.getById<HTMLButtonElement>("addCubeButton").onclick = () => {
      const input = this.getById<HTMLInputElement>("customCubeInput");
      const label = input.value.trim();
      if (!label) return;
      if (!this.state.cubeTypes.includes(label)) {
        this.state.cubeTypes.push(label);
      }
      this.changeCubeType(label);
      input.value = "";
    };
    this.getById<HTMLButtonElement>("exportJsonButton").onclick = () => this.downloadJson();
    this.getById<HTMLButtonElement>("exportCsvButton").onclick = () => this.downloadCsv();
    this.getById<HTMLInputElement>("importFileInput").onchange = (event) => this.importJson(event);
    this.getById<HTMLButtonElement>("clearSessionButton").onclick = () => {
      this.state.solves = this.state.solves.filter((solve) => solve.sessionId !== this.activeSession.id);
      this.lastSolveId = null;
      this.saveAndRender();
    };

    this.getById<HTMLSelectElement>("themeSelect").onchange = (event) => {
      this.state.settings.theme = (event.currentTarget as HTMLSelectElement).value as Theme;
      this.saveAndRender();
    };
    this.getById<HTMLSelectElement>("triggerSelect").onchange = (event) => {
      this.state.settings.triggerMode = (event.currentTarget as HTMLSelectElement).value as "space" | "touch";
      this.saveAndRender();
    };
    this.getById<HTMLSelectElement>("delaySelect").onchange = (event) => {
      this.state.settings.holdDelayMs = Number((event.currentTarget as HTMLSelectElement).value);
      this.saveAndRender();
    };
    this.getById<HTMLSelectElement>("precisionSelect").onchange = (event) => {
      this.state.settings.displayPrecision = (event.currentTarget as HTMLSelectElement).value as DisplayPrecision;
      this.saveAndRender();
    };
    this.getById<HTMLSelectElement>("sortSelect").onchange = (event) => {
      this.state.settings.sortOrder = (event.currentTarget as HTMLSelectElement).value as SortOrder;
      this.saveAndRender();
    };
    this.getById<HTMLButtonElement>("toggleAutosaveButton").onclick = () => {
      this.state.settings.autoSave = !this.state.settings.autoSave;
      this.saveAndRender();
    };

    const timerPad = this.getById<HTMLElement>("timerPad");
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

    this.root.querySelectorAll<HTMLButtonElement>("[data-penalty]").forEach((button) => {
      const penalty = button.dataset.penalty as Penalty;
      if (this.lastSolveId && this.findSolve(this.lastSolveId)?.penalty === penalty) {
        button.classList.add("active");
      }
      button.onclick = () => this.applyPenaltyToLastSolve(penalty);
    });
    this.root.querySelectorAll<HTMLButtonElement>("[data-edit-penalty]").forEach((button) => {
      button.onclick = () => {
        const solveId = button.dataset.solveId;
        const penalty = button.dataset.editPenalty as Penalty;
        if (solveId) this.applyPenalty(solveId, penalty);
      };
    });
    this.root.querySelectorAll<HTMLButtonElement>("[data-delete-solve]").forEach((button) => {
      button.onclick = () => {
        const solveId = button.dataset.solveId;
        if (!solveId) return;
        this.state.solves = this.state.solves.filter((solve) => solve.id !== solveId);
        if (this.lastSolveId === solveId) this.lastSolveId = null;
        this.saveAndRender();
      };
    });
  }

  private bindGlobalEvents(): void {
    window.addEventListener("keydown", (event) => {
      if (event.code !== "Space" || this.state.settings.triggerMode !== "space") return;
      if ((event.target as HTMLElement | null)?.tagName === "INPUT") return;
      event.preventDefault();
      if (!event.repeat) this.handlePress();
    });
    window.addEventListener("keyup", (event) => {
      if (event.code !== "Space" || this.state.settings.triggerMode !== "space") return;
      event.preventDefault();
      this.handleRelease();
    });
  }

  private handlePress(): void {
    if (this.timerState === "running") {
      this.stopTimer();
      return;
    }
    if (this.timerState !== "idle") return;
    this.timerState = "holding";
    this.holdStartAt = performance.now();
    this.render();
  }

  private handleRelease(): void {
    if (this.timerState === "ready") {
      this.startTimer();
      return;
    }
    if (this.timerState === "holding") {
      this.timerState = "idle";
      this.render();
    }
  }

  private startTimer(): void {
    this.timerState = "running";
    this.runStartAt = performance.now();
    this.displayTimeMs = 0;
    this.render();
    this.playBeep(880, 0.04);
  }

  private stopTimer(): void {
    const elapsed = Math.max(0, performance.now() - this.runStartAt);
    this.displayTimeMs = elapsed;
    this.timerState = "idle";
    this.saveSolve(elapsed);
    this.playBeep(540, 0.06);
    this.render();
  }

  private saveSolve(rawTimeMs: number): void {
    const solve: SolveRecord = {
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
    if (this.state.settings.autoSave) this.saveState();
  }

  private applyPenaltyToLastSolve(penalty: Penalty): void {
    if (!this.lastSolveId) return;
    this.applyPenalty(this.lastSolveId, penalty);
  }

  private applyPenalty(solveId: string, penalty: Penalty): void {
    const solve = this.findSolve(solveId);
    if (!solve) return;
    solve.penalty = penalty;
    solve.finalTimeMs = penalty === "DNF" ? null : penalty === "+2" ? solve.rawTimeMs + 2000 : solve.rawTimeMs;
    this.saveAndRender();
  }

  private findSolve(id: string): SolveRecord | undefined {
    return this.state.solves.find((solve) => solve.id === id);
  }

  private changeCubeType(cubeType: string): void {
    this.state.selectedCubeType = cubeType;
    const matchingSession = this.state.sessions.find((session) => session.cubeType === cubeType);
    if (matchingSession) {
      this.state.selectedSessionId = matchingSession.id;
    } else {
      this.createSession("Main Session", cubeType);
      return;
    }
    this.state.currentScramble = this.generateScramble(cubeType);
    this.saveAndRender();
  }

  private createSession(name: string, cubeType = this.state.selectedCubeType): void {
    const session: SessionRecord = {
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

  private countSessionsForCube(): number {
    return this.state.sessions.filter((session) => session.cubeType === this.state.selectedCubeType).length;
  }

  private computeStats(solves: SolveRecord[]): StatsSummary {
    const valid = solves.filter((solve) => solve.finalTimeMs !== null).map((solve) => solve.finalTimeMs as number);
    const pb = valid.length ? Math.min(...valid) : null;
    const worst = valid.length ? Math.max(...valid) : null;
    const mean = valid.length ? valid.reduce((sum, time) => sum + time, 0) / valid.length : null;
    const standardDeviation =
      valid.length > 1 && mean !== null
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

  private computeAverageOf(solves: SolveRecord[], size: number): number | null {
    if (solves.length < size) return null;
    return this.computeTrimmedAverage(solves.slice(-size));
  }

  private computeBestAverageOf(solves: SolveRecord[], size: number): number | null {
    if (solves.length < size) return null;
    let best: number | null = null;
    for (let index = size; index <= solves.length; index += 1) {
      const average = this.computeTrimmedAverage(solves.slice(index - size, index));
      if (average !== null && (best === null || average < best)) best = average;
    }
    return best;
  }

  private computeTrimmedAverage(window: SolveRecord[]): number | null {
    const values = window.map((solve) => solve.finalTimeMs);
    const dnfCount = values.filter((value) => value === null).length;
    if (dnfCount > 1) return null;
    const sortable = values.map((value) => value ?? Number.POSITIVE_INFINITY).sort((a, b) => a - b);
    const trimmed = sortable.slice(1, -1);
    if (!trimmed.length || trimmed.some((value) => !Number.isFinite(value))) return null;
    return trimmed.reduce((sum, value) => sum + value, 0) / trimmed.length;
  }

  private buildTrendChart(solves: SolveRecord[]): string {
    const valid = solves
      .map((solve, index) => ({ x: index + 1, y: solve.finalTimeMs }))
      .filter((point) => point.y !== null) as Array<{ x: number; y: number }>;
    return this.buildLineChart(valid, "No valid solves yet");
  }

  private buildAverageChart(solves: SolveRecord[], windowSize: number): string {
    const points: Array<{ x: number; y: number }> = [];
    for (let index = windowSize; index <= solves.length; index += 1) {
      const average = this.computeTrimmedAverage(solves.slice(index - windowSize, index));
      if (average !== null) points.push({ x: index, y: average });
    }
    return this.buildLineChart(points, `Need at least ${windowSize} solves`);
  }

  private buildLineChart(points: Array<{ x: number; y: number }>, emptyLabel: string): string {
    if (!points.length) return `<div class="empty">${emptyLabel}</div>`;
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

  private buildDistributionChart(solves: SolveRecord[]): string {
    const validSeconds = solves.filter((solve) => solve.finalTimeMs !== null).map((solve) => (solve.finalTimeMs as number) / 1000);
    if (!validSeconds.length) return `<div class="empty">Solve a few times to see your range buckets</div>`;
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

  private generateScramble(cubeType: string): string {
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
    const family =
      cubeType === "Pyraminx" || cubeType === "Skewb"
        ? ["R", "L", "U", "B"]
        : ["R", "L", "U", "D", "F", "B"];
    const suffixes = ["", "'", "2"];
    const sequence: string[] = [];
    let previous = "";
    while (sequence.length < length) {
      const base = family[Math.floor(Math.random() * family.length)];
      if (base === previous) continue;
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

  private renderCubeOptions(): string {
    return this.state.cubeTypes.map((cube) => this.renderSelectedOption(cube, cube, this.state.selectedCubeType)).join("");
  }

  private renderSessionOptions(): string {
    return this.state.sessions
      .filter((session) => session.cubeType === this.state.selectedCubeType)
      .map((session) => this.renderSelectedOption(session.id, session.name, this.state.selectedSessionId))
      .join("");
  }

  private renderSelectedOption(value: string, label: string, selectedValue: string): string {
    const selected = value === selectedValue ? "selected" : "";
    return `<option value="${this.escapeHtml(value)}" ${selected}>${this.escapeHtml(label)}</option>`;
  }

  private renderStateLabel(): string {
    if (this.timerState === "holding") return "Holding";
    if (this.timerState === "ready") return "Ready";
    if (this.timerState === "running") return "Running";
    return "Idle";
  }

  private timerStateClass(): string {
    if (this.timerState === "ready") return "ready";
    if (this.timerState === "running") return "running";
    return "";
  }

  private renderHeroGallery(): string {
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

  private renderLegendCards(): string {
    return CUBING_ICONS.map((item) => `
      <article class="legend-card">
        <span class="legend-kicker">Cubing icon</span>
        <strong>${this.escapeHtml(item.name)}</strong>
        <p>${this.escapeHtml(item.detail)}</p>
      </article>
    `).join("");
  }

  private renderStatCard(label: string, value: string): string {
    return `<article class="stat-card"><span>${this.escapeHtml(label)}</span><strong>${this.escapeHtml(value)}</strong></article>`;
  }

  private renderSolveList(): string {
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

  private formatSolve(solve: SolveRecord): string {
    return solve.penalty === "DNF" ? "DNF" : this.formatTime(solve.finalTimeMs ?? solve.rawTimeMs);
  }

  private formatNullable(timeMs: number | null): string {
    return timeMs === null ? "--" : this.formatTime(timeMs);
  }

  private formatTime(timeMs: number): string {
    const totalMs = Math.max(0, Math.floor(timeMs));
    const minutes = Math.floor(totalMs / 60000);
    const seconds = Math.floor((totalMs % 60000) / 1000);
    const milliseconds = totalMs % 1000;
    if (this.state.settings.displayPrecision === "milliseconds") {
      if (minutes > 0) return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(milliseconds).padStart(3, "0")}`;
      return `${seconds}.${String(milliseconds).padStart(3, "0")}`;
    }
    const centiseconds = Math.floor(milliseconds / 10);
    if (minutes > 0) return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(centiseconds).padStart(2, "0")}`;
    return `${seconds}.${String(centiseconds).padStart(2, "0")}`;
  }

  private tick = (): void => {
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
      if (display) display.textContent = this.formatTime(this.displayTimeMs);
    }
    this.animationFrame = window.requestAnimationFrame(this.tick);
  };

  private applyTheme(): void {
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

  private downloadJson(): void {
    const blob = new Blob([JSON.stringify(this.state, null, 2)], { type: "application/json" });
    this.downloadBlob(blob, `cubing-timer-backup-${this.state.selectedCubeType}.json`);
  }

  private downloadCsv(): void {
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

  private downloadBlob(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  private importJson(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        this.state = JSON.parse(String(reader.result)) as AppState;
        this.lastSolveId = null;
        this.saveAndRender();
      } catch {
        window.alert("Could not import that JSON backup.");
      }
    };
    reader.readAsText(file);
  }

  private saveAndRender(): void {
    this.saveState();
    this.render();
  }

  private getById<T extends HTMLElement>(id: string): T {
    const element = this.root.querySelector<T>(`#${id}`);
    if (!element) throw new Error(`Missing element: ${id}`);
    return element;
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  private playBeep(frequency: number, durationSeconds: number): void {
    if (!this.state.settings.soundEnabled) return;
    const AudioContextCtor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return;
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

const root = document.querySelector<HTMLElement>("#app");
if (!root) throw new Error("App root not found.");
new CubingTimerApp(root);
