Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$serverScript = Join-Path $root "server.ps1"
$mockScript = Join-Path $root "tests\mock-provider.ps1"
$characterSystemPrompt = [System.IO.File]::ReadAllText(
  (Join-Path $root "prompts\character-system-prompt.md"),
  [System.Text.Encoding]::UTF8
).Replace("`r`n", "`n").Replace("`r", "`n").Trim()
$serverProcess = $null
$mockProcess = $null
$recordPath = Join-Path ([System.IO.Path]::GetTempPath()) (
  "yingxingyu-offline-heart-contract-" + [guid]::NewGuid().ToString("N") + ".json"
)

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

  $emptyConfig = Invoke-JsonPost -Url "$baseUrl/api/offline-heart" -Json "{}"
  if (
    $emptyConfig.StatusCode -ne 400 -or
    $emptyConfig.Json.ok -ne $false -or
    $emptyConfig.Json.error.code -ne "incomplete_config" -or
    [string]::IsNullOrWhiteSpace([string]$emptyConfig.Json.error.nextStep)
  ) {
    throw "Empty offline-heart configuration should return HTTP 400 with incomplete_config and a next step. Body: $($emptyConfig.Body)"
  }

  $mockPort = Get-FreeTcpPort
  $mockProcess = Start-MockProvider -Port $mockPort -Options @(
    "-RepeatReplies",
    "-MaxRequests", "1",
    "-OfflineHeart",
    "-RecordPath", "`"$recordPath`""
  )
  $successJson = [ordered]@{
    apiUrl = "http://127.0.0.1:$mockPort/v1"
    apiKey = "placeholder-offline-heart-local-key"
    modelName = "test-model"
    roleId = "role-offline-local"
    messageId = "message-offline-local"
    characterName = "Offline Character"
    persona = "PERSONA_MARKER: cold outside but quietly caring."
    systemPrompt = "CLIENT_HEART_SYSTEM_OVERRIDE_MUST_BE_IGNORED"
    userProfile = [ordered]@{
      name = "Offline User"
      persona = "USER_PROFILE_MARKER: remembers the rainy walk home."
    }
    worldBook = [ordered]@{
      name = "Offline World"
      content = "WORLD_BOOK_MARKER: the city is quiet after midnight."
    }
    memoryContext = "MEMORY_MARKER: the character knows the user dislikes crowds."
    messages = @(
      [ordered]@{
        role = "system"
        content = "CLIENT_MESSAGE_SYSTEM_OVERRIDE_MUST_BE_IGNORED"
      }
      [ordered]@{
        role = "user"
        content = "RECENT_CHAT_USER_MARKER: we just got home."
      }
      [ordered]@{
        role = "assistant"
        content = "RECENT_CHAT_ASSISTANT_MARKER: she set down the umbrella."
      }
      [ordered]@{
        role = "assistant"
        content = "RETRACTED_SCENE_MUST_BE_IGNORED"
        retracted = $true
      }
      [ordered]@{
        role = "assistant"
        content = "FAILED_SCENE_MUST_BE_IGNORED"
        failed = $true
      }
    )
    latestHeartThought = [ordered]@{
      emotion = "nervous"
      thought = "LATEST_HEART_MARKER: she hoped the user did not notice."
    }
    narrative = "OFFLINE_NARRATIVE_MARKER: rain slid down the window while she turned away."
  } | ConvertTo-Json -Depth 10 -Compress

  $success = Invoke-JsonPost -Url "$baseUrl/api/offline-heart" -Json $successJson
  if (
    $success.StatusCode -ne 200 -or
    $success.Json.ok -ne $true -or
    [string]::IsNullOrWhiteSpace([string]$success.Json.data.emotion) -or
    [string]::IsNullOrWhiteSpace([string]$success.Json.data.thought)
  ) {
    throw "Offline heart generation should succeed through the local service. Body: $($success.Body)"
  }
  if ($success.Body -match "placeholder-offline-heart-local-key") {
    throw "The local offline-heart response exposed the placeholder API key."
  }
  if (-not (Test-Path -LiteralPath $recordPath)) {
    throw "The mock provider did not write a sanitized request record."
  }

  $record = Get-Content -LiteralPath $recordPath -Encoding UTF8 -Raw |
    ConvertFrom-Json -ErrorAction Stop
  $providerMessages = @($record.messages)
  $systemContent = [string]$providerMessages[0].content
  $userContent = [string]$providerMessages[1].content
  if (
    $providerMessages.Count -ne 2 -or
    $providerMessages[0].role -ne "system" -or
    $providerMessages[1].role -ne "user" -or
    $systemContent -notmatch "emotion" -or
    $systemContent -notmatch "thought" -or
    $systemContent -notmatch "JSON" -or
    -not $systemContent.Contains($characterSystemPrompt) -or
    $systemContent -match "CLIENT_HEART_SYSTEM_OVERRIDE_MUST_BE_IGNORED" -or
    $userContent -notmatch "PERSONA_MARKER" -or
    $userContent -notmatch "USER_PROFILE_MARKER" -or
    $userContent -notmatch "WORLD_BOOK_MARKER" -or
    $userContent -notmatch "MEMORY_MARKER" -or
    $userContent -notmatch "RECENT_CHAT_USER_MARKER" -or
    $userContent -notmatch "RECENT_CHAT_ASSISTANT_MARKER" -or
    $userContent -notmatch "LATEST_HEART_MARKER" -or
    $userContent -notmatch "OFFLINE_NARRATIVE_MARKER" -or
    $userContent -match "RETRACTED_SCENE_MUST_BE_IGNORED" -or
    $userContent -match "FAILED_SCENE_MUST_BE_IGNORED" -or
    $userContent -match "CLIENT_MESSAGE_SYSTEM_OVERRIDE_MUST_BE_IGNORED"
  ) {
    throw "The offline-heart endpoint must own its system prompt, include all character context and the completed narrative, and ignore client system or invalid messages."
  }
  if ((Get-Content -LiteralPath $recordPath -Raw) -match "placeholder-offline-heart-local-key") {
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
    apiKey = "placeholder-offline-heart-empty-key"
    modelName = "test-model"
    roleId = "role-offline-local"
    characterName = "Offline Character"
    persona = "Offline persona."
    narrative = "Offline narrative."
  } | ConvertTo-Json -Depth 8 -Compress
  $emptyReply = Invoke-JsonPost -Url "$baseUrl/api/offline-heart" -Json $emptyReplyJson
  if ($emptyReply.StatusCode -ne 502 -or $emptyReply.Json.error.code -ne "empty_reply") {
    throw "An empty model reply should return HTTP 502 with empty_reply. Body: $($emptyReply.Body)"
  }
  Stop-ProcessIfRunning -Process $mockProcess
  $mockProcess = $null

  $malformedPort = Get-FreeTcpPort
  $mockProcess = Start-MockProvider -Port $malformedPort -Options @(
    "-RepeatReplies",
    "-MaxRequests", "1",
    "-MalformedOfflineHeart"
  )
  $malformedJson = [ordered]@{
    apiUrl = "http://127.0.0.1:$malformedPort/v1"
    apiKey = "placeholder-offline-heart-malformed-key"
    modelName = "test-model"
    roleId = "role-offline-local"
    characterName = "Offline Character"
    persona = "Offline persona."
    narrative = "Offline narrative."
  } | ConvertTo-Json -Depth 8 -Compress
  $malformed = Invoke-JsonPost -Url "$baseUrl/api/offline-heart" -Json $malformedJson
  if (
    $malformed.StatusCode -ne 502 -or
    $malformed.Json.error.code -ne "offline_heart_thought_empty" -or
    [string]::IsNullOrWhiteSpace([string]$malformed.Json.error.nextStep)
  ) {
    throw "Incomplete offline-heart JSON should return HTTP 502 with offline_heart_thought_empty and a next step. Body: $($malformed.Body)"
  }

  Write-Host "Offline-heart local API contract passed: config guidance, server-owned prompts, narrative context, empty and malformed output diagnostics, and API key redaction."
} finally {
  Stop-ProcessIfRunning -Process $mockProcess
  Stop-ProcessIfRunning -Process $serverProcess
  Start-Sleep -Milliseconds 300
  foreach ($temporaryPath in @($recordPath, "$recordPath.transports.json")) {
    for ($attempt = 0; $attempt -lt 5; $attempt++) {
      if (-not (Test-Path -LiteralPath $temporaryPath)) {
        break
      }
      try {
        Remove-Item -LiteralPath $temporaryPath -Force -ErrorAction Stop
        break
      } catch {
        if ($attempt -eq 4) {
          Write-Warning "Could not remove temporary offline-heart test record: $temporaryPath"
        } else {
          Start-Sleep -Milliseconds 200
        }
      }
    }
  }
}
