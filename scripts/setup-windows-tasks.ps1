<#
.SYNOPSIS
    Registers all Treasuries data pipeline tasks in Windows Task Scheduler.
.DESCRIPTION
    Creates one scheduled task per ingestion job. Re-running is safe (idempotent  - 
    existing tasks are unregistered and re-created).

    Does NOT need elevation, and must not be run elevated: a task an elevated process creates is
    refused ("Access is denied") to a non-elevated one. Every task runs while the user is logged on;
    StartWhenAvailable runs a missed one at the next logon.

    Most tasks use weekly recurring triggers. FetchCpi and RefCpiCheck have one trigger per Release
    Date of CPI release schedule (S19); CpiReleaseSchedule sets them weekly (see the CPI tasks block).

    All times are Pacific Time (PT). ET-based tasks run 5 minutes after their ET
    anchor. ET and PT observe DST together so the offset is always -3h.
    If your machine is NOT in Pacific Time, adjust all times below.
.PARAMETER ProjectDir
    Treasuries project root. Defaults to the parent of this script's directory.
#>
param(
    [string]$ProjectDir = (Split-Path $PSScriptRoot -Parent)
)

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if ($isAdmin) {
    Write-Host "Run this script without elevation: a task an elevated process creates cannot be changed without it."
    exit 1
}
$LogPath = Join-Path (Join-Path (Split-Path $PSScriptRoot -Parent) "logs") "setup-tasks.log"

New-Item -ItemType Directory -Force -Path (Split-Path $LogPath -Parent) | Out-Null
Start-Transcript -Path $LogPath -Force | Out-Null
trap { Write-Host "FAILED: $_"; Stop-Transcript | Out-Null; exit 1 }

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    Write-Error "Node.js not found. Install it from https://nodejs.org/ and re-run."
    exit 1
}
$NodeExe = $nodeCmd.Source

Write-Host "Project : $ProjectDir"
Write-Host "Node    : $NodeExe"
Write-Host ""

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

. "$PSScriptRoot\task-helpers.ps1"

[System.DayOfWeek[]] $Weekdays = 'Monday','Tuesday','Wednesday','Thursday','Friday'

# ---------------------------------------------------------------------------
# Remove legacy tasks (replaced by the canonical names below)
# ---------------------------------------------------------------------------
Write-Host "Removing legacy tasks..."
$legacy = @(
    # FedInvest variants
    'FedInvestPrices', 'FedInvestYields', 'FedInvestDownload',
    # Auction variants
    'TreasuryAuctions-Morning', 'TreasuryAuctions-Afternoon', 'AuctionRefresh',
    # TIPS Ref variants
    'TipsRefRefresh',
    # Yield History variants
    'SnapYieldHistory', 'YieldHistorySnap',
    # SA Factor variants (SaFactors fetched the monthly CPI and calculated Ref CPI NSA and SA daily; the FetchCpi task now does both on each Release Date)
    'SaFactorUpdate', 'SaFactors',
    # Ref CPI variants (superseded by the RefCpiCheck task, which syncCpiTasks.ps1 registers)
    'RefCpiRefresh',
    # CPI History variants
    'FetchCpiHistory', 'CpiHistoryRefresh', 'CpiHistory',
    # CpiTasks variants (CpiTasks re-ran this script each Dec 29 to reload date-specific triggers)
    'CpiTasks', 'RefreshCpiTasks', 'Update CPI release schedule',
    # Close-price investigation probes (findings in YieldsMonitor/knowledge/Close_Price_Investigation.md)
    'CloseProbe', 'LockProbe'
)
foreach ($name in $legacy) {
    if (Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue) {
        Unregister-ScheduledTask -TaskName $name -Confirm:$false
        Write-Host "  [REMOVED] $name"
    }
}

# ---------------------------------------------------------------------------
# Recurring tasks
# ---------------------------------------------------------------------------
Write-Host ""
Write-Host "Registering recurring tasks..."

# YieldsFromFedInvestPrices  -  1:05pm ET [PT: 10:05am]
# FedInvest posts reference prices by 1pm ET; script downloads prices and calculates YTM
# yields. Retry every 10 min, up to 12x (2h), if FedInvest is still showing yesterday's
# prices (non-zero exit from getYieldsFedInvest.js's freshness check).
Register-CmdTask "YieldsFromFedInvestPrices" `
    "Download FedInvest reference prices, calculate YTM yields, upload YieldsFromFedInvestPrices.csv; retries if today's prices aren't posted yet" `
    @(New-ScheduledTaskTrigger -Weekly -DaysOfWeek $Weekdays -At "10:05am") `
    "$ProjectDir\YieldCurves\scripts\run-fedinvest.cmd" `
    -RestartInterval (New-TimeSpan -Minutes 10) -RestartCount 12

# TreasuryAuctions  -  11:05am, 11:35am and 1:05pm ET [PT: 8:05am, 8:35am, 10:05am]
# 5 min after the 11:00am announcements and after the 11:30am and 1:00pm competitive closes. The job itself
# fetches again every 5 min while a due announcement or result is missing, for up to 1 hour after it is due,
# so the execution time limit is longer than the waiting. Log: logs\auctions.log.
# It also runs 2 min after logon, to fetch what a start missed while nobody was logged on would have.
$auctionLogon = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$auctionLogon.Delay = 'PT2M'
$auctionTriggers = @($auctionLogon) + @(foreach ($at in "8:05am", "8:35am", "10:05am") { New-ScheduledTaskTrigger -Weekly -DaysOfWeek $Weekdays -At $at })
Register-DataTask -Name "TreasuryAuctions" `
    -Description "Fetch Treasury auction announcements and results from FiscalData and TreasuryDirect, upload Auctions.csv" `
    -Triggers $auctionTriggers `
    -Execute "cmd.exe" -Argument "/c `"$ProjectDir\scripts\run-auctions.cmd`"" `
    -ExecutionTimeLimit (New-TimeSpan -Hours 3)

# TipsRef  -  Weekdays 8:35am and 10:05am PT (same cadence as TreasuryAuctions,
# same underlying FiscalData treasury_securities_auctions_v2 table; catches int_rate as soon as
# it's posted post-auction instead of waiting up to a week on the old Monday-only run).
Register-NodeTask "TipsRef" `
    "Fetch TIPS reference metadata from FiscalData, upload TipsRef.csv" `
    @(
        (New-ScheduledTaskTrigger -Weekly -DaysOfWeek $Weekdays -At "8:35am"),
        (New-ScheduledTaskTrigger -Weekly -DaysOfWeek $Weekdays -At "10:05am")
    ) `
    "scripts/fetchTipsRef.js"

# YieldsHistory  -  Weekdays 2:00pm PT (bond market closes at 5pm ET / 2pm PT)
Register-NodeTask "YieldsHistory" `
    "Refresh consolidated yields-history/history.json (3PM closes, all 14 symbols) in R2" `
    @(New-ScheduledTaskTrigger -Weekly -DaysOfWeek $Weekdays -At "2:00pm") `
    "YieldsMonitor/scripts/updateYieldsHistory.js"

# CheckCnbcRollover  -  Weekdays 2:30pm PT (after YieldsHistory's 2:00pm daily-close snapshot,
# which supplies the archived quoted-yield history it cross-checks against)
# Compares each TIPS symbol's live CNBC bond identity to CNBC_ROLLOVER_LOG's last entry; on a
# mismatch, bisects the flip date same-day via FedInvest T+0 cross-check and auto-commits +
# pushes the pinned entry. See YieldsMonitor/knowledge/2.4_Seasonal_Adjustment.md#automated-
# rollover-check. Developer-facing background maintenance only, no UI surface.
Register-NodeTask "CheckCnbcRollover" `
    "Check each TIPS symbol's live CNBC bond identity against CNBC_ROLLOVER_LOG; auto-pin, test, commit and push a new rollover entry on mismatch" `
    @(New-ScheduledTaskTrigger -Weekly -DaysOfWeek $Weekdays -At "2:30pm") `
    "YieldsMonitor/scripts/checkCnbcRollover.js"

# IntradayArchive  -  Weekdays 2:05pm PT [ET: 5:05pm] (5 min after cash close)
# Audit archive: captures raw 1D + 5D feeds per symbol so any past close window can be
# inspected offline. Separate from YieldsHistory (daily-close baseline).
Register-NodeTask "IntradayArchive" `
    "Archive raw CNBC 1D+5D intraday feeds per symbol to R2 yields-history/intraday-raw" `
    @(New-ScheduledTaskTrigger -Weekly -DaysOfWeek $Weekdays -At "2:05pm") `
    "YieldsMonitor/scripts/archiveIntraday.js"

# FundHoldings  -  Daily 6:40am PT
# Fetch Vanguard (VBIL/VTIP/VTP) + fminvest (RBIL) fund holdings, enrich, upload to R2.
Register-NodeTask "FundHoldings" `
    "Refresh Vanguard/fminvest fund holdings, enrich with yields, upload to R2 (FundHoldings/ prefix)" `
    @(New-ScheduledTaskTrigger -Daily -At "6:40am") `
    "FundHoldings/updateAllHoldings.js"

# GswTipsCurve  -  Daily 7:15am PT
# Scrape the latest row of the Fed's GSW fitted TIPS curve (published weekly, Tuesdays,
# through prior Friday); write its 6 Svensson parameters + date to TIPS/GswTipsCurve.json.
# Daily (not weekly) so an off-schedule Fed revision is picked up promptly; the fetch is tiny.
Register-NodeTask "GswTipsCurve" `
    "Scrape the latest GSW fitted TIPS curve parameters, upload TIPS/GswTipsCurve.json" `
    @(New-ScheduledTaskTrigger -Daily -At "7:15am") `
    "YieldCurves/scripts/updateGswTipsCurve.js"

# CmtRates  -  Weekdays 1:00pm PT [ET: 4:00pm]
# The job reads every 15 minutes for up to 6 hours until it has the day's rates
# (knowledge/1.18_Fetch_CMT_Rates.md), so the execution time limit is longer than that.
Register-DataTask "CmtRates" `
    "Read CMT and R-CMT rates, upload Treasuries/CmtRates.csv and TIPS/RCmtRates.csv" `
    @(New-ScheduledTaskTrigger -Weekly -DaysOfWeek $Weekdays -At "1:00pm") `
    $NodeExe "YieldCurves/scripts/updateCmtRates.js" `
    -ExecutionTimeLimit (New-TimeSpan -Hours 6 -Minutes 15)

# MarketQuotes  -  8:05am ET [PT: 5:05am]
# Runs before market open. If the automated MFA path (SMS code read from Phone
# Link) needs a manual step nobody's there to do, it fails and dumps state to
# logs/mfa-debug/; MarketQuotesCatchup below is the retry.
Register-CmdTask "MarketQuotes" `
    "Download broker quotes (TIPS + Treasuries) before market open, upload MarketQuotes.csv" `
    @(New-ScheduledTaskTrigger -Weekly -DaysOfWeek $Weekdays -At "5:05am") `
    "$ProjectDir\YieldCurves\scripts\run-market-quotes.cmd"

# MarketQuotesDaytime  -  12:35pm ET [PT: 9:35am], 5:05pm ET [PT: 2:05pm]
# Runs during hours the user is normally at the desk, so the Chrome window gives them
# something to act on if the automated MFA
# path (SMS code read from Phone Link) falls through to the manual-wait fallback.
Register-CmdTask "MarketQuotesDaytime" `
    "Download broker quotes (TIPS + Treasuries) midday and at close, upload MarketQuotes.csv; runs visibly so a manual MFA step can be completed" `
    @(
        (New-ScheduledTaskTrigger -Weekly -DaysOfWeek $Weekdays -At "9:35am"),
        (New-ScheduledTaskTrigger -Weekly -DaysOfWeek $Weekdays -At "2:05pm")
    ) `
    "$ProjectDir\YieldCurves\scripts\run-market-quotes.cmd"

# MarketQuotesCatchup  -  2 min after logon
# Safety net for MarketQuotes (the invisible 5:05am run): if it was missed or failed
# today (PC off, or a manual MFA step nobody was there to complete), this runs the
# download once as soon as the user logs back on. No-ops when today's data is already
# on R2 (see marketQuotesCatchupIfStale.js). The Chrome window is visible, giving the user a real shot at a manual MFA step.
$catchupTrigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$catchupTrigger.Delay = 'PT2M'
Register-CmdTask "MarketQuotesCatchup" `
    "Logon safety net: run the broker quotes download once if today's data is still missing from R2; runs visibly so a manual MFA step can be completed" `
    @($catchupTrigger) `
    "$ProjectDir\YieldCurves\scripts\run-market-quotes-catchup.cmd"

# LocalBackup  -  daily 12:30pm PT
# Copies the files .gitignore lists under "Local-only" into the private sibling repository
# Treasuries-local and pushes when any changed (scripts/syncLocalBackup.js). .env is never
# copied. Those files change rarely (when the quote source's page changes), so a daily run is
# enough.
Register-DataTask "LocalBackup" `
    "Back up the gitignored local files to the private Treasuries-local repository" `
    @(New-ScheduledTaskTrigger -Daily -At "12:30pm") `
    $NodeExe "scripts/syncLocalBackup.js"

# VendorUpdateCheck  -  Mondays 11:00am PT
# Compares the libraries in shared/vendor with the latest versions npm publishes and with its
# security advisories (scripts/checkVendorUpdates.js). Writes logs/vendor-update-report.txt
# only when a library is behind or has an advisory; the memory index tells each session to
# apply it.
Register-DataTask "VendorUpdateCheck" `
    "Check the vendored libraries for newer versions and security advisories" `
    @(New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday -At "11:00am") `
    $NodeExe "scripts/checkVendorUpdates.js"

# Yield Curves fit (S13/S14/S15) is NOT independently scheduled — it has no standalone
# trigger. It runs chained from inside run-market-quotes.cmd (called by MarketQuotes, above)
# and inside run-fedinvest.cmd (called by YieldsFromFedInvestPrices, above), each on
# success only, via YieldCurves/scripts/run-yield-curves.cmd. Both are its actual inputs
# (MarketQuotes.csv and YieldsFromFedInvestPrices.csv), so it re-fits whenever
# either one actually changed rather than on its own fixed clock.
# It also runs as the last step of run-fetch-cpi.cmd (the FetchCpi task, below), because a new
# RefCPI (S3) changes the SA Yield of every TIPS in it.

# ---------------------------------------------------------------------------
# CPI tasks  -  triggers set weekly by CpiReleaseSchedule, not by this script
# ---------------------------------------------------------------------------
# FetchCpi and RefCpiCheck run only on Release Dates of CPI release schedule (S19), one trigger per
# date (RefCpiCheck on the day after). This script neither registers nor changes them:
# CpiReleaseSchedule does, every Sunday, through scripts/syncCpiTasks.ps1.
# BLS does not release the CPI on a Sunday, so the refresh never falls on a Release Date.
# run-fetch-cpi.cmd and checkDailyRefCpi.js end at once unless that day is still a Release Date
# (the day after one, for the check), so a missed run that starts late does nothing.

# CpiReleaseSchedule  -  Sundays 6:20am PT
# The page lists about thirteen months ahead, so a weekly run adds each new month within a week of
# BLS listing it and picks up a moved date the same way.
Register-CmdTask "CpiReleaseSchedule" `
    "Fetch the BLS CPI release schedule, replace bls/CpiReleaseSchedule.csv in R2, set the FetchCpi and RefCpiCheck triggers to its Release Dates" `
    @(New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At "6:20am") `
    "$ProjectDir\scripts\run-cpi-release-schedule.cmd"

Start-ScheduledTask -TaskName "CpiReleaseSchedule"
Write-Host "  [STARTED] CpiReleaseSchedule, which registers FetchCpi and RefCpiCheck. See logs/cpi-release-schedule.log."

# ---------------------------------------------------------------------------

Write-Host ""
Write-Host "Done. All tasks registered."
Write-Host "Verify: schtasks /query /fo table | findstr /i Yields"
Stop-Transcript | Out-Null
