param(
  [int]$ServerPort = 4531,
  [int]$CdpPort = 9391,
  [string]$TestPage = "tests/memory-app.browser.tests.html"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$testUrlPath = "/" + $TestPage.TrimStart("/")
$chromePath = "C:\Program Files\Google\Chrome\Application\chrome.exe"
if (-not [System.IO.File]::Exists($chromePath)) {
  throw "Chrome was not found at $chromePath"
}

$serverScript = @'
$ErrorActionPreference = "Stop"
$root = [System.IO.Path]::GetFullPath($env:POCKET_LAB_TEST_ROOT)
$port = [int]$env:POCKET_LAB_TEST_PORT
$listener = [System.Net.Sockets.TcpListener]::new(
  [System.Net.IPAddress]::Loopback,
  $port
)
$listener.Start()
try {
  while ($true) {
    $client = $listener.AcceptTcpClient()
    try {
      $stream = $client.GetStream()
      $reader = [System.IO.StreamReader]::new(
        $stream,
        [System.Text.Encoding]::ASCII,
        $false,
        1024,
        $true
      )
      $requestLine = $reader.ReadLine()
      while (($line = $reader.ReadLine()) -ne $null -and $line -ne "") {
      }
      if ([string]::IsNullOrWhiteSpace($requestLine)) {
        continue
      }

      $parts = $requestLine.Split(" ")
      $method = $parts[0]
      $path = $parts[1].Split("?")[0].TrimStart("/")
      if ([string]::IsNullOrWhiteSpace($path)) {
        $path = "index.html"
      }
      $path = [System.Uri]::UnescapeDataString($path)
      $candidate = [System.IO.Path]::GetFullPath((Join-Path $root $path))
      $rootPrefix = [System.IO.Path]::GetFullPath($root)
      if ($path -eq "favicon.ico") {
        $body = [byte[]]@()
        $header = "HTTP/1.1 204 No Content`r`n" +
          "Content-Length: 0`r`n" +
          "Connection: close`r`n`r`n"
      } elseif (
        -not $candidate.StartsWith(
          $rootPrefix,
          [System.StringComparison]::OrdinalIgnoreCase
        ) -or
        -not [System.IO.File]::Exists($candidate)
      ) {
        $body = [System.Text.Encoding]::UTF8.GetBytes("Not found")
        $header = "HTTP/1.1 404 Not Found`r`n" +
          "Content-Type: text/plain; charset=utf-8`r`n" +
          "Content-Length: $($body.Length)`r`n" +
          "Connection: close`r`n`r`n"
      } else {
        $body = [System.IO.File]::ReadAllBytes($candidate)
        $extension = [System.IO.Path]::GetExtension($candidate).ToLowerInvariant()
        $contentType = switch ($extension) {
          ".html" { "text/html; charset=utf-8" }
          ".js" { "application/javascript; charset=utf-8" }
          ".css" { "text/css; charset=utf-8" }
          ".json" { "application/json; charset=utf-8" }
          ".png" { "image/png" }
          ".jpg" { "image/jpeg" }
          ".jpeg" { "image/jpeg" }
          ".webmanifest" { "application/manifest+json; charset=utf-8" }
          default { "application/octet-stream" }
        }
        $header = "HTTP/1.1 200 OK`r`n" +
          "Content-Type: $contentType`r`n" +
          "Cache-Control: no-store`r`n" +
          "Content-Length: $($body.Length)`r`n" +
          "Connection: close`r`n`r`n"
      }

      $headerBytes = [System.Text.Encoding]::ASCII.GetBytes($header)
      $stream.Write($headerBytes, 0, $headerBytes.Length)
      if ($method -ne "HEAD") {
        $stream.Write($body, 0, $body.Length)
      }
      $stream.Flush()
    } finally {
      $client.Close()
    }
  }
} finally {
  $listener.Stop()
}
'@

$serverPowerShell = Join-Path $env:SystemRoot (
  "System32\WindowsPowerShell\v1.0\powershell.exe"
)
$serverEnvironment = @{
  POCKET_LAB_TEST_ROOT = $root
  POCKET_LAB_TEST_PORT = [string]$ServerPort
}
$serverCommand = @"
`$env:POCKET_LAB_TEST_ROOT = '$root'
`$env:POCKET_LAB_TEST_PORT = '$ServerPort'
$serverScript
"@
$serverEncoded = [Convert]::ToBase64String(
  [System.Text.Encoding]::Unicode.GetBytes($serverCommand)
)
$serverProcess = Start-Process `
  -FilePath $serverPowerShell `
  -ArgumentList @(
    "-NoProfile",
    "-ExecutionPolicy",
    "Bypass",
    "-EncodedCommand",
    $serverEncoded
  ) `
  -WindowStyle Hidden `
  -PassThru

$profileDirectory = Join-Path $env:TEMP (
  "pocketlab-memory-app-test-" + [guid]::NewGuid().ToString("N")
)
$chromeArguments = @(
  "--headless=new"
  "--disable-gpu"
  "--disable-software-rasterizer"
  "--no-sandbox"
  "--disable-dev-shm-usage"
  "--no-first-run"
  "--no-default-browser-check"
  "--disable-background-networking"
  "--remote-debugging-port=$CdpPort"
  "--user-data-dir=$profileDirectory"
  "about:blank"
)
$chromeProcess = Start-Process `
  -FilePath $chromePath `
  -ArgumentList $chromeArguments `
  -WindowStyle Hidden `
  -PassThru

$webSocket = $null
$script:cdpId = 0
$browserErrors = [System.Collections.Generic.List[string]]::new()

function Get-PropertyValue {
  param($Object, [string]$Name)
  if ($null -eq $Object) {
    return $null
  }
  $property = $Object.PSObject.Properties[$Name]
  if ($null -eq $property) {
    return $null
  }
  return $property.Value
}

function Send-CdpRaw {
  param([string]$Json)
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($Json)
  $segment = [System.ArraySegment[byte]]::new($bytes)
  $webSocket.SendAsync(
    $segment,
    [System.Net.WebSockets.WebSocketMessageType]::Text,
    $true,
    [System.Threading.CancellationToken]::None
  ).GetAwaiter().GetResult() | Out-Null
}

function Receive-Cdp {
  $buffer = New-Object byte[] 65536
  $memory = [System.IO.MemoryStream]::new()
  try {
    do {
      $segment = [System.ArraySegment[byte]]::new($buffer)
      $result = $webSocket.ReceiveAsync(
        $segment,
        [System.Threading.CancellationToken]::None
      ).GetAwaiter().GetResult()
      if (
        $result.MessageType -eq
        [System.Net.WebSockets.WebSocketMessageType]::Close
      ) {
        throw "Chrome DevTools WebSocket closed unexpectedly."
      }
      $memory.Write($buffer, 0, $result.Count)
    } while (-not $result.EndOfMessage)
    return (
      [System.Text.Encoding]::UTF8.GetString($memory.ToArray()) |
        ConvertFrom-Json
    )
  } finally {
    $memory.Dispose()
  }
}

function Record-CdpEvent {
  param($Message)
  $method = [string](Get-PropertyValue -Object $Message -Name "method")
  if ($method -eq "Runtime.exceptionThrown") {
    $details = Get-PropertyValue `
      -Object (Get-PropertyValue -Object $Message -Name "params") `
      -Name "exceptionDetails"
    $exception = Get-PropertyValue -Object $details -Name "exception"
    $description = [string](
      Get-PropertyValue -Object $exception -Name "description"
    )
    $browserErrors.Add("Runtime exception: $description")
  } elseif ($method -eq "Log.entryAdded") {
    $entry = Get-PropertyValue `
      -Object (Get-PropertyValue -Object $Message -Name "params") `
      -Name "entry"
    if (
      [string](Get-PropertyValue -Object $entry -Name "level") -eq "error"
    ) {
      $text = [string](Get-PropertyValue -Object $entry -Name "text")
      $url = [string](Get-PropertyValue -Object $entry -Name "url")
      if (-not [string]::IsNullOrWhiteSpace($url)) {
        $text = "$text ($url)"
      }
      $browserErrors.Add($text)
    }
  }
}

function Invoke-Cdp {
  param([string]$Method, $Parameters = @{})
  $script:cdpId += 1
  $id = $script:cdpId
  $payload = [ordered]@{
    id = $id
    method = $Method
    params = $Parameters
  } | ConvertTo-Json -Depth 30 -Compress
  Send-CdpRaw -Json $payload
  while ($true) {
    $message = Receive-Cdp
    $messageId = Get-PropertyValue -Object $message -Name "id"
    if ($null -ne $messageId -and [int]$messageId -eq $id) {
      $error = Get-PropertyValue -Object $message -Name "error"
      if ($null -ne $error) {
        throw "CDP $Method failed: $(
          [string](Get-PropertyValue -Object $error -Name "message")
        )"
      }
      return (Get-PropertyValue -Object $message -Name "result")
    }
    Record-CdpEvent -Message $message
  }
}

function Invoke-Js {
  param([string]$Expression)
  $result = Invoke-Cdp `
    -Method "Runtime.evaluate" `
    -Parameters ([ordered]@{
      expression = $Expression
      returnByValue = $true
      awaitPromise = $true
      userGesture = $true
    })
  $exceptionDetails = Get-PropertyValue `
    -Object $result `
    -Name "exceptionDetails"
  if ($null -ne $exceptionDetails) {
    $exception = Get-PropertyValue -Object $exceptionDetails -Name "exception"
    throw "JavaScript failed: $(
      [string](Get-PropertyValue -Object $exception -Name "description")
    )"
  }
  return (
    Get-PropertyValue `
      -Object (Get-PropertyValue -Object $result -Name "result") `
      -Name "value"
  )
}

try {
  $deadline = (Get-Date).AddSeconds(12)
  $serverReady = $false
  while (-not $serverReady -and (Get-Date) -lt $deadline) {
    try {
      Invoke-WebRequest `
        -UseBasicParsing `
        -Uri "http://127.0.0.1:$ServerPort$testUrlPath" `
        -TimeoutSec 1 | Out-Null
      $serverReady = $true
    } catch {
      Start-Sleep -Milliseconds 150
    }
  }
  if (-not $serverReady) {
    throw "The test server did not start."
  }

  $deadline = (Get-Date).AddSeconds(15)
  $page = $null
  while ($null -eq $page -and (Get-Date) -lt $deadline) {
    try {
      $pagesResponse = Invoke-WebRequest `
        -UseBasicParsing `
        -Uri "http://127.0.0.1:$CdpPort/json" `
        -TimeoutSec 1
      $pages = ConvertFrom-Json -InputObject $pagesResponse.Content
      $page = @(
        $pages |
          Where-Object {
            $_.type -eq "page" -and
            -not [string]::IsNullOrWhiteSpace(
              [string]$_.webSocketDebuggerUrl
            )
          } |
          Select-Object -First 1
      )
    } catch {
    }
    if ($null -eq $page) {
      Start-Sleep -Milliseconds 150
    }
  }
  if ($null -eq $page) {
    throw "Chrome DevTools did not start in time."
  }

  $webSocket = [System.Net.WebSockets.ClientWebSocket]::new()
  $webSocket.ConnectAsync(
    [System.Uri]::new([string]$page.webSocketDebuggerUrl),
    [System.Threading.CancellationToken]::None
  ).GetAwaiter().GetResult() | Out-Null

  Invoke-Cdp -Method "Page.enable" | Out-Null
  Invoke-Cdp -Method "Runtime.enable" | Out-Null
  Invoke-Cdp -Method "Log.enable" | Out-Null
  Invoke-Cdp -Method "Page.navigate" -Parameters @{
    url = "http://127.0.0.1:$ServerPort$testUrlPath"
  } | Out-Null

  $deadline = (Get-Date).AddSeconds(35)
  $title = ""
  while ((Get-Date) -lt $deadline) {
    $title = [string](Invoke-Js -Expression "document.title")
    if ($title.StartsWith("PASS ") -or $title.StartsWith("FAIL ")) {
      break
    }
    Start-Sleep -Milliseconds 150
  }

  $resultText = [string](
    Invoke-Js -Expression "document.getElementById('result')?.textContent || ''"
  )
  if ($browserErrors.Count -gt 0) {
    throw "Browser errors: $($browserErrors -join ' | ')"
  }
  if (-not $title.StartsWith("PASS ")) {
    throw "Memory app browser tests failed: $resultText"
  }

  Write-Output $resultText
} finally {
  if ($null -ne $webSocket) {
    try {
      $webSocket.Dispose()
    } catch {
    }
  }
  foreach ($process in @($chromeProcess, $serverProcess)) {
    if ($null -ne $process -and -not $process.HasExited) {
      Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
    }
  }
}
