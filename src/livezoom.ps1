# Live zoom with the magnifier that is built into Windows (Magnification API), the way ZoomIt and the Windows Magnifier do it.
# Windows itself enlarges the finished picture of the screen, so nothing is captured or painted again: the picture and the
# pointer are never behind, and it costs almost no processor time.
# The picture follows the pointer, or (fixed) stays where it is; the pointer then cannot leave the part that is seen.
# Lines on stdin:  "go <level> <animate 0|1> <smooth 0|1> <fixed 0|1>", "set <level>", "fix <0|1>", "off <animate 0|1>"; the end of stdin ends everything.
# Lines on stdout: "on", "fail <reason>", "closed", and while fixed "view <x> <y> <width> <height>": the part of the screen that is seen.
param([string]$Cache = '', [switch]$BuildOnly)
$ErrorActionPreference = 'Stop'
$source = @'
using System;
using System.Diagnostics;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Threading;
public static class MultiBoardLiveZoom {
  [DllImport("Magnification.dll")] static extern bool MagInitialize();
  [DllImport("Magnification.dll")] static extern bool MagUninitialize();
  [DllImport("Magnification.dll")] static extern bool MagSetFullscreenTransform(float level, int x, int y);
  [DllImport("Magnification.dll")] static extern bool MagSetFullscreenUseBitmapSmoothing(bool on);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
  [DllImport("user32.dll")] static extern bool GetCursorPos(out PT p);
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
  [DllImport("user32.dll")] static extern bool GetClipCursor(out RC r);
  [DllImport("user32.dll")] static extern bool ClipCursor(ref RC r);
  [DllImport("user32.dll", EntryPoint = "ClipCursor")] static extern bool FreeCursor(IntPtr none);
  [DllImport("winmm.dll")] static extern uint timeBeginPeriod(uint ms);
  [DllImport("winmm.dll")] static extern uint timeEndPeriod(uint ms);
  struct PT { public int x, y; }
  struct RC { public int l, t, r, b; }

  static readonly object gate = new object();
  static readonly AutoResetEvent wake = new AutoResetEvent(false);
  static double target = 1; static bool animate = true, smooth = true, hold, active, quit;

  static void Say(string s) { lock (Console.Out) { Console.Out.WriteLine(s); Console.Out.Flush(); } }
  static double Num(string s) { return Math.Max(1, Math.Min(16, double.Parse(s, CultureInfo.InvariantCulture))); }

  public static void Run() {
    SetProcessDPIAware();
    Thread t = new Thread(Loop); t.IsBackground = true; t.Priority = ThreadPriority.Highest; t.Start();
    try {
      for (string line = Console.In.ReadLine(); line != null; line = Console.In.ReadLine()) {
        string[] a = line.Trim().Split(' ');
        lock (gate) {
          if (a[0] == "go") { target = Num(a[1]); animate = a[2] == "1"; smooth = a[3] == "1"; hold = a[4] == "1"; active = true; }
          else if (a[0] == "set") target = Num(a[1]);
          else if (a[0] == "fix") hold = a[1] == "1";
          else if (a[0] == "off") { target = 1; animate = a[1] == "1"; active = false; }
          else if (a[0] == "quit") break;
        }
        wake.Set();
      }
    } catch (Exception) { }
    // whatever happened, the screen goes back to its normal size
    lock (gate) quit = true;
    wake.Set(); t.Join(1500);
  }

  static void Loop() {
    try { SetThreadDpiAwarenessContext(new IntPtr(-4)); } catch (Exception) { }
    if (!MagInitialize()) { Say("fail init"); return; }
    try {
      while (true) {
        wake.WaitOne();
        bool sm; lock (gate) { if (quit) return; if (!active) { Say("closed"); continue; } sm = smooth; }
        try { MagSetFullscreenUseBitmapSmoothing(sm); } catch (Exception) { }
        timeBeginPeriod(1);
        try { Zoom(); } finally { MagSetFullscreenTransform(1f, 0, 0); FreeCursor(IntPtr.Zero); timeEndPeriod(1); }
        lock (gate) { if (quit) return; }
      }
    } finally { MagUninitialize(); }
  }

  static double Within(double n, double size, double k) { return Math.Max(0, Math.Min(size - size / k, n)); }
  static void Zoom() {
    double k = 1, shown = 0, ox = 0, oy = 0, dx = 0, dy = 0; bool held = false, clipped = false; string told = ""; int sx = int.MinValue, sy = 0; bool said = false; PT last = new PT();
    Stopwatch w = Stopwatch.StartNew(); double then = 0;
    while (true) {
      double to, was = k; bool ani, on, fix;
      lock (gate) { if (quit) return; to = target; ani = animate; on = active; fix = hold; }
      double now = w.Elapsed.TotalMilliseconds, dt = Math.Min(40, now - then); then = now;
      k = !ani || Math.Abs(to - k) < 0.004 ? to : k + (to - k) * (1 - Math.Exp(-dt / 60)); // the same speed on a slow and on a fast computer
      if (!on && k < 1.006) { Say("closed"); return; }
      PT p; if (GetCursorPos(out p)) last = p; // fails for a moment on the lock screen
      int W = GetSystemMetrics(0), H = GetSystemMetrics(1);
      if (fix) { // only a change of the level moves the picture, around the spot under the pointer
        if (k != was) { ox = Within(last.x - (last.x - ox) * was / k, W, k); oy = Within(last.y - (last.y - oy) * was / k, H, k); }
      } else { // the spot under the pointer stays where it is, so the picture goes along with the mouse
        double fx = last.x * (1 - 1 / k), fy = last.y * (1 - 1 / k), f = ani ? Math.Exp(-dt / 90) : 0;
        if (held) { dx = ox - fx; dy = oy - fy; } // it was fixed until now: glide to the pointer instead of jumping
        dx = Math.Abs(dx) < 0.5 ? 0 : dx * f; dy = Math.Abs(dy) < 0.5 ? 0 : dy * f;
        ox = Within(fx + dx, W, k); oy = Within(fy + dy, H, k);
      }
      held = fix;
      int x = (int)Math.Round(ox), y = (int)Math.Round(oy);
      if (x != sx || y != sy || k != shown) {
        if (!MagSetFullscreenTransform((float)k, x, y)) { Say("fail transform"); lock (gate) active = false; return; }
        sx = x; sy = y; shown = k;
      }
      if (fix && on) {
        RC c, want; want.l = x; want.t = y; want.r = Math.Min(W, x + (int)(W / k)); want.b = Math.Min(H, y + (int)(H / k));
        // other programs and Windows itself set the pointer free now and then
        if (!GetClipCursor(out c) || c.l != want.l || c.t != want.t || c.r != want.r || c.b != want.b) ClipCursor(ref want);
        clipped = true;
        string seen = "view " + want.l + " " + want.t + " " + (want.r - want.l) + " " + (want.b - want.t);
        if (k == to && seen != told) { told = seen; Say(seen); }
      } else { told = ""; if (clipped) { clipped = false; FreeCursor(IntPtr.Zero); } }
      if (!said) { said = true; Say("on"); then = w.Elapsed.TotalMilliseconds; } // the first one takes Windows a moment
      Thread.Sleep(5);
    }
  }
}
'@
# the compiled program is kept, so the next start is quick
$dll = $null
if ($Cache) {
  $md5 = [Security.Cryptography.MD5]::Create()
  $name = 'livezoom-' + (([BitConverter]::ToString($md5.ComputeHash([Text.Encoding]::UTF8.GetBytes($source))) -replace '-', '').Substring(0, 12)) + '.dll'
  $dll = Join-Path $Cache $name
}
try {
  if ($dll -and -not (Test-Path -LiteralPath $dll)) {
    [void](New-Item -ItemType Directory -Force -Path $Cache)
    $new = Join-Path $Cache ("new-$PID.dll")
    Add-Type -TypeDefinition $source -OutputAssembly $new -OutputType Library
    Move-Item -LiteralPath $new -Destination $dll -Force
    Get-ChildItem -LiteralPath $Cache -Filter 'livezoom-*.dll' | Where-Object { $_.Name -ne $name } | Remove-Item -Force -ErrorAction SilentlyContinue
  }
  if ($BuildOnly) { exit }
  if ($dll) { Add-Type -Path $dll }
} catch { if ($BuildOnly) { exit } }
if (-not ('MultiBoardLiveZoom' -as [type])) { Add-Type -TypeDefinition $source }
[MultiBoardLiveZoom]::Run()
