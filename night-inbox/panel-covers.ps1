$e="$HOME/Documents/ANBIUX-BR/nightly/engine"
$pics=@{}
foreach($a in (Get-Content "$e/panel-catalog.json" -Raw -Encoding utf8|ConvertFrom-Json)){$pics[$a.pid]=$a.image}
$rows=Import-Csv -LiteralPath (Get-Content "$e/panel-source.txt" -Encoding utf8)|Where-Object 内容形式 -eq 视频|Sort-Object 内容ID -Unique
$rows|ForEach-Object -Parallel {
 $id=$_.内容ID
 $u="https://www.tiktok.com/@"+$_.达人用户名+"/video/"+$id
 try{
 $html=(Invoke-WebRequest -Uri $u -TimeoutSec 16).Content
 $m=[regex]::Match($html,'"video":\{"id":"'+$id+'"[^{}]{0,500}?"cover":(".*?")')
 if($m.Success){[pscustomobject]@{id=$id;pic=($m.Groups[1].Value|ConvertFrom-Json)}}
 }catch{}
} -ThrottleLimit 4|ForEach-Object {$pics[$_.id]=$_.pic}
$pics|ConvertTo-Json|Set-Content "$e/panel-media.json" -Encoding utf8
$pics.Count
