$ErrorActionPreference='Stop'
$folder=Join-Path $HOME 'Documents/ANBIUX-BR/nightly/engine'
$db=Get-Content (Join-Path $folder 'panel-media.json') -Raw -Encoding UTF8|ConvertFrom-Json -AsHashtable
$dest=Join-Path $folder 'media'
[IO.Directory]::CreateDirectory($dest)|Out-Null
$ff=(Get-Command ffmpeg.exe).Source
$db.GetEnumerator()|ForEach-Object -Parallel {
 $n=$_.Key;$uri=$_.Value
 if($n -notmatch '^[a-z0-9_.]{1,64}$' -or $uri -notmatch '^https://[a-z0-9-]+\.(tiktokcdn|ibyteimg|tiktokcdn-us)\.com/') {return}
 $out=Join-Path $using:dest "$n.jpg"; $tmp=Join-Path $using:dest "$n.tmp"
 if(Test-Path -LiteralPath $out){return}
 try{
 Invoke-WebRequest -Uri $uri -MaximumRedirection 0 -TimeoutSec 12 -OutFile $tmp
 & $using:ff -nostdin -loglevel error -protocol_whitelist file -i $tmp -frames:v 1 -vf 'scale=240:240:force_original_aspect_ratio=decrease' -q:v 3 -y $out
 }catch{Write-Output "missing $n"}finally{if(Test-Path -LiteralPath $tmp){Remove-Item -LiteralPath $tmp}}
} -ThrottleLimit 5
(Get-ChildItem $dest -Filter *.jpg).Count

