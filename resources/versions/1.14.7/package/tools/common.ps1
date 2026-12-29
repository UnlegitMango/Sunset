# Dauntless Forever - Dauntless 1.14.7 offline package
# Copyright (C) 2026 Addison2k. https://github.com/addison2k/DauntlessForever
# Licence: AGPL-3.0-only. Keep this notice: the licence requires it.
# common.ps1 - shared settings for the Dauntless 1.14.7 offline package. Loaded by the other scripts.
$ErrorActionPreference = 'Stop'
$Root       = Split-Path -Parent $PSScriptRoot
$ConfigFile = Join-Path $Root 'config.json'

# The one game build this package works with, and the files it puts into the game folder.
$ExeHash      = 'F3F95FBF22709EF077A11632ED95D675B7209B7E0172D9ECB9BA7D02A1FBB66B'   # Dauntless 1.14.7, CL 647472
$EpicEosHash  = 'CBC0E5C922CEB88A9FA99121008AE9CD76244B17753701D9D25C6B596EA2FBFC'   # Epic's EOSSDK-Win64-Shipping.dll
$StandInHash  = '4113C9EEBFBAC08532B6566A48F69E4F64A6B8E18A18AAFBA43F62F8F7DFDF70'   # bin\EOSSDK-Win64-Shipping.dll (offline sign-in)
$LoaderHash   = '9226F053F34269724149C6324284DD838572B1DC5492B333AF0936F963155B83'    # bin\dxgi.dll (Dec 24: invisible Slayer fix; Dec 21: health bar and damage meter work under Wine/Proton; Dec 20: Damage Meter, Behemoth Health Bars Classic/Enhanced, hunt stats files; null RHI for server copies Oct 24; crash guard 3 Oct 24; boss bar crash fix Oct 21; in-game text chat Oct 21; server loader: fix5 + KombatKing's equipment fix R1 + owner-only replication; client: significance guard, cheap checks Oct 21)
# Quest text fix by KombatKing (AGPL-3.0, source\QuestDialogue1147-R2-source.zip): adds the missing "Unspecified"
# addressee lines to the game's own text, so quests and dialogue show real sentences. Copied into Archon\Content\Paks.
$QuestPakName = 'zzzzzzzzzzzzzzzz_QuestDialogueFallback1147_P.pak'
$QuestPakHash = '6F12AA1B3856D2A485851A4857150DCC072B2461128F862E3C351B796E33A00E'   # bin\zzzzzzzzzzzzzzzz_QuestDialogueFallback1147_P.pak (R2)
$QuestPakOld  = @('ECB2D6960527073B8EDC9932BD9562A3DC78E1C4EAD8945A178AA85AC3C34A44')   # his R1 (crashes the game at start)
$QuestPakRel  = "Archon\Content\Paks\$QuestPakName"
# Every pak set-up puts into Archon\Content\Paks. Old = earlier versions of the same file that set-up may replace.
# DF-REPAK (Nov 30): the ten separate paks are now two. The files inside are the same, byte for byte.
#   YCommunity = KombatKing's paks (AGPL-3.0, sources in source\): quest text fix R2 (QuestDialogue1147-R2-source.zip),
#     equipment fix R1 (Equipment1147-R1-source.zip), Middleman, Hunt Pass seasons and War Hammer reload
#     (KombatKing-1147-AllInOne-R1-source.zip), item expiry (KombatKing-1147-Oct18-source.zip).
#   YForever   = Dauntless Forever's own paks: Rams store price icon and gold coin, event store and Stylist2k shop
#     pictures, the Stylist2k vendor, Oops All Charrogg.
#     DF-TITLES (Nov 30): also the game's title_catalog with two new titles, TITLE_DF_INFINITE_FOREVER and TITLE_DF_ADDISON2K.
# The names sort after every old pak name, so a leftover old pak can never win over these.
$GamePaks = @(
    [pscustomobject]@{ Name = 'zzzzzzzzzzzzzzzz_YCommunity1147_P.pak'; Hash = '70B3A662E6F108A5484F6AAAF0AD661C862D2C3BA47E703BF5C2944BD5CEAD43'; Old = @(); What = 'Community fixes pak (KombatKing)' },
    [pscustomobject]@{ Name = 'zzzzzzzzzzzzzzzz_YForever1147_P.pak'; Hash = 'D7E822FCFC7B895A8E4F18A18EF37BB17D2668EA2ABBFBC467F6646755A15573'; Old = @(); What = 'Dauntless Forever pak (stores, Stylist2k, Oops All Charrogg)' }
)
$ExeRel       = 'Archon\Binaries\Win64\Dauntless-Win64-Shipping.exe'
$CapturesUrl  = 'https://github.com/EisigesEis/DauntlessEndpointDocumentation/archive/refs/heads/main.zip'

function Hash256([string]$p) { if ($p -and (Test-Path -LiteralPath $p)) { (Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash } else { '(missing)' } }
function Say([string]$Text, [string]$Color = 'Gray') { Write-Host $Text -ForegroundColor $Color }
function Fail([string]$Text) { Write-Host ''; Write-Host "STOPPED: $Text" -ForegroundColor Yellow; Write-Host ''; exit 1 }

function Get-Config {
    if (-not (Test-Path -LiteralPath $ConfigFile)) { return $null }
    try { return (Get-Content -LiteralPath $ConfigFile -Raw | ConvertFrom-Json) } catch { return $null }
}
function Save-Config($cfg) {
    [System.IO.File]::WriteAllText($ConfigFile, ($cfg | ConvertTo-Json), (New-Object System.Text.UTF8Encoding($false)))
}

# Node: on PATH, or where the installer puts it (PATH is not refreshed in a window opened before the install).
function Find-Node {
    # The launcher ships the official portable Node.js and passes it in DF_NODE: use it first, nothing to install.
    if ($env:DF_NODE -and (Test-Path -LiteralPath $env:DF_NODE)) { return $env:DF_NODE }
    $c = Get-Command node.exe -ErrorAction SilentlyContinue
    if ($c) { return $c.Source }
    foreach ($p in @("$env:ProgramFiles\nodejs\node.exe", "${env:ProgramFiles(x86)}\nodejs\node.exe", "$env:LOCALAPPDATA\Programs\nodejs\node.exe")) {
        if ($p -and (Test-Path -LiteralPath $p)) { return $p }
    }
    return $null
}

function Test-Recorder { try { Invoke-RestMethod -Uri 'http://127.0.0.1:63000/_recorder/ping' -TimeoutSec 2 | Out-Null; return $true } catch { return $false } }

# Game copies started by this package as servers have -server on their command line; the player's game does not.
function Get-ServerCopies {
    @(Get-CimInstance Win32_Process -Filter "Name='Dauntless-Win64-Shipping.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -match '(^|\s)-server(\s|$)' })
}
function Get-PlayerGame {
    @(Get-CimInstance Win32_Process -Filter "Name='Dauntless-Win64-Shipping.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -notmatch '(^|\s)-server(\s|$)' })
}

# DF-REPAK (Nov 30): the old separate paks. tools\retired-1147.json lists every pak name and sha256 these server files
# ever shipped that the two combined paks replace. A file is moved out of Archon\Content\Paks only when its name AND
# its sha256 are both on that list. Anything else stays: other names, a listed name with another hash, ~mods.
# Moved, never deleted: into Archon\Content\Paks-retired\<date> (or -Dest). Move them back to undo.
# Nothing is touched while a game or server copy runs, or before the two combined paks are in place.
# DF_KEEP_FILES=1 (you keep your own server files): reports only.
function Get-RetiredPaks {
    try { @((Get-Content -LiteralPath (Join-Path $PSScriptRoot 'retired-1147.json') -Raw | ConvertFrom-Json).retired) } catch { @() }
}
function Move-RetiredPaks([string]$GameDir, [string]$Dest = '', [switch]$Uninstalling) {
    try {
        $rpPaks = Join-Path $GameDir 'Archon\Content\Paks'
        if (-not $GameDir -or -not (Test-Path -LiteralPath $rpPaks)) { return }
        $rpList = @(Get-RetiredPaks)
        if ($rpList.Count -eq 0) { return }
        if (@(Get-PlayerGame).Count -gt 0 -or @(Get-ServerCopies).Count -gt 0) { Say 'Old pak files: not touched while the game is running.' 'DarkYellow'; return }
        $rpCurrent = @($GamePaks | ForEach-Object { $_.Name })
        if (-not $Uninstalling) {
            foreach ($rpGp in $GamePaks) { if ((Hash256 (Join-Path $rpPaks $rpGp.Name)) -ne $rpGp.Hash) { return } }
        }
        $rpReport = ($env:DF_KEEP_FILES -eq '1')
        $rpNames = @($rpList | ForEach-Object { [string]$_.name } | Sort-Object -Unique)
        $rpMoved = 0
        foreach ($rpName in $rpNames) {
            if ($rpName -notmatch '^[A-Za-z0-9_]+\.pak$') { continue }
            if ($rpCurrent -contains $rpName) { continue }
            $rpFile = Join-Path $rpPaks $rpName
            if (-not (Test-Path -LiteralPath $rpFile -PathType Leaf)) { continue }
            $rpHash = Hash256 $rpFile
            $rpHit = @($rpList | Where-Object { [string]$_.name -eq $rpName -and ([string]$_.sha256).ToUpper() -eq $rpHash })
            if ($rpHit.Count -eq 0) { Say "  $rpName in the game folder is not a file these server files shipped. Left in place." 'DarkYellow'; continue }
            if ($rpReport) { Say "  $rpName is an old pak (the combined paks replace it). Left in place: you keep your own server files." 'DarkYellow'; continue }
            if (-not $Dest) { $Dest = Join-Path $GameDir ('Archon\Content\Paks-retired\' + (Get-Date -Format 'yyyy-MM-dd')) }
            New-Item -ItemType Directory -Force $Dest | Out-Null
            $rpTo = Join-Path $Dest $rpName
            if (Test-Path -LiteralPath $rpTo) { $rpTo = Join-Path $Dest ((Get-Date -Format 'HHmmss') + '_' + $rpName) }
            try { Move-Item -LiteralPath $rpFile -Destination $rpTo; $rpMoved++ }
            catch { Say "  (old pak $rpName not moved: $($_.Exception.Message))" 'DarkYellow' }
        }
        if ($rpMoved -gt 0) { Say "Old pak files: $rpMoved moved to $Dest (nothing deleted; move them back to undo)." 'Green' }
    } catch { Say "  (old pak files not checked: $($_.Exception.Message))" 'DarkYellow' }
}

# DF-PORTS-1147 (Oct 19): the ports this package uses are the backend's TCP 63000-63027 and the game servers' UDP
# 8780-8787. Something left on them from an earlier run (a backend or join helper that did not close, a server copy,
# or the same from another copy of this package, e.g. the old DauntlessOffline folder) used to need a PC restart.
# Clear-Ports1147 closes those (only 1.14.7 programs: node.exe running one of this package's scripts, or the game
# started with -server), names any other program, and says how to fix a port Windows has reserved.
#   -KeepFrom <folder>: leave this package's own programs from that folder running (its backend is in use).
#   -NoFail: only close our leftovers, never stop the script (STOP and the launcher's Stop everything).
$Ports1147Tcp = 63000..63027
$Ports1147Udp = 8780..8787
function Test-PortReserved1147([int[]]$Ports, [string]$Protocol = 'tcp') {
    try { $out = & netsh int ipv4 show excludedportrange protocol=$Protocol 2>$null } catch { return $null }
    foreach ($line in @($out)) {
        if ($line -match '^\s*(\d+)\s+(\d+)') { $a = [int]$Matches[1]; $b = [int]$Matches[2]; foreach ($p in $Ports) { if ($p -ge $a -and $p -le $b) { return "$a-$b" } } }
    }
    return $null
}
function Get-PortOwners1147 {
    $owners = @{}
    try { foreach ($c in @(Get-NetTCPConnection -State Listen -ErrorAction Stop | Where-Object { $_.LocalPort -ge 63000 -and $_.LocalPort -le 63027 })) { if ($c.OwningProcess -gt 4) { $owners[[int]$c.OwningProcess] = "TCP $($c.LocalPort)" } } } catch {}
    try { foreach ($c in @(Get-NetUDPEndpoint -ErrorAction Stop | Where-Object { $_.LocalPort -ge 8780 -and $_.LocalPort -le 8787 })) { if ($c.OwningProcess -gt 4) { $owners[[int]$c.OwningProcess] = "UDP $($c.LocalPort)" } } } catch {}
    return $owners
}
function Clear-Ports1147([string]$KeepFrom = '', [switch]$NoFail) {
    $owners = Get-PortOwners1147
    $closed = 0
    foreach ($id in @($owners.Keys)) {
        $w = Get-CimInstance Win32_Process -Filter "ProcessId=$id" -ErrorAction SilentlyContinue
        $pname = if ($w) { $w.Name } else { "process $id" }
        $cmd = if ($w -and $w.CommandLine) { $w.CommandLine } else { '' }
        $ours = ($pname -eq 'node.exe' -and $cmd -match '(recorder-1147|join-proxy-1147|df-gateway-1147)\.js') -or
                ($pname -eq 'Dauntless-Win64-Shipping.exe' -and $cmd -match '(^|\s)-server(\s|$)')
        if ($ours) {
            if ($KeepFrom -and $cmd.ToLower().Contains($KeepFrom.ToLower())) { continue }
            $what = if ($pname -eq 'node.exe') { 'a 1.14.7 backend or join helper' } else { 'a 1.14.7 game server copy' }
            Say "    Closing $what left over from an earlier run (port $($owners[$id]), process $id)." 'Yellow'
            Stop-Process -Id $id -Force -ErrorAction SilentlyContinue
            $closed++
        } elseif (-not $NoFail) {
            $where = if ($w -and $w.ExecutablePath) { $w.ExecutablePath } else { $pname }
            Fail "port $($owners[$id]) is used by another program: $where`n         Close that program (also from the system tray next to the clock), then try again."
        }
    }
    if ($closed) {
        Start-Sleep -Seconds 2
        if (-not $NoFail) {
            $still = Get-PortOwners1147
            foreach ($id in @($still.Keys)) {
                $w = Get-CimInstance Win32_Process -Filter "ProcessId=$id" -ErrorAction SilentlyContinue
                if (-not ($KeepFrom -and $w -and $w.CommandLine -and $w.CommandLine.ToLower().Contains($KeepFrom.ToLower()))) {
                    Fail "port $($still[$id]) is still in use after closing the leftovers. Wait a minute and try again; if it stays, restart the PC."
                }
            }
        }
    }
    if (-not $NoFail) {
        $r = Test-PortReserved1147 $Ports1147Tcp
        if ($r) { Fail "Windows has reserved the ports $r (this happens with Hyper-V, WSL or Docker), so the 1.14.7 backend cannot use them.`n         Fix: right-click Start > Terminal (Admin) or Windows PowerShell (Admin), run:  net stop winnat; net start winnat`n         then try again." }
        # DF-FIX4: the game servers' UDP ports can be reserved too. Ramsgate (8780) may still work while every hunt
        # (8781 and up) "searches forever" because its server copy cannot open its port.
        $r = Test-PortReserved1147 (8780..8787) 'udp'
        if ($r) { Fail "Windows has reserved the UDP ports $r (Hyper-V, WSL or Docker), so hunts would search forever: the hunt server cannot open its port.`n         Fix: right-click Start > Terminal (Admin) or Windows PowerShell (Admin), run:  net stop winnat; net start winnat`n         If it comes back after a restart, also run:  netsh int ipv4 add excludedportrange protocol=udp startport=8780 numberofports=8 store=persistent`n         then try again." }
    }
    return $closed
}

# KK-AUTO-LOG-CLEANUP-1147-R1 (KombatKing, AGPL-3.0-only): old run logs and log zips are removed when a tool
# starts and the local backend is not running. Keeps the newest five of each kind and everything from the last 24 hours.
& {
    $cleanupPriorExit1147 = $global:LASTEXITCODE
    try {
        $cleanupConfig1147 = Get-Config
        if ($cleanupConfig1147) {
            $cleanupNode1147 = $cleanupConfig1147.Node
            if (-not $cleanupNode1147 -or -not (Test-Path -LiteralPath $cleanupNode1147)) { $cleanupNode1147 = Find-Node }
            $cleanupFile1147 = Join-Path $PSScriptRoot 'auto-cleanup-logs1147.cjs'
            if ($cleanupNode1147 -and (Test-Path -LiteralPath $cleanupFile1147)) {
                & $cleanupNode1147 $cleanupFile1147 $Root --auto | Out-Host
            }
        }
    } catch { Say ("Automatic log cleanup skipped: " + $_.Exception.Message) 'Yellow' }
    finally { $global:LASTEXITCODE = $cleanupPriorExit1147 }
}

# Game language (launcher Settings > Game language): data\game_language.txt, same file and codes as 1.6.2.
# No file here yet: the choice made for 1.6.2 counts (the launcher only writes it when the setting changes).
$GameLanguages = @('en', 'de', 'es', 'fr', 'it', 'pt-BR', 'ru', 'pl', 'tr', 'ja', 'ko', 'zh-Hans')
function Get-GameLanguage {
    foreach ($f in @((Join-Path $Root 'data\game_language.txt'), (Join-Path (Split-Path -Parent $Root) '1.6.2\data\game_language.txt'))) {
        try {
            if (-not (Test-Path -LiteralPath $f)) { continue }
            foreach ($l in @(Get-Content -LiteralPath $f)) {
                $t = $l.Trim(); if (-not $t -or $t.StartsWith('#')) { continue }
                $hit = $GameLanguages | Where-Object { $_ -ieq $t } | Select-Object -First 1
                if ($hit) { return $hit }
                return ''   # a code this version does not have (e.g. 1.6.2's community Chinese): the game default
            }
            return ''       # the file is there but says "game default"
        } catch {}
    }
    return ''
}
# The game's arguments with the language added: without it the game follows the Windows display language
function Add-GameLanguage([string]$GameArgs) {
    $lang = Get-GameLanguage
    if (-not $lang) { return $GameArgs }
    Say "Game language: $lang" 'Gray'
    return ($GameArgs -replace '\s*-epiclocale=\S+', '') + " -epiclocale=$lang -CULTURE=$lang"
}

# --- Modded mode (launcher Mods page; tools\ue4ss.cjs writes data\mods.txt)
# mods=on: the game gets -dfmods (the loader then loads ue4ss\UE4SS.dll) and the Boss Health Bar (bossbar=on, the default);
# servers=on: the server copies load UE4SS too (D1147_SERVER_MODS=1).
# DF-CHAT-1147: the game's chat settings in its private Engine.ini: [OnlineSubsystemMcp.XMPP] points at our backend
# (XMPP over WebSocket, no SSL); [WebSockets.LibWebSockets] lets it connect to an address that is not on its built-in list.
function Set-ChatConfig1147([string]$CfgDir, [string]$ChatHost, [int]$ChatPort) {
    $eng = Join-Path $CfgDir 'Engine.ini'
    $lines = if (Test-Path -LiteralPath $eng) { @(Get-Content -LiteralPath $eng) } else { @() }
    $keep = New-Object System.Collections.Generic.List[string]; $skip = $false
    foreach ($l in $lines) {
        if ($l -match '^\[(OnlineSubsystemMcp\.XMPP|WebSockets\.LibWebSockets)\]') { $skip = $true; continue }
        if ($skip -and $l -match '^\[') { $skip = $false }
        if (-not $skip) { $keep.Add($l) }
    }
    $add = @('[OnlineSubsystemMcp.XMPP]', "ServerAddr=`"ws://$ChatHost`"", "ServerPort=$ChatPort", 'bUseSSL=false', '',
             '[WebSockets.LibWebSockets]', 'bDisableDomainWhitelist=true', '')
    Set-Content -LiteralPath $eng -Encoding ASCII -Value ($add + $keep)
}
function Get-ModsMode {
    $m = @{ On = $false; Servers = $false; BossBar = $true; TrialsRetry = $false }
    try {
        foreach ($l in @(Get-Content -LiteralPath (Join-Path $Root 'data\mods.txt') -ErrorAction Stop)) {
            $t = $l.Trim().ToLower()
            if ($t -eq 'mods=on') { $m.On = $true }
            if ($t -eq 'servers=on') { $m.Servers = $true }
            if ($t -eq 'bossbar=off') { $m.BossBar = $false }
            if ($t -eq 'trialsretry=on') { $m.TrialsRetry = $true }   # DF-WARM-1147: works without UE4SS / Modded mode
        }
    } catch {}
    if (-not $m.On) { $m.Servers = $false; $m.BossBar = $false }
    return $m
}
# Runs "ue4ss.cjs prepare" (consoles hidden, an old dwmapi.dll proxy moved aside). True when UE4SS is ready to load.
function Invoke-ModsPrepare {
    $nd = $null
    try { $nd = (Get-Config).Node } catch {}
    if (-not $nd -or -not (Test-Path -LiteralPath $nd)) { $nd = Find-Node }
    if (-not $nd) { return $false }
    try {
        $r = (& $nd (Join-Path $PSScriptRoot 'ue4ss.cjs') prepare | Out-String) | ConvertFrom-Json
        if ($r.ok -and $r.on) { return $true }
        if ($r.error) { Say "Mods: $($r.error) UE4SS mods are off this time." 'Yellow' }
    } catch { Say 'Mods: could not get UE4SS ready. UE4SS mods are off this time.' 'Yellow' }
    return $false
}
# For the game process: -dfmods when UE4SS is ready, the Boss Health Bar switch, and the loader's log folder (logs\client.log)
function Add-GameMods($psi) {
    $m = Get-ModsMode
    # DF-WARM-1147: "TR" badge in the bottom-right corner of the game while Trials Quick Retry is on
    if ($m.TrialsRetry) { $psi.EnvironmentVariables['D1147_CLIENT_BADGE'] = 'TR'; Say 'Trials Quick Retry on: a spare trial server warms up while you play (TR shows in the corner).' 'Gray' }
    if (-not $m.On) { return }
    $psi.EnvironmentVariables['D1147_DIR'] = $Root
    if ($m.BossBar) { $psi.EnvironmentVariables['D1147_CLIENT_BOSSBAR'] = '1'; Say 'Modded mode: Boss Health Bar on (windowed or borderless window mode).' 'Gray' }
    if (Invoke-ModsPrepare) { $psi.Arguments = "$($psi.Arguments) -dfmods"; Say 'Modded mode: UE4SS mods on (their windows stay hidden; Ctrl+O shows UE4SS).' 'Gray' }
}
# For the server copies (set before the server window starts; it passes its environment on)
function Set-ServerMods {
    $m = Get-ModsMode
    $on = $m.On -and $m.Servers -and (Invoke-ModsPrepare)
    $env:D1147_SERVER_MODS = if ($on) { '1' } else { $null }
    if ($on) { Say 'Modded mode: your servers load UE4SS mods too.' 'Gray' }
}
