import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { EventEmitter } from 'node:events'
import path from 'node:path'
import type { MediaSession } from './types'

type ReaderStatus = 'off' | 'starting' | 'running' | 'error'

/**
 * Reads Windows' Global System Media Transport Controls through a small
 * PowerShell script (gsmtc.ps1) that ships with the app. Emits:
 *  - 'sessions' (MediaSession[], atEpochMs)
 *  - 'status'   (ReaderStatus, error | null)
 */
export class WindowsMediaSessionConnector extends EventEmitter {
  readonly supported = process.platform === 'win32'
  status: ReaderStatus = 'off'
  error: string | null = null
  private proc: ChildProcessWithoutNullStreams | null = null
  private wanted = false
  private restarts = 0
  private buf = ''

  constructor(private scriptPath: string) {
    super()
  }

  start() {
    this.wanted = true
    if (this.proc || !this.supported) {
      if (!this.supported) this.setStatus('error', 'Music detection needs Windows 10 or 11.')
      return
    }
    this.setStatus('starting', null)
    // Inside a packaged app the script is unpacked next to app.asar.
    const script = this.scriptPath.replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`)
    const proc = spawn(
      'powershell.exe',
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script],
      { windowsHide: true },
    )
    this.proc = proc
    this.buf = ''
    proc.stdout.setEncoding('utf8')
    proc.stdout.on('data', (chunk: string) => this.onData(chunk))
    proc.stderr.on('data', () => {
      /* PowerShell progress noise; real errors arrive as JSON on stdout */
    })
    proc.on('error', (err) => this.setStatus('error', `Could not start the media reader: ${err.message}`))
    proc.on('exit', (code) => {
      this.proc = null
      if (!this.wanted) return this.setStatus('off', null)
      if (this.status !== 'error') this.setStatus('error', `The media reader stopped (code ${code ?? '?'}).`)
      // Restart with back-off, a few times.
      if (this.restarts < 5) {
        const delay = 1000 * 2 ** this.restarts++
        setTimeout(() => this.wanted && this.start(), delay)
      }
    })
  }

  stop() {
    this.wanted = false
    if (this.proc) {
      this.proc.stdin.end() // the script exits when stdin closes
      const p = this.proc
      setTimeout(() => p.exitCode === null && p.kill(), 1500)
    }
    this.proc = null
    this.setStatus('off', null)
  }

  /** Ask the app that owns `appId` to play/pause or skip. */
  command(cmd: 'toggle' | 'next' | 'prev', appId: string) {
    if (!this.proc || /[\r\n]/.test(appId)) return
    this.proc.stdin.write(`${cmd} ${appId}\n`)
  }

  private onData(chunk: string) {
    this.buf += chunk
    let nl: number
    while ((nl = this.buf.indexOf('\n')) >= 0) {
      const line = this.buf.slice(0, nl).trim()
      this.buf = this.buf.slice(nl + 1)
      if (!line) continue
      let msg: { type?: string; message?: string; sessions?: unknown; at?: number }
      try {
        msg = JSON.parse(line)
      } catch {
        continue
      }
      if (msg.type === 'ready') {
        this.restarts = 0
        this.setStatus('running', null)
      } else if (msg.type === 'error') {
        this.setStatus('error', String(msg.message ?? 'Unknown error'))
      } else if (msg.type === 'sessions') {
        this.emit('sessions', sanitize(msg.sessions), typeof msg.at === 'number' ? msg.at : Date.now())
      }
    }
  }

  private setStatus(s: ReaderStatus, err: string | null) {
    this.status = s
    this.error = err
    this.emit('status', s, err)
  }
}

const str = (v: unknown, max = 300) => (typeof v === 'string' ? v.slice(0, max) : '')
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

function sanitize(raw: unknown): MediaSession[] {
  if (!Array.isArray(raw)) return []
  return raw.slice(0, 20).map((r: Record<string, unknown>) => ({
    app: str(r.app, 200),
    title: str(r.title),
    artist: str(r.artist),
    album: str(r.album),
    status: str(r.status, 20),
    posMs: num(r.posMs),
    startMs: num(r.startMs),
    endMs: num(r.endMs),
    updatedMs: num(r.updatedMs),
    current: r.current === true,
  }))
}
