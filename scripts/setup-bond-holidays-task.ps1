<#
.SYNOPSIS
    Registers the weekly BondHolidays task (Mondays 6:00am PT), which runs scripts/run-bond-holidays.cmd.
.DESCRIPTION
    Registered unelevated, like the other data tasks (see task-helpers.ps1). StartWhenAvailable runs a
    missed week at the next opportunity. Run without elevation:
        powershell -ExecutionPolicy Bypass -File scripts\setup-bond-holidays-task.ps1
.PARAMETER ProjectDir
    Treasuries project root. Defaults to the parent of this script's directory.
#>
param(
    [string]$ProjectDir = (Split-Path $PSScriptRoot -Parent)
)

$ErrorActionPreference = 'Stop'
$NodeExe = (Get-Command node).Source
. "$PSScriptRoot\task-helpers.ps1"

$trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday -At '6:00AM'
Register-CmdTask -Name 'BondHolidays' `
    -Description 'Weekly: fetch SIFMA U.S. bond holidays, verify against the holiday rules, write misc/BondHolidaysSifma.csv to R2 (spec 1.19).' `
    -Triggers @($trigger) -CmdFile "$ProjectDir\scripts\run-bond-holidays.cmd"
