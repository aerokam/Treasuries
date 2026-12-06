<#
.SYNOPSIS
    Registers the CmtRates task (knowledge/1.18_Fetch_CMT_Rates.md).
.DESCRIPTION
    Does NOT need elevation, and must not be run elevated: a task an elevated process creates is
    refused ("Access is denied") to a non-elevated one. The task is Interactive, so it runs while
    the user is logged on, and StartWhenAvailable runs a missed one at the next logon.

    Weekdays 1:00pm PT [ET: 4:00pm]. The job reads every 15 minutes for up to 6 hours until it has
    the day's rates, so the execution time limit is longer than that.
.PARAMETER ProjectDir
    Treasuries project root. Defaults to the parent of this script's directory.
#>
param(
    [string]$ProjectDir = (Split-Path $PSScriptRoot -Parent)
)

$ErrorActionPreference = 'Stop'

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if ($isAdmin) {
    Write-Host "Run this script without elevation: a task an elevated process creates cannot be changed without it."
    exit 1
}

$NodeExe = (Get-Command node).Source
. "$PSScriptRoot\task-helpers.ps1"

Register-DataTask "CmtRates" `
    "Read CMT and R-CMT rates, upload Treasuries/CmtRates.csv and TIPS/RCmtRates.csv" `
    @(New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday,Tuesday,Wednesday,Thursday,Friday -At "1:00pm") `
    $NodeExe "YieldCurves/scripts/updateCmtRates.js" `
    -LogonType Interactive `
    -ExecutionTimeLimit (New-TimeSpan -Hours 6 -Minutes 15)
