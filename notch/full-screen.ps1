# Windows: says 1 while another app fills the screen and 0 when not, until the notch (its process id is given) closes.
Add-Type -Namespace Bonk -Name Shell -MemberDefinition '[DllImport("shell32.dll")] public static extern int SHQueryUserNotificationState(out int state);'
$notch = Get-Process -Id $args[0]
$was = ''
while (-not $notch.HasExited) {
  $state = 0
  [void][Bonk.Shell]::SHQueryUserNotificationState([ref]$state)
  $now = if ($state -in 2, 3, 4) { '1' } else { '0' } # full-screen app, full-screen game, presentation
  if ($now -ne $was) { [Console]::Out.WriteLine($now); [Console]::Out.Flush(); $was = $now }
  Start-Sleep -Milliseconds 700
}
