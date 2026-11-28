Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$serverScript = Join-Path $root "server.ps1"
$mockScript = Join-Path $root "tests\mock-provider.ps1"
$serverProcess = $null
$mockProcess = $null
$recordPath = Join-Path ([System.IO.Path]::GetTempPath()) ("yingxingyu-memory-contract-" + [guid]::NewGuid().ToString("N") + ".json")

function Get-FreeTcpPort {
  $probe = [System.Net.Sockets.TcpListener]::new(
    [System.Net.IPAddress]::Loopback,
    0
  )
  $probe.Start()
  try {
    return ([System.Net.IPEndPoint]$probe.LocalEndpoint).Port
  } finally {
    $probe.Stop()
  }
}

function Wait-ForTcpPort {
  param(
    [int]$Port,
    [int]$TimeoutMilliseconds = 10000
  )

  $watch = [System.Diagnostics.Stopwatch]::StartNew()
  while ($watch.ElapsedMilliseconds -lt $TimeoutMilliseconds) {
    $client = [System.Net.Sockets.TcpClient]::new()
    try {
      $task = $client.ConnectAsync("127.0.0.1", $Port)
      if ($task.Wait(250) -and $client.Connected) {
        return $true
      }
    } catch {
    } finally {
      $client.Dispose()
    }
    Start-Sleep -Milliseconds 80
  }
  return $false
}

function Invoke-JsonPost {
  param(
    [string]$Url,
    [string]$Json
  )

  $bodyBytes = [System.Text.Encoding]::UTF8.GetBytes($Json)
  $request = [System.Net.HttpWebRequest]::Create($Url)
  $request.Method = "POST"
  $request.ContentType = "application/json; charset=utf-8"
  $request.ContentLength = $bodyBytes.Length
  $request.Timeout = 12000
  $request.ReadWriteTimeout = 12000

  $requestStream = $request.GetRequestStream()
  try {
    $requestStream.Write($bodyBytes, 0, $bodyBytes.Length)
  } finally {
    $requestStream.Dispose()
  }

  $response = $null
  try {
    $response = $request.GetResponse()
  } catch [System.Net.WebException] {
    $response = $_.Exception.Response
  }
  if ($null -eq $response) {
    throw "No HTTP response was received from $Url."
  }

  $statusCode = [int]$response.StatusCode
  $reader = [System.IO.StreamReader]::new(
    $response.GetResponseStream(),
    [System.Text.Encoding]::UTF8
  )
  try {
    $body = $reader.ReadToEnd()
  } finally {
    $reader.Dispose()
    $response.Dispose()
  }
  return [pscustomobject]@{
    StatusCode = $statusCode
    Body = $body
    Json = $body | ConvertFrom-Json -ErrorAction Stop
  }
}

function Start-MockProvider {
  param(
    [int]$Port,
    [string[]]$Options
  )

  $arguments = @(
    "-NoProfile",
    "-ExecutionPolicy", "Bypass",
    "-File", "`"$mockScript`"",
    "-Port", [string]$Port,
    "-ListenAddress", "127.0.0.1"
  ) + $Options
  $process = Start-Process `
    -FilePath "powershell.exe" `
    -ArgumentList $arguments `
    -WorkingDirectory $root `
    -WindowStyle Hidden `
    -PassThru
  if (-not (Wait-ForTcpPort -Port $Port)) {
    throw "The mock provider did not start on port $Port."
  }
  return $process
}

function Stop-ProcessIfRunning {
  param($Process)
  if ($null -ne $Process -and -not $Process.HasExited) {
    Stop-Process -Id $Process.Id -Force -ErrorAction SilentlyContinue
    $Process.WaitForExit(3000) | Out-Null
  }
  if ($null -ne $Process) {
    $Process.Dispose()
  }
}

try {
  $serverPort = Get-FreeTcpPort
  $serverProcess = Start-Process `
    -FilePath "powershell.exe" `
    -ArgumentList @(
      "-NoProfile",
      "-ExecutionPolicy", "Bypass",
      "-File", "`"$serverScript`"",
      "-Port", [string]$serverPort,
      "-LocalOnly"
    ) `
    -WorkingDirectory $root `
    -WindowStyle Hidden `
    -PassThru
  if (-not (Wait-ForTcpPort -Port $serverPort)) {
    throw "The local API service did not start."
  }
  $baseUrl = "http://127.0.0.1:$serverPort"

  $emptyConfig = Invoke-JsonPost -Url "$baseUrl/api/memory" -Json "{}"
  if (
    $emptyConfig.StatusCode -ne 400 -or
    $emptyConfig.Json.ok -ne $false -or
    $emptyConfig.Json.error.code -ne "incomplete_config" -or
    [string]::IsNullOrWhiteSpace([string]$emptyConfig.Json.error.nextStep)
  ) {
    throw "Empty memory configuration should return HTTP 400 with incomplete_config and a next step. Body: $($emptyConfig.Body)"
  }

  $mockPort = Get-FreeTcpPort
  $mockProcess = Start-MockProvider -Port $mockPort -Options @(
    "-RepeatReplies",
    "-MaxRequests", "1",
    "-MemorySummary",
    "-RecordPath", "`"$recordPath`""
  )
  $successJson = [ordered]@{
    apiUrl = "http://127.0.0.1:$mockPort/v1"
    apiKey = "placeholder-memory-local-key"
    modelName = "test-model"
    roleId = "role-local"
    type = "short"
    systemPrompt = "CLIENT_TOP_LEVEL_OVERRIDE_MUST_BE_IGNORED"
    messages = @(
      [ordered]@{
        role = "system"
        content = "CLIENT_SYSTEM_MUST_BE_IGNORED"
      }
      [ordered]@{
        role = "user"
        content = "我今天想去散步。"
      }
      [ordered]@{
        role = "assistant"
        content = "晚饭后一起走。"
      }
    )
    existingMemories = @(
      [ordered]@{
        type = "short"
        title = "偏好"
        summary = "用户不喜欢拥挤的地方。"
      }
    )
  } | ConvertTo-Json -Depth 8 -Compress

  $success = Invoke-JsonPost -Url "$baseUrl/api/memory" -Json $successJson
  if (
    $success.StatusCode -ne 200 -or
    $success.Json.ok -ne $true -or
    $success.Json.data.title -ne "测试记忆" -or
    $success.Json.data.summary -ne "用户喜欢散步，晚上一起聊天。"
  ) {
    throw "Memory summary should succeed through the local service. Body: $($success.Body)"
  }
  if ($success.Body -match "placeholder-memory-local-key") {
    throw "The local memory response exposed the placeholder API key."
  }
  if (-not (Test-Path -LiteralPath $recordPath)) {
    throw "The mock provider did not write a sanitized request record."
  }
  $record = Get-Content -LiteralPath $recordPath -Encoding UTF8 -Raw |
    ConvertFrom-Json -ErrorAction Stop
  $providerMessages = @($record.messages)
  if (
    $providerMessages.Count -ne 2 -or
    $providerMessages[0].role -ne "system" -or
    $providerMessages[0].content -notmatch "记忆整理器" -or
    $providerMessages[1].content -notmatch "我今天想去散步。" -or
    $providerMessages[1].content -notmatch "用户不喜欢拥挤的地方。" -or
    ($providerMessages[0].content + $providerMessages[1].content) -match "CLIENT_SYSTEM_MUST_BE_IGNORED" -or
    ($providerMessages[0].content + $providerMessages[1].content) -match "CLIENT_TOP_LEVEL_OVERRIDE_MUST_BE_IGNORED"
  ) {
    throw "The local memory endpoint must use a server-owned system prompt and ignore client system overrides."
  }
  if ((Get-Content -LiteralPath $recordPath -Raw) -match "placeholder-memory-local-key") {
    throw "The local provider record exposed the placeholder API key."
  }
  Stop-ProcessIfRunning -Process $mockProcess
  $mockProcess = $null

  $emptyPort = Get-FreeTcpPort
  $mockProcess = Start-MockProvider -Port $emptyPort -Options @(
    "-RepeatReplies",
    "-MaxRequests", "1",
    "-EmptyTextReply"
  )
  $emptyReplyJson = [ordered]@{
    apiUrl = "http://127.0.0.1:$emptyPort/v1"
    apiKey = "placeholder-memory-empty-key"
    modelName = "test-model"
    roleId = "role-local"
    type = "short"
    messages = @(
      [ordered]@{
        role = "user"
        content = "你好"
      }
    )
  } | ConvertTo-Json -Depth 8 -Compress
  $emptyReply = Invoke-JsonPost -Url "$baseUrl/api/memory" -Json $emptyReplyJson
  if ($emptyReply.StatusCode -ne 502 -or $emptyReply.Json.error.code -ne "empty_reply") {
    throw "Empty model output should return HTTP 502 with empty_reply. Body: $($emptyReply.Body)"
  }
  Stop-ProcessIfRunning -Process $mockProcess
  $mockProcess = $null

  $malformedPort = Get-FreeTcpPort
  $mockProcess = Start-MockProvider -Port $malformedPort -Options @(
    "-RepeatReplies",
    "-MaxRequests", "1",
    "-MalformedSummary"
  )
  $malformedJson = [ordered]@{
    apiUrl = "http://127.0.0.1:$malformedPort/v1"
    apiKey = "placeholder-memory-malformed-key"
    modelName = "test-model"
    roleId = "role-local"
    type = "long"
    messages = @(
      [ordered]@{
        role = "assistant"
        content = "长期材料"
      }
    )
  } | ConvertTo-Json -Depth 8 -Compress
  $malformed = Invoke-JsonPost -Url "$baseUrl/api/memory" -Json $malformedJson
  if (
    $malformed.StatusCode -ne 502 -or
    $malformed.Json.error.code -ne "memory_summary_invalid" -or
    [string]::IsNullOrWhiteSpace([string]$malformed.Json.error.nextStep)
  ) {
    throw "Malformed memory JSON should return HTTP 502 with memory_summary_invalid. Body: $($malformed.Body)"
  }

  Write-Host "Memory local API contract passed: incomplete config guidance, role-isolated server prompt ownership, summary success, empty and malformed model output diagnostics, and API key redaction."
} finally {
  Stop-ProcessIfRunning -Process $mockProcess
  Stop-ProcessIfRunning -Process $serverProcess
  if (Test-Path -LiteralPath $recordPath) {
    try {
      Remove-Item -LiteralPath $recordPath -Force -ErrorAction Stop
    } catch {
      Write-Warning "Could not remove temporary memory test record: $recordPath"
    }
  }
  $transportRecordPath = "$recordPath.transports.json"
  if (Test-Path -LiteralPath $transportRecordPath) {
    try {
      Remove-Item -LiteralPath $transportRecordPath -Force -ErrorAction Stop
    } catch {
      Write-Warning "Could not remove temporary transport test record: $transportRecordPath"
    }
  }
}
