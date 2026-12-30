param([string]$Node,[ValidateSet('Install','Dry','ReviewOnly','CheckRules')][string]$Mode='Dry')
$ErrorActionPreference='Stop'
# Verify shared read/recovery and dispatch modules before taking the patrol lock.
foreach ($module in 'incremental.cjs','patrol-continuity.cjs','im-start.cjs','offline-stage.cjs','manual.cjs','reliability.cjs','review.cjs','creator-policy-24.cjs','workflow-view.cjs','inbox-ack.cjs','progress-sweep.cjs','progress-evidence.cjs','product-track.cjs','next-action.cjs','local-first.cjs','official-policy.cjs','creator-guide.cjs','routing.cjs','application-claim.cjs','pending-list.cjs','sample-invite.cjs','sample-lookup.cjs','selected-follow.cjs','chat-media.cjs','reply-sync.cjs','creative-flow.cjs') {
 if (!(Test-Path -LiteralPath (Join-Path $PSScriptRoot $module) -PathType Leaf)) { throw "Missing $module" }
}
# Local diagnostics only. Never open the shop or create a patrol checkpoint.
if($Mode -eq 'CheckRules'){
 $tests=@('creator-policy-24','settlement','manual','workflow-view','im-start','patrol-resume','patrol-continuity','reliability','reply-sync','autoflow','next-action','product-track','progress-review','official-policy','local-first','offline-stage','follow-search','application-claim','pending-list','sample-invite','sample-lookup','selected-follow','chat-media','creator-guide','creative-flow','targeted-workflow') | ForEach-Object { Join-Path $PSScriptRoot ($_+'.test.cjs') }
 & $Node --test --test-concurrency=2 @tests
 exit $LASTEXITCODE
}
$review=Join-Path $PSScriptRoot 'progress-sweep.cjs'
if($Mode -eq 'ReviewOnly'){
 & $Node $review
 exit $LASTEXITCODE
}
$script=Join-Path $PSScriptRoot 'inbox.cjs'
$flag=if($Mode -eq 'Install'){'--run'}else{'--dry'}
# Briefly let Windows reclaim commit on a pressured machine. This never
# changes the page file, kills applications, or replays a send.
function Wait-PatrolHeadroom {
 param([long]$ExpectedSlot)
 for($i=0;$i -lt 3;$i++){
  try{
   $os=Get-CimInstance -ClassName Win32_OperatingSystem -Property FreeVirtualMemory,FreePhysicalMemory -OperationTimeoutSec 3 -ErrorAction Stop
   $free=[math]::Floor([double]$os.FreeVirtualMemory/1024)
   if($free -le 0){return}
   $env:TK_PATROL_FREE_MB=[string]$free
   if($free -ge 768){return}
   $env:TK_PATROL_MEMORY_WAIT=[string]($i+1)
  }catch{return}
  if([DateTimeOffset]::UtcNow.ToUnixTimeSeconds() -ge ($ExpectedSlot+1)*600-45){return}
  Start-Sleep -Seconds 6
 }
}
$slot=[math]::Floor([DateTimeOffset]::UtcNow.ToUnixTimeSeconds()/600)
if($Mode -eq 'Install'){
 Wait-PatrolHeadroom -ExpectedSlot $slot
 if([math]::Floor([DateTimeOffset]::UtcNow.ToUnixTimeSeconds()/600) -ne $slot){exit 2}
}
& $Node $script $flag
$result=$LASTEXITCODE
# A native failure can happen after a click. Re-enter once in the same slot
# only through the ledger-validated recovery path. No retry for normal errors.
if($Mode -eq 'Install' -and $result -in @(-1073741510,-1073740791,-1073741801,-1073741523) -and $slot -eq [math]::Floor([DateTimeOffset]::UtcNow.ToUnixTimeSeconds()/600)){
 Start-Sleep -Seconds 3
 Wait-PatrolHeadroom -ExpectedSlot $slot
 & $Node $script $flag --resume-native ([long]$slot)
 $result=$LASTEXITCODE
}
# Always reconcile local receipts after the last attempt, even on a partial patrol.
if($Mode -eq 'Install'){
 # Retry only due media. No inbox replay or second sender on a download failure.
 & $Node (Join-Path $PSScriptRoot 'chat-media.cjs') --pending
 if($LASTEXITCODE -ne 0 -and $result -eq 0){$result=2}
 & $Node $review --scheduled
 if($LASTEXITCODE -ne 0 -and $result -eq 0){$result=2}
}
exit $result
