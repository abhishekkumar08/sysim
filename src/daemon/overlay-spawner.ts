import { spawn, ChildProcess } from 'child_process';
import path from 'path';
import fs from 'fs';
import { Scenario, SessionProgress } from '../types';

const PROGRESS_FILE = '/tmp/sysim/progress.json';

export class OverlaySpawner {
  private overlayProcess: ChildProcess | null = null;

  setTty(ttyPath: string | null) {
    this._ttyPath = ttyPath;
  }

  private _ttyPath: string | null = null;

  async spawnOverlay(scenario: Scenario): Promise<void> {
    if (this.overlayProcess) {
      throw new Error('Overlay already running');
    }

    const overlayBin = this.getOverlayBinPath();
    if (!fs.existsSync(overlayBin)) {
      throw new Error(`Overlay binary not found at ${overlayBin}`);
    }

    const env: Record<string, string> = {};
    for (const [k, v] of Object.entries(process.env)) {
      if (v !== undefined) env[k] = v;
    }

    // Write scenario to a temp file instead of stdin (overlay needs TTY for rendering)
    const scenarioPath = '/tmp/sysim/current-scenario.json';
    fs.writeFileSync(scenarioPath, JSON.stringify(scenario));
    env.SYSIM_SCENARIO_PATH = scenarioPath;

    // Use xterm (not xterm-256color) to avoid blessed Setulc terminfo crash
    env.TERM = 'xterm';

    if (this._ttyPath) {
      env.SYSIM_TTY = this._ttyPath;
    }

    // Spawn overlay connected to the user's TTY device
    let stdioOpt: any = 'pipe';
    if (this._ttyPath && fs.existsSync(this._ttyPath)) {
      // Open TTY device for stdin/stdout/stderr so overlay renders in the user's terminal
      const ttyFd = fs.openSync(this._ttyPath, 'r+');
      stdioOpt = [ttyFd, ttyFd, ttyFd];
    }

    this.overlayProcess = spawn('node', [overlayBin], {
      env,
      stdio: stdioOpt,
      detached: false,
    });

    this.overlayProcess.on('exit', () => {
      this.overlayProcess = null;
    });
  }

  killOverlay(): boolean {
    if (!this.overlayProcess) return false;
    try {
      this.overlayProcess.kill('SIGTERM');
      // Give it 200ms to save progress, then force kill
      setTimeout(() => {
        if (this.overlayProcess) {
          this.overlayProcess.kill('SIGKILL');
          this.overlayProcess = null;
        }
      }, 200);
      return true;
    } catch {
      this.overlayProcess = null;
      return false;
    }
  }

  isRunning(): boolean {
    return this.overlayProcess !== null;
  }

  readProgress(): SessionProgress | null {
    try {
      if (fs.existsSync(PROGRESS_FILE)) {
        const raw = fs.readFileSync(PROGRESS_FILE, 'utf-8');
        return JSON.parse(raw) as SessionProgress;
      }
    } catch {
      // Corrupt or missing
    }
    return null;
  }

  clearProgress() {
    try {
      if (fs.existsSync(PROGRESS_FILE)) {
        fs.unlinkSync(PROGRESS_FILE);
      }
    } catch {
      // Ignore
    }
  }

  private getOverlayBinPath(): string {
    // In dev: src/bin/sysim-overlay.ts → ts-node
    // In prod: dist/bin/sysim-overlay.js
    const devPath = path.join(__dirname, '..', 'bin', 'sysim-overlay.ts');
    const prodPath = path.join(__dirname, '..', 'bin', 'sysim-overlay.js');

    if (fs.existsSync(prodPath)) return prodPath;
    if (fs.existsSync(devPath)) return devPath;

    // Fallback: try to find it relative to daemon
    return path.join(__dirname, '..', 'bin', 'sysim-overlay.js');
  }
}
