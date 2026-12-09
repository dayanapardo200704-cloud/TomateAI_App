param(
    [int]$StartPort = 8765,
    [switch]$NoOpen
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path

function Get-FreePort([int]$port) {
    for ($p = $port; $p -lt ($port + 40); $p++) {
        try {
            $tcp = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $p)
            $tcp.Start()
            $tcp.Stop()
            return $p
        } catch {
            continue
        }
    }
    throw "No se encontró un puerto libre entre $port y $($port + 39)."
}

$Port = Get-FreePort $StartPort
$Prefix = "http://127.0.0.1:$Port/"

$MimeTypes = @{
    ".html" = "text/html; charset=utf-8"
    ".css"  = "text/css; charset=utf-8"
    ".js"   = "application/javascript; charset=utf-8"
    ".mjs"  = "application/javascript; charset=utf-8"
    ".wasm" = "application/wasm"
    ".onnx" = "application/octet-stream"
    ".json" = "application/json; charset=utf-8"
    ".png"  = "image/png"
    ".jpg"  = "image/jpeg"
    ".jpeg" = "image/jpeg"
    ".svg"  = "image/svg+xml"
    ".ico"  = "image/x-icon"
    ".csv"  = "text/csv; charset=utf-8"
}

$Listener = New-Object System.Net.HttpListener
$Listener.Prefixes.Add($Prefix)
$Listener.Start()

$Url = "${Prefix}index.html"
Write-Host ""
Write-Host "=====================================================" -ForegroundColor Green
Write-Host "  TomateAI - Segmentacion y Mapa de Madurez (Grupo 4)" -ForegroundColor Green
Write-Host "=====================================================" -ForegroundColor Green
Write-Host "  Servidor local activo en: $Url"
Write-Host "  Carpeta autonoma: $RootDir"
Write-Host "  Mantenga esta ventana abierta mientras usa la app." -ForegroundColor Yellow
Write-Host "  Presione Ctrl + C o cierre esta ventana para salir." -ForegroundColor Yellow
Write-Host ""

# Abrir en Edge modo app si existe, sino navegador predeterminado
if (-not $NoOpen) {
    $EdgePaths = @(
        "$env:ProgramFiles (x86)\Microsoft\Edge\Application\msedge.exe",
        "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
    )
    $EdgeExe = $EdgePaths | Where-Object { Test-Path $_ } | Select-Object -First 1
    if ($EdgeExe) {
        Start-Process -FilePath $EdgeExe -ArgumentList "--app=$Url"
    } else {
        Start-Process $Url
    }
}

try {
    while ($Listener.IsListening) {
        $Context = $Listener.GetContext()
        $Req = $Context.Request
        $Res = $Context.Response

        try {
            $RelPath = [System.Uri]::UnescapeDataString($Req.Url.AbsolutePath.TrimStart('/'))
            if ([string]::IsNullOrWhiteSpace($RelPath)) { $RelPath = "index.html" }
            $SafeRel = $RelPath -replace '/', '\'
            $FilePath = [System.IO.Path]::GetFullPath((Join-Path $RootDir $SafeRel))

            if (-not $FilePath.StartsWith($RootDir, [System.StringComparison]::OrdinalIgnoreCase)) {
                $Res.StatusCode = 403
            } elseif (Test-Path $FilePath -PathType Leaf) {
                $Ext = [System.IO.Path]::GetExtension($FilePath).ToLowerInvariant()
                $ContentType = $MimeTypes[$Ext]
                if (-not $ContentType) { $ContentType = "application/octet-stream" }

                $Bytes = [System.IO.File]::ReadAllBytes($FilePath)
                $Res.StatusCode = 200
                $Res.ContentType = $ContentType
                $Res.ContentLength64 = $Bytes.Length
                $Res.AddHeader("Cache-Control", "no-cache")
                if ($Req.HttpMethod -ne "HEAD") {
                    $Res.OutputStream.Write($Bytes, 0, $Bytes.Length)
                }
            } else {
                $Res.StatusCode = 404
                if ($Req.HttpMethod -ne "HEAD") {
                    $Msg = [System.Text.Encoding]::UTF8.GetBytes("404 - No encontrado: $RelPath")
                    $Res.OutputStream.Write($Msg, 0, $Msg.Length)
                }
            }
        } catch {
            try { $Res.StatusCode = 500 } catch {}
        } finally {
            try { $Res.Close() } catch {}
        }
    }
} finally {
    if ($Listener.IsListening) { $Listener.Stop() }
    $Listener.Close()
}
