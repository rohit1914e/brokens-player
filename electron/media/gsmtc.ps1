# Broken's Player - Windows media session reader.
# Reads the Global System Media Transport Controls (GSMTC): the same now-playing
# information Windows shows in its media flyout (artwork is not read: PowerShell 5.1
# cannot project the WinRT thumbnail stream). Read-only, except for the
# play/pause/next/previous commands the app sends on stdin.
# Output: one compact JSON object per line on stdout.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime

$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
  })[0]
function Await($op, [Type]$type, [int]$ms = 2500) {
  $task = $asTask.MakeGenericMethod($type).Invoke($null, @($op))
  if (-not $task.Wait($ms)) { return $null }
  return $task.Result
}
function Emit($obj) { [Console]::Out.WriteLine((ConvertTo-Json $obj -Depth 5 -Compress)); [Console]::Out.Flush() }

try {
  [void][Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
  $T_MGR = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]
  $T_PROPS = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties]
  $mgr = Await ($T_MGR::RequestAsync()) $T_MGR 5000
} catch {
  Emit @{ type = 'error'; message = "Windows media session is unavailable: $($_.Exception.Message)" }
  exit 2
}
if ($null -eq $mgr) { Emit @{ type = 'error'; message = 'Windows media session did not respond' }; exit 2 }
Emit @{ type = 'ready' }

$stdin = New-Object System.IO.StreamReader([Console]::OpenStandardInput())
$pending = $stdin.ReadLineAsync()
$lastSig = ''
$lastSent = [DateTime]::MinValue

while ($true) {
  if ($pending.IsCompleted) {
    $line = $pending.Result
    if ($null -eq $line) { break } # parent closed stdin: exit
    $parts = $line.Trim().Split(' ', 2)
    if ($parts.Count -eq 2 -and @('toggle', 'next', 'prev') -contains $parts[0]) {
      foreach ($s in $mgr.GetSessions()) {
        if ($s.SourceAppUserModelId -ceq $parts[1]) {
          switch ($parts[0]) {
            'toggle' { [void]$s.TryTogglePlayPauseAsync() }
            'next' { [void]$s.TrySkipNextAsync() }
            'prev' { [void]$s.TrySkipPreviousAsync() }
          }
        }
      }
    }
    $pending = $stdin.ReadLineAsync()
  }

  $list = New-Object System.Collections.ArrayList
  try {
    $cur = $mgr.GetCurrentSession()
    $curId = if ($cur) { $cur.SourceAppUserModelId } else { '' }
    foreach ($s in $mgr.GetSessions()) {
      try {
        $p = Await ($s.TryGetMediaPropertiesAsync()) $T_PROPS
        if ($null -eq $p) { continue }
        $tl = $s.GetTimelineProperties()
        $pb = $s.GetPlaybackInfo()
        [void]$list.Add([ordered]@{
            app       = $s.SourceAppUserModelId
            title     = $p.Title
            artist    = $p.Artist
            album     = $p.AlbumTitle
            status    = [string]$pb.PlaybackStatus
            posMs     = [int64]$tl.Position.TotalMilliseconds
            startMs   = [int64]$tl.StartTime.TotalMilliseconds
            endMs     = [int64]$tl.EndTime.TotalMilliseconds
            updatedMs = [int64]$tl.LastUpdatedTime.ToUnixTimeMilliseconds()
            current   = ($s.SourceAppUserModelId -eq $curId)
          })
      } catch { }
    }
  } catch { }

  $sig = ConvertTo-Json @($list) -Depth 4 -Compress
  if ($sig -ne $lastSig -or ((Get-Date) - $lastSent).TotalSeconds -ge 2) {
    Emit @{ type = 'sessions'; at = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds(); sessions = @($list) }
    $lastSig = $sig
    $lastSent = Get-Date
  }
  Start-Sleep -Milliseconds 300
}
