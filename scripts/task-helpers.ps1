# Task registration helpers, dot-sourced by setup-windows-tasks.ps1 and syncCpiTasks.ps1 so a task is
# registered the same way wherever it is registered. The caller defines $ProjectDir and $NodeExe.

function Register-DataTask {
    param(
        [string]   $Name,
        [string]   $Description,
        [object[]] $Triggers,
        [string]   $Execute,
        [string]   $Argument,
        [string]   $Cwd = $ProjectDir,
        [Nullable[TimeSpan]] $RestartInterval,
        [int]      $RestartCount = 0,
        [TimeSpan] $ExecutionTimeLimit = (New-TimeSpan -Minutes 30)
    )
    if (Get-ScheduledTask -TaskName $Name -ErrorAction SilentlyContinue) {
        Unregister-ScheduledTask -TaskName $Name -Confirm:$false
    }
    # Run via conhost --headless so no console window ever appears/steals focus.
    # Task Scheduler otherwise pops a visible conhost window for any console-subsystem
    # action, even when the script itself redirects all output to a log file.
    # A task that restarts on failure (RestartCount > 0) runs directly instead: conhost --headless
    # returns exit code 0 whatever the script exits with, so Task Scheduler would never see the
    # failure and never restart the task. Such a task shows a console window while it runs.
    if ($RestartCount -gt 0) {
        $action = New-ScheduledTaskAction -Execute $Execute -Argument $Argument -WorkingDirectory $Cwd
    } else {
        $conhost   = "$env:WINDIR\System32\conhost.exe"
        $hiddenArg = "--headless `"$Execute`" $Argument"
        $action    = New-ScheduledTaskAction -Execute $conhost -Argument $hiddenArg -WorkingDirectory $Cwd
    }
    $settingsArgs = @{ ExecutionTimeLimit = $ExecutionTimeLimit; StartWhenAvailable = $true }
    if ($RestartCount -gt 0) {
        $settingsArgs.RestartInterval = $RestartInterval
        $settingsArgs.RestartCount    = $RestartCount
    }
    $settings  = New-ScheduledTaskSettingsSet @settingsArgs
    # Interactive: runs while the user is logged on, and needs no elevation to register, change or
    # delete. A task an elevated process creates is refused ("Access is denied") to a non-elevated one.
    $principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited
    $task      = New-ScheduledTask -Action $action -Trigger $Triggers -Settings $settings -Principal $principal -Description $Description
    Register-ScheduledTask -TaskName $Name -InputObject $task | Out-Null
    Write-Host "  [OK] $Name"
}

function Register-NodeTask {
    param([string]$Name, [string]$Description, [object[]]$Triggers, [string]$Script)
    Register-DataTask -Name $Name -Description $Description -Triggers $Triggers `
        -Execute $NodeExe -Argument $Script
}

function Register-CmdTask {
    param(
        [string]   $Name, [string]$Description, [object[]]$Triggers, [string]$CmdFile,
        [Nullable[TimeSpan]] $RestartInterval,
        [int]      $RestartCount = 0
    )
    Register-DataTask -Name $Name -Description $Description -Triggers $Triggers `
        -Execute "cmd.exe" -Argument "/c `"$CmdFile`"" `
        -RestartInterval $RestartInterval -RestartCount $RestartCount
}
