# Sunset - a launcher for Dauntless
# Copyright (C) 2026 the Sunset authors. Licence: AGPL-3.0-only.
# Based on lan-host-1147.ps1 from Dauntless Forever, Copyright (C) 2026 Addison2k,
# https://github.com/addison2k/DauntlessForever. Changed December 2026: only the firewall part, run on its own.
#
# firewall.ps1 - the only part of hosting that needs administrator rights. The launcher starts it (one Windows prompt),
# it opens the game's ports to private networks, and it closes them again as soon as hosting ends: when the launcher
# writes the stop file, or when the launcher is gone. The game itself never runs as administrator.
param(
    [Parameter(Mandatory = $true)][ValidatePattern('^[0-9a-f]{16}$')][string]$Session,
    [Parameter(Mandatory = $true)][int]$LauncherPid,
    [Parameter(Mandatory = $true)][string]$StateDir
)
$ErrorActionPreference = 'Stop'
$Ports = @{ Tcp = @('63000-63027', '5222'); Udp = '8780-8787' }
$RuleTcp = 'Sunset hosting - backend (TCP)'
$RuleUdp = 'Sunset hosting - game servers (UDP)'
$Ready = Join-Path $StateDir "$Session.ready"
$Stop = Join-Path $StateDir "$Session.stop"
$Failed = Join-Path $StateDir "$Session.failed"
$Paused = Join-Path $StateDir 'paused-rules.txt'

function Close-Ports {
    Remove-NetFirewallRule -DisplayName $RuleTcp -ErrorAction SilentlyContinue
    Remove-NetFirewallRule -DisplayName $RuleUdp -ErrorAction SilentlyContinue
    if (Test-Path -LiteralPath $Paused) {
        foreach ($n in @(Get-Content -LiteralPath $Paused)) { if ($n) { Enable-NetFirewallRule -Name $n -ErrorAction SilentlyContinue } }
        Remove-Item -LiteralPath $Paused -Force -ErrorAction SilentlyContinue
    }
}

try {
    # held from the start: a different program that gets the same number later is not mistaken for the launcher
    $launcher = Get-Process -Id $LauncherPid
    $null = $launcher.Handle
    Close-Ports    # leftovers from a session that did not end properly (the PC was switched off, say)

    # Pressing Cancel on Windows' own network question leaves "block" rules behind, and a block beats an allow.
    # They are paused while hosting and turned back on afterwards.
    $blocks = @(Get-NetFirewallRule -Direction Inbound -Action Block -Enabled True -ErrorAction SilentlyContinue | Where-Object {
        $app = ($_ | Get-NetFirewallApplicationFilter -ErrorAction SilentlyContinue).Program
        $app -and ($app -match '\\node\.exe$' -or $app -match '\\Dauntless-Win64-Shipping\.exe$')
    })
    if ($blocks.Count) {
        [IO.File]::WriteAllLines($Paused, [string[]]@($blocks | ForEach-Object { $_.Name }))
        foreach ($b in $blocks) { Disable-NetFirewallRule -Name $b.Name -ErrorAction SilentlyContinue }
    }

    # Private networks only: the home network and Tailscale's own range. Never the open internet.
    $from = @('LocalSubnet', '100.64.0.0/10')
    New-NetFirewallRule -DisplayName $RuleTcp -Direction Inbound -Protocol TCP -LocalPort $Ports.Tcp -RemoteAddress $from -Profile Any -Action Allow | Out-Null
    New-NetFirewallRule -DisplayName $RuleUdp -Direction Inbound -Protocol UDP -LocalPort $Ports.Udp -RemoteAddress $from -Profile Any -Action Allow | Out-Null
    [IO.File]::WriteAllText($Ready, 'open')

    while (-not (Test-Path -LiteralPath $Stop) -and -not $launcher.HasExited) { Start-Sleep -Seconds 1 }
}
catch { try { [IO.File]::WriteAllText($Failed, "$($_.Exception.Message)") } catch {} }
finally {
    Close-Ports
    foreach ($f in @($Ready, $Stop)) { Remove-Item -LiteralPath $f -Force -ErrorAction SilentlyContinue }
}
