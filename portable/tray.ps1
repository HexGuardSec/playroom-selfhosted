# Playroom portable, Windows: icon in the notification area.
# Started by Playroom.cmd; it starts the local server and stays until "Quit".
# PLAYROOM_TRAY_TEST=1 only checks the "Start with Windows" shortcut, then exits.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing

$dir = $env:PLAYROOM_DIR
$node = Join-Path $dir 'runtime\node.exe'
$launcher = Join-Path $dir 'app\portable\launcher.js'
$startup = if ($env:PLAYROOM_STARTUP_DIR) { $env:PLAYROOM_STARTUP_DIR } else { [Environment]::GetFolderPath('Startup') }
$shortcut = Join-Path $startup 'Playroom.lnk'
$french = [Globalization.CultureInfo]::CurrentUICulture.TwoLetterISOLanguageName -eq 'fr'
$text = if ($french) { @{ open = 'Ouvrir Playroom'; auto = 'Démarrer avec Windows'; update = 'Mettre à jour'; quit = 'Quitter Playroom' } }
        else { @{ open = 'Open Playroom'; auto = 'Start with Windows'; update = 'Update'; quit = 'Quit Playroom' } }

function Start-Launcher([string[]]$extra = @()) {
  # $args is reserved in PowerShell: the list has its own name
  $list = @("`"$launcher`"") + @($extra | Where-Object { $_ })
  Start-Process -WindowStyle Hidden -FilePath $node -ArgumentList $list
}

function Set-Autostart([bool]$on) {
  if (-not $on) { Remove-Item -LiteralPath $shortcut -ErrorAction SilentlyContinue; return }
  New-Item -ItemType Directory -Force -Path $startup | Out-Null
  $link = (New-Object -ComObject WScript.Shell).CreateShortcut($shortcut)
  $link.TargetPath = Join-Path $dir 'Playroom.cmd'
  $link.Arguments = '--background'
  $link.WorkingDirectory = $dir
  $link.WindowStyle = 7
  $link.Save()
}

if ($env:PLAYROOM_TRAY_TEST) {
  Set-Autostart $true
  $created = Test-Path -LiteralPath $shortcut
  Set-Autostart $false
  "autostart create=$created remove=$(-not (Test-Path -LiteralPath $shortcut))"
  exit 0
}

# One icon only: a second start just opens the running Playroom
$created = $false
$mutex = New-Object Threading.Mutex($true, 'Local\PlayroomPortableTray', [ref]$created)
if (-not $created) { Start-Launcher; exit 0 }

Start-Launcher $(if ($env:PLAYROOM_BG -eq '--background') { @('--background') } else { @() })

# Dark square with an amber diamond, drawn here so no image file is needed
$bitmap = New-Object Drawing.Bitmap 32, 32
$g = [Drawing.Graphics]::FromImage($bitmap)
$g.SmoothingMode = 'AntiAlias'
$g.Clear([Drawing.ColorTranslator]::FromHtml('#12131C'))
$amber = New-Object Drawing.SolidBrush ([Drawing.ColorTranslator]::FromHtml('#FFB547'))
$g.FillPolygon($amber, @((New-Object Drawing.Point 16, 4), (New-Object Drawing.Point 28, 16), (New-Object Drawing.Point 16, 28), (New-Object Drawing.Point 4, 16)))
$g.Dispose()
$icon = [Drawing.Icon]::FromHandle($bitmap.GetHicon())

$tray = New-Object Windows.Forms.NotifyIcon
$tray.Icon = $icon
$tray.Text = 'Playroom'
$menu = New-Object Windows.Forms.ContextMenuStrip
$open = $menu.Items.Add($text.open)
$auto = New-Object Windows.Forms.ToolStripMenuItem $text.auto
$auto.CheckOnClick = $true
$auto.Checked = Test-Path -LiteralPath $shortcut
$menu.Items.Add($auto) | Out-Null
$menu.Items.Add('-') | Out-Null
$quit = $menu.Items.Add($text.quit)
$upd = New-Object Windows.Forms.ToolStripMenuItem $text.update
$menu.Items.Insert(2, $upd)
$tray.ContextMenuStrip = $menu

$open.add_Click({ Start-Launcher })
$tray.add_DoubleClick({ Start-Launcher })
$auto.add_Click({ Set-Autostart $auto.Checked })
$upd.add_Click({
  # Stop, install in the app folder (the collection is elsewhere), restart. A failure keeps the old version.
  $updater = Join-Path $dir 'app\portable\update.js'
  Start-Process -WindowStyle Hidden -Wait -FilePath $node -ArgumentList @("`"$launcher`"", '--stop')
  $out = Join-Path ([IO.Path]::GetTempPath()) 'playroom-update.txt'
  Start-Process -WindowStyle Hidden -Wait -FilePath $node -ArgumentList @("`"$updater`"", 'install') -RedirectStandardOutput $out -RedirectStandardError "$out.err"
  $msg = (Get-Content -Raw -ErrorAction SilentlyContinue $out) + (Get-Content -Raw -ErrorAction SilentlyContinue "$out.err")
  Remove-Item $out, "$out.err" -ErrorAction SilentlyContinue
  [Windows.Forms.MessageBox]::Show($msg.Trim(), 'Playroom') | Out-Null
  Start-Launcher
})
$quit.add_Click({
  Start-Process -WindowStyle Hidden -Wait -FilePath $node -ArgumentList @("`"$launcher`"", '--stop')
  $tray.Visible = $false
  $tray.Dispose()
  [Windows.Forms.Application]::Exit()
})

$tray.Visible = $true
[Windows.Forms.Application]::Run()
$mutex.ReleaseMutex()
