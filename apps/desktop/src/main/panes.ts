import { spawn, type ChildProcess } from 'node:child_process'
import { createInterface } from 'node:readline'

/** Tells where the open windows are, front to back, each time one moves. Windows only. It reads their places, never their names or what is in them. */
const SCRIPT = String.raw`Add-Type @'
using System; using System.Text; using System.Threading; using System.Runtime.InteropServices;
public static class NexusPanes {
  [StructLayout(LayoutKind.Sequential)] public struct Box { public int L, T, R, B; }
  delegate bool Each(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each f, IntPtr p);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr h);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr c);
  [DllImport("user32.dll")] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out Box b, int n);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int n);
  public static void Run(int parent) {
    SetProcessDpiAwarenessContext(new IntPtr(-4)); string was = ""; var owner = System.Diagnostics.Process.GetProcessById(parent); int still = 0;
    while (!owner.HasExited) {
      var s = new StringBuilder(); IntPtr front = GetForegroundWindow(); int n = 0;
      EnumWindows((h, p) => {
        if (n >= 14 || !IsWindowVisible(h) || IsIconic(h) || GetWindowTextLength(h) == 0 || (GetWindowLong(h, -20) & 0x080000A0) != 0) return true;
        int cloaked; if (DwmGetWindowAttribute(h, 14, out cloaked, 4) == 0 && cloaked != 0) return true;
        var c = new StringBuilder(32); GetClassName(h, c, 32); if (c.ToString() == "Progman" || c.ToString() == "WorkerW") return true;
        Box b; if (DwmGetWindowAttribute(h, 9, out b, 16) != 0 || b.R - b.L < 160 || b.B - b.T < 60) return true;
        s.Append(h.ToInt64()).Append(' ').Append(b.L).Append(' ').Append(b.T).Append(' ').Append(b.R).Append(' ').Append(b.B).Append(' ').Append(h != front ? 0 : IsZoomed(h) && (GetWindowLong(h, -16) & 0xC00000) == 0xC00000 ? 1 : 2).Append(';'); n++; return true;
      }, IntPtr.Zero);
      string now = s.ToString(); if (now != was) { was = now; still = 0; Console.Out.WriteLine(now); Console.Out.Flush(); } else still++;
      Thread.Sleep(still > 8 ? 350 : 60);
    }
  }
}
'@
[NexusPanes]::Run(PARENT)`
export interface Seen { id: string; left: number; top: number; right: number; bottom: number; front: boolean; /** Neither maximised nor framed: a game, a film. */ bare: boolean }
export const readPanes = (line: string): Seen[] => line.split(';').filter(Boolean).flatMap(x => { const [id, l, t, r, b, f] = x.split(' '), n = [l, t, r, b].map(Number); return id && n.every(Number.isFinite) ? [{ id, left: n[0]!, top: n[1]!, right: n[2]!, bottom: n[3]!, front: f !== '0', bare: f === '2' }] : [] })
export class Panes {
  private program: ChildProcess | null = null
  constructor(private tell: (p: Seen[]) => void) {}
  start() {
    if (this.program || process.platform !== 'win32') return
    const p = this.program = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(SCRIPT.replace('PARENT', String(process.pid)), 'utf16le').toString('base64')], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })
    p.on('error', () => { this.program = null }); p.on('exit', () => { if (this.program === p) this.program = null }); createInterface({ input: p.stdout! }).on('line', l => { if (this.program === p) this.tell(readPanes(l)) })
  }
  stop() { const p = this.program; this.program = null; p?.kill() }
}
