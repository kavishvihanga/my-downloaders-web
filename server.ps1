$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:8094/")
$listener.Start()
Write-Host "Server running at http://localhost:8094/" -ForegroundColor Green
Write-Host "API proxy: /api/* => back.asitha.top/api/*" -ForegroundColor Cyan
Write-Host "DL proxy: /download?url=... => fetches external URL" -ForegroundColor Cyan
Write-Host "Press Ctrl+C to stop" -ForegroundColor Yellow

$root = Split-Path -Parent $MyInvocation.MyCommand.Path

$mimeTypes = @{
    ".html" = "text/html"
    ".css"  = "text/css"
    ".js"   = "application/javascript"
    ".json" = "application/json"
    ".png"  = "image/png"
    ".jpg"  = "image/jpeg"
    ".svg"  = "image/svg+xml"
    ".ico"  = "image/x-icon"
}

while ($listener.IsListening) {
    $context = $listener.GetContext()
    $request = $context.Request
    $response = $context.Response
    $localPath = $request.Url.LocalPath

    # ── API Proxy ──────────────────────────────────────────────────────────────
    if ($localPath.StartsWith("/api/")) {
        $apiPath = $localPath.Substring(1)
        $targetUrl = "https://back.asitha.top/$apiPath$($request.Url.Query)"

        Write-Host "PROXY => $targetUrl"

        try {
            $webReq = [System.Net.WebRequest]::Create($targetUrl)
            $webReq.Method = "GET"
            $webReq.Headers.Add("Authorization", "Bearer 2d26fef217c82c6c4161d66a2ae711be77b404c5f333932e0d7e6b422add46df")
            $webReq.Accept = "application/json"
            $webReq.Timeout = 30000

            $webResp = $webReq.GetResponse()
            $stream = $webResp.GetResponseStream()
            $reader = New-Object System.IO.StreamReader($stream)
            $body = $reader.ReadToEnd()
            $reader.Close()
            $webResp.Close()

            $response.ContentType = "application/json"
            $response.Headers.Add("Access-Control-Allow-Origin", "*")
            $response.Headers.Add("Access-Control-Allow-Methods", "GET, OPTIONS")
            $response.Headers.Add("Access-Control-Allow-Headers", "*")
            $buffer = [System.Text.Encoding]::UTF8.GetBytes($body)
            $response.ContentLength64 = $buffer.Length
            $response.OutputStream.Write($buffer, 0, $buffer.Length)
            Write-Host "PROXY OK (200)"
        } catch {
            $response.StatusCode = 502
            $response.Headers.Add("Access-Control-Allow-Origin", "*")
            $errMsg = "{""error"":""Proxy error: $($_.Exception.Message)""}"
            $buffer = [System.Text.Encoding]::UTF8.GetBytes($errMsg)
            $response.ContentLength64 = $buffer.Length
            $response.OutputStream.Write($buffer, 0, $buffer.Length)
            Write-Host "PROXY ERROR => $($_.Exception.Message)" -ForegroundColor Red
        }
        $response.OutputStream.Close()
        continue
    }

    # ── Download Proxy ──────────────────────────────────────────────────────────
    if ($localPath -eq "/download") {
        $dlUrl = $request.QueryString["url"]
        if (-not $dlUrl) {
            $response.StatusCode = 400
            $response.Headers.Add("Access-Control-Allow-Origin", "*")
            $errMsg = "{error:""Missing url parameter""}"
            $buffer = [System.Text.Encoding]::UTF8.GetBytes($errMsg)
            $response.ContentLength64 = $buffer.Length
            $response.OutputStream.Write($buffer, 0, $buffer.Length)
            $response.OutputStream.Close()
            continue
        }

        Write-Host "DL PROXY => $dlUrl"

        try {
            # Use TLS 1.2 for compatibility
            [System.Net.ServicePointManager]::SecurityProtocol = [System.Net.SecurityProtocolType]::Tls12

            $webReq = [System.Net.HttpWebRequest]::Create($dlUrl)
            $webReq.Method = "GET"
            $webReq.Timeout = 120000
            $webReq.AllowAutoRedirect = $true
            $webReq.MaximumAutomaticRedirections = 10
            $webReq.UserAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
            $webReq.Accept = "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8"
            $webReq.Headers.Add("Accept-Language", "en-US,en;q=0.5")

            $webResp = $webReq.GetResponse()
            $respStream = $webResp.GetResponseStream()

            $response.ContentType = $webResp.ContentType
            $response.Headers.Add("Access-Control-Allow-Origin", "*")
            $response.Headers.Add("Access-Control-Expose-Headers", "Content-Length")
            if ($webResp.ContentLength -gt 0) {
                $response.ContentLength64 = $webResp.ContentLength
            }
            $response.SendChunked = $true

            $buf = New-Object byte[] 65536
            while (($read = $respStream.Read($buf, 0, $buf.Length)) -gt 0) {
                $response.OutputStream.Write($buf, 0, $read)
                $response.OutputStream.Flush()
            }
            $respStream.Close()
            $webResp.Close()
            Write-Host "DL PROXY OK"
        } catch {
            $response.StatusCode = 502
            $response.Headers.Add("Access-Control-Allow-Origin", "*")
            $errMsg = "{error:""DL proxy error: $($_.Exception.Message)""}"
            $buffer = [System.Text.Encoding]::UTF8.GetBytes($errMsg)
            $response.ContentLength64 = $buffer.Length
            $response.OutputStream.Write($buffer, 0, $buffer.Length)
            Write-Host "DL PROXY ERROR => $($_.Exception.Message)" -ForegroundColor Red
        }
        $response.OutputStream.Close()
        continue
    }

    # ── Static files ───────────────────────────────────────────────────────────
    if ($localPath -eq "/") { $localPath = "/index.html" }
    $filePath = Join-Path $root ($localPath.TrimStart("/"))

    if (Test-Path $filePath -PathType Leaf) {
        $ext = [System.IO.Path]::GetExtension($filePath)
        $mime = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { "application/octet-stream" }
        $response.ContentType = $mime
        $response.Headers.Add("Cache-Control", "no-cache")
        $buffer = [System.IO.File]::ReadAllBytes($filePath)
        $response.ContentLength64 = $buffer.Length
        $response.OutputStream.Write($buffer, 0, $buffer.Length)
    } else {
        $response.StatusCode = 404
        $msg = "Not Found"
        $buffer = [System.Text.Encoding]::UTF8.GetBytes($msg)
        $response.OutputStream.Write($buffer, 0, $buffer.Length)
    }
    $response.OutputStream.Close()
    Write-Host "$($request.HttpMethod) $($request.Url.LocalPath) => $($response.StatusCode)"
}
