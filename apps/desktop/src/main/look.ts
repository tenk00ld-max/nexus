import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** Takes a picture of one window, or of the screen, so that Claude can see what it started. Windows only. */
const SCRIPT = String.raw`param([string]$Window)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class NexusLook {
  [StructLayout(LayoutKind.Sequential)] public struct Box { public int L, T, R, B; }
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int how);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr dc, uint how);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out Box b);
}
'@
[void][NexusLook]::SetProcessDPIAware()
if ($Window) {
  $open = @(Get-Process | Where-Object { $_.MainWindowHandle -ne 0 })
  $p = $open | Where-Object { $_.MainWindowTitle.IndexOf($Window, [StringComparison]::OrdinalIgnoreCase) -ge 0 -or $_.ProcessName -eq $Window } | Select-Object -First 1
  if (!$p) { "No window named '$Window'."; exit 1 }
  $h = $p.MainWindowHandle; if ([NexusLook]::IsIconic($h)) { [void][NexusLook]::ShowWindow($h, 4); Start-Sleep -Milliseconds 400 }
  $b = New-Object NexusLook+Box; [void][NexusLook]::GetWindowRect($h, [ref]$b); $w = $b.R - $b.L; $t = $b.B - $b.T
  $i = New-Object Drawing.Bitmap $w, $t; $g = [Drawing.Graphics]::FromImage($i); $dc = $g.GetHdc(); $ok = [NexusLook]::PrintWindow($h, $dc, 2); $g.ReleaseHdc($dc)
  if (!$ok) { "This window cannot be pictured."; exit 1 }
} else {
  $s = [Windows.Forms.Screen]::PrimaryScreen.Bounds
  $i = New-Object Drawing.Bitmap $s.Width, $s.Height; $g = [Drawing.Graphics]::FromImage($i); $g.CopyFromScreen($s.Location, [Drawing.Point]::Empty, $s.Size)
}
$to = Join-Path $PSScriptRoot ('screen-' + [Guid]::NewGuid().ToString('N').Substring(0, 8) + '.png'); $i.Save($to); $to
`
/** Puts the script in a folder of its own and forgets the pictures of last time. */
export function prepareLook(emptyFolder: string): string {
  const dir = join(emptyFolder, 'look'); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, 'look.ps1'), SCRIPT); return dir
}
