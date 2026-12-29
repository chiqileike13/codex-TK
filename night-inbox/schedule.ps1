param([ValidateSet('Dry','Install')][string]$Mode='Dry')
$ErrorActionPreference='Stop'
$base='ANBIUX-BR-Inbox'
$name=if($Mode -eq 'Dry'){"$base-Verify"}else{$base}
$node=(Get-Command node.exe).Source
$action=New-ScheduledTaskAction -Execute (Get-Command pwsh.exe).Source -Argument ('-NoProfile -NonInteractive -WindowStyle Hidden -File "' + (Join-Path $PSScriptRoot 'patrol.ps1') + '" "' + $node + '" ' + $Mode) -WorkingDirectory $PSScriptRoot
if((Get-TimeZone).Id -ne 'China Standard Time'){throw 'Requires Beijing timezone'}
$first=New-ScheduledTaskTrigger -Daily -At '20:00'
$first.Repetition=(New-ScheduledTaskTrigger -Once -At '20:00' -RepetitionInterval (New-TimeSpan -Minutes 10) -RepetitionDuration (New-TimeSpan -Hours 12 -Minutes 55)).Repetition
$triggers=@($first,(New-ScheduledTaskTrigger -Daily -At '09:00'))
$principal=New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
$settings=New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 26) -MultipleInstances IgnoreNew
$desc='ANBIUX BR local inbox monitor v1'
$prev=Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
if($prev -and $prev.Description -ne $desc){throw 'Task name in use'}
$task=New-ScheduledTask -Action $action -Trigger $triggers -Principal $principal -Settings $settings -Description $desc
Register-ScheduledTask -TaskName $name -InputObject $task -Force|Out-Null
if($Mode -eq 'Dry'){
 try{
  Start-ScheduledTask -TaskName $name
  Start-Sleep -Seconds 3
  while((Get-ScheduledTask -TaskName $name).State -eq 'Running'){Start-Sleep -Seconds 2}
  $info=Get-ScheduledTaskInfo -TaskName $name
  $info|Select-Object LastRunTime,LastTaskResult
  if($info.LastTaskResult -ne 0){throw 'Dry run failed'}
 }finally{Unregister-ScheduledTask -TaskName $name -Confirm:$false}
}else{
 $times=(Get-ScheduledTask -TaskName $name).Triggers|ForEach-Object {([datetime]$_.StartBoundary).ToString('HH:mm')}
 $rep=((Get-ScheduledTask -TaskName $name).Triggers|Where-Object {$_.Repetition.Interval}).Repetition
 if($times.Count -ne 2 -or (Compare-Object $times @('20:00','09:00')) -or [Xml.XmlConvert]::ToTimeSpan($rep.Interval).TotalMinutes -ne 10 -or [Xml.XmlConvert]::ToTimeSpan($rep.Duration).TotalMinutes -ne 775){throw 'Schedule mismatch'}
 $times -join ', '
 Get-ScheduledTaskInfo -TaskName $name|Select-Object NextRunTime
}
