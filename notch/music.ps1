# Windows: tells the notch what's playing, from the same place as the volume pop-up, and passes on play, pause, next and
# previous. Prints a line of JSON for every change and reads one command per line, until the notch closes.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$Manager = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$SongType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType = WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
function Wait-For($what, $type) {
  $task = $asTask.MakeGenericMethod($type).Invoke($null, @($what))
  if ($task.Wait(3000)) { $task.Result }
}

$utf8 = New-Object System.Text.UTF8Encoding $false
$in = New-Object System.IO.StreamReader ([Console]::OpenStandardInput()), $utf8
$out = New-Object System.IO.StreamWriter ([Console]::OpenStandardOutput()), $utf8
$out.AutoFlush = $true
$sessions = Wait-For ($Manager::RequestAsync()) $Manager
$current = ''; $shown = ''; $next = $in.ReadLineAsync(); $look = Get-Date

function Get-Player { $sessions.GetSessions() | Where-Object { $_.SourceAppUserModelId -eq $current } | Select-Object -First 1 }

while ($true) {
  if ($next.IsCompleted) {
    $word = $next.Result
    if ($null -eq $word) { exit } # the notch closed
    $next = $in.ReadLineAsync()
    try {
      $player = Get-Player
      if ($player) {
        $what = switch ($word) { 'toggle' { $player.TryTogglePlayPauseAsync() } 'play' { $player.TryPlayAsync() } 'pause' { $player.TryPauseAsync() } 'next' { $player.TrySkipNextAsync() } 'prev' { $player.TrySkipPreviousAsync() } }
        if ($what) { [void](Wait-For $what ([bool])) }
      }
    } catch {} # it closed just now
    $look = Get-Date
  }
  if ((Get-Date) -ge $look) {
    $look = (Get-Date).AddSeconds(1)
    $info = $null
    try {
      $playing = @($sessions.GetSessions() | Where-Object { $_.GetPlaybackInfo().PlaybackStatus -eq 'Playing' } | Sort-Object { $_.SourceAppUserModelId -notmatch 'spotify' } | ForEach-Object { $_.SourceAppUserModelId })
      if ($playing.Count -and $playing -notcontains $current) { $current = $playing[0] } # something playing wins, Spotify first; otherwise stay with the one that was paused
      $player = Get-Player
      if ($player) {
        $song = Wait-For ($player.TryGetMediaPropertiesAsync()) $SongType # not $Song: capitals make no difference here
        $state = $player.GetPlaybackInfo()
        if ($song.Title) { $info = [ordered]@{ title = $song.Title.Substring(0, [Math]::Min(200, $song.Title.Length)); artist = "$($song.Artist)"; playing = $state.PlaybackStatus -eq 'Playing'; next = $state.Controls.IsNextEnabled; prev = $state.Controls.IsPreviousEnabled } }
      }
    } catch { $info = $null }
    $line = if ($info) { ConvertTo-Json $info -Compress } else { 'null' }
    if ($line -ne $shown) { $shown = $line; $out.WriteLine($line) }
  }
  Start-Sleep -Milliseconds 100
}
