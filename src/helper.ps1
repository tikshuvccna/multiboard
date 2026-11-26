# MultiBoard helper: a small, long-running PowerShell process that does the few things
# a normal window cannot do by itself (find the active window, find the UI element under the
# mouse, scroll another window, type text into another window).
# Protocol: one request per line on stdin, "<id> <command> <args...>"; one reply per line on stdout, "<id> <json>".
param([int]$OwnPid = 0)
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, WindowsBase
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class W {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, uint c);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, int dx, int dy, int d, UIntPtr e);
  [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int k);
  [DllImport("user32.dll")] public static extern uint SendInput(uint n, INPUT[] i, int size);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int idx);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int size);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int size);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int dx, dy; public uint mouseData, dwFlags, time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)] public struct KEYBDINPUT { public ushort wVk, wScan; public uint dwFlags, time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Explicit)] public struct INPUTUNION { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
  [StructLayout(LayoutKind.Sequential)] public struct INPUT { public uint type; public INPUTUNION u; }
  public static void Key(ushort vk, ushort scan, uint flags) {
    INPUT[] a = new INPUT[1];
    a[0].type = 1; a[0].u.ki.wVk = vk; a[0].u.ki.wScan = scan; a[0].u.ki.dwFlags = flags;
    SendInput(1, a, Marshal.SizeOf(typeof(INPUT)));
  }
  public static void TypeChar(char c) {
    if (c == '\r') return;
    if (c == '\n') { Key(0x0D, 0, 0); Key(0x0D, 0, 2); return; }
    if (c == '\t') { Key(0x09, 0, 0); Key(0x09, 0, 2); return; }
    Key(0, (ushort)c, 4); Key(0, (ushort)c, 6);
  }
}
"@
[void][W]::SetProcessDPIAware()
$walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
$last = $null

function Out-Json($id, $o) { [Console]::Out.WriteLine("$id " + ($o | ConvertTo-Json -Compress)); [Console]::Out.Flush() }
function Elem-Rect($el) {
  $r = $el.Current.BoundingRectangle
  return @{ l = [int]$r.Left; t = [int]$r.Top; r = [int]($r.Left + $r.Width); b = [int]($r.Top + $r.Height); name = [string]$el.Current.Name; type = [string]$el.Current.LocalizedControlType }
}
function Top-Window {
  $h = [W]::GetForegroundWindow()
  for ($i = 0; $i -lt 80 -and $h -ne [IntPtr]::Zero; $i++) {
    $procId = [uint32]0
    [void][W]::GetWindowThreadProcessId($h, [ref]$procId)
    $sb = New-Object System.Text.StringBuilder 256
    [void][W]::GetWindowText($h, $sb, 256)
    $cloaked = 0
    [void][W]::DwmGetWindowAttribute($h, 14, [ref]$cloaked, 4)
    $title = $sb.ToString()
    if ($procId -ne $OwnPid -and [W]::IsWindowVisible($h) -and -not [W]::IsIconic($h) -and $cloaked -eq 0 -and $title -and $title -ne 'Program Manager') {
      $rc = New-Object W+RECT
      if ([W]::DwmGetWindowAttribute($h, 9, [ref]$rc, 16) -eq 0 -and ($rc.R - $rc.L) -gt 40) {
        return @{ hwnd = $h.ToInt64(); id = "window:$($h.ToInt64()):0"; title = $title; l = $rc.L; t = $rc.T; r = $rc.R; b = $rc.B }
      }
    }
    $h = [W]::GetWindow($h, 2)
  }
  return $null
}

while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $p = $line.Split(' ', 3)
  $id = $p[0]; $cmd = $p[1]; $arg = if ($p.Length -gt 2) { $p[2] } else { '' }
  try {
    switch ($cmd) {
      'ping' { Out-Json $id @{ ok = $true } }
      'fg' { Out-Json $id (Top-Window) }
      'pin' {
        $tw = Top-Window
        if ($null -eq $tw) { Out-Json $id @{ error = "No active window found" } }
        else {
          $h = [IntPtr]::new([int64]$tw.hwnd)
          $ex = [W]::GetWindowLong($h, -20)
          $isTop = ($ex -band 0x00000008) -ne 0
          $target = if ($isTop) { [IntPtr]::new(-2) } else { [IntPtr]::new(-1) }
          [void][W]::SetWindowPos($h, $target, 0, 0, 0, 0, 0x0013)
          Out-Json $id @{ title = $tw.title; pinned = (-not $isTop) }
        }
      }
      'at' {
        $xy = $arg.Split(' ')
        $el = [System.Windows.Automation.AutomationElement]::FromPoint((New-Object System.Windows.Point ([double]$xy[0]), ([double]$xy[1])))
        $last = $el
        Out-Json $id (Elem-Rect $el)
      }
      'up' {
        if ($last) { $par = $walker.GetParent($last); if ($par -and $par -ne [System.Windows.Automation.AutomationElement]::RootElement) { $last = $par } }
        Out-Json $id (Elem-Rect $last)
      }
      'wheel' {
        # wheel <x> <y> <delta> <times>
        $a = $arg.Split(' ')
        [void][W]::SetCursorPos([int]$a[0], [int]$a[1])
        Start-Sleep -Milliseconds 30
        for ($i = 0; $i -lt [int]$a[3]; $i++) { [W]::mouse_event(0x0800, 0, 0, [int]$a[2], [UIntPtr]::Zero); Start-Sleep -Milliseconds 25 }
        Out-Json $id @{ ok = $true }
      }
      'type' {
        # type <delayMs> <base64 of the UTF-16 text>
        $a = $arg.Split(' ', 2)
        $text = [System.Text.Encoding]::Unicode.GetString([Convert]::FromBase64String($a[1]))
        $ms = [int]$a[0]
        # the shortcut that started this is probably still held down; typing with Ctrl/Alt held would trigger shortcuts instead of text
        for ($w = 0; $w -lt 60; $w++) {
          $held = $false
          foreach ($vk in 0x10, 0x11, 0x12, 0x5B, 0x5C) { if (([W]::GetAsyncKeyState($vk) -band 0x8000) -ne 0) { $held = $true } }
          if (-not $held) { break }
          Start-Sleep -Milliseconds 50
        }
        foreach ($ch in $text.ToCharArray()) { [W]::TypeChar($ch); if ($ms -gt 0) { Start-Sleep -Milliseconds $ms } }
        Out-Json $id @{ ok = $true }
      }
      'quit' { Out-Json $id @{ ok = $true }; exit }
      default { Out-Json $id @{ error = "unknown command" } }
    }
  } catch {
    Out-Json $id @{ error = $_.Exception.Message }
  }
}
