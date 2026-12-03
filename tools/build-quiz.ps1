# data/quiz.csv -> js/quiz-data.js 변환
# 퀴즈를 고친 뒤 update-quiz.bat을 더블클릭하면 이 스크립트가 실행된다.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$src  = Join-Path $root "data\quiz.csv"
$dst  = Join-Path $root "js\quiz-data.js"

$rows = Import-Csv -Path $src -Encoding UTF8
$list = @()
$line = 1
foreach ($r in $rows) {
  $line++
  if (-not $r.'문제') { continue }
  $opts = @($r.'보기1', $r.'보기2', $r.'보기3', $r.'보기4') | Where-Object { $_ -and $_.Trim() } | ForEach-Object { $_.Trim() }
  $ans = 0
  if (-not [int]::TryParse("$($r.'정답')".Trim(), [ref]$ans) -or $ans -lt 1 -or $ans -gt $opts.Count) {
    throw "$line 번째 줄: 정답은 1~$($opts.Count) 사이 숫자여야 합니다. (지금 값: '$($r.'정답')')"
  }
  $list += [ordered]@{ q = $r.'문제'.Trim(); o = @($opts); a = $ans - 1; e = "$($r.'해설')".Trim() }
}
$json = ConvertTo-Json -InputObject @($list) -Depth 4
$out  = "// 자동 생성 파일: 직접 고치지 말고 data/quiz.csv를 고친 뒤 update-quiz.bat을 실행하세요.`n" +
        "window.QUIZ_DATA = $json;`n"
[IO.File]::WriteAllText($dst, $out, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "퀴즈 $($list.Count)문제를 js\quiz-data.js에 반영했습니다."