param([string]$Name)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -Namespace LocalBR -Name Visibility -MemberDefinition '[DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd); [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hWnd,int cmd);'
$p=@(Get-Process ziniaobrowser | Where-Object MainWindowTitle -eq $Name)
if($p.Count -ne 1){exit 2}
$h=$p[0].MainWindowHandle
if([LocalBR.Visibility]::IsIconic($h)){[void][LocalBR.Visibility]::ShowWindowAsync($h,9);Start-Sleep -Milliseconds 700}
$root=[Windows.Automation.AutomationElement]::FromHandle($h)
$tabs=$root.FindAll([Windows.Automation.TreeScope]::Descendants,[Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::ControlTypeProperty,[Windows.Automation.ControlType]::TabItem))
$chat=@($tabs|Where-Object {$_.Current.Name -like 'Cooperation Chat*'})
if($chat.Count -ne 1){exit 3}
$chat[0].GetCurrentPattern([Windows.Automation.SelectionItemPattern]::Pattern).Select()
Start-Sleep -Milliseconds 450
