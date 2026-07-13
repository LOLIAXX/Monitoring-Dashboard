$baseUrl = 'http://localhost:3000/api/dashboards/db'
$headers = @{
    "Content-Type" = "application/json"
    "Accept" = "application/json"
}
$auth = [System.Convert]::ToBase64String([System.Text.Encoding]::ASCII.GetBytes("admin:admin"))
$headers.Add("Authorization", "Basic $auth")

function Upload-Dashboard {
    param([string]$Path)
    Write-Host "Uploading $Path..."
    $dashboardJson = Get-Content -Path $Path -Raw
    $dashObj = $dashboardJson | ConvertFrom-Json
    $payload = @{
        dashboard = $dashObj
        overwrite = $true
    }

    $payloadJson = $payload | ConvertTo-Json -Depth 10 -Compress
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($payloadJson)

    try {
        $response = Invoke-RestMethod -Uri $baseUrl -Method Post -Headers $headers -Body $bytes
        Write-Host "Success: $($response.uid)"
    } catch {
        Write-Host "Error uploading $Path : $_"
        if ($_.ErrorDetails) {
            Write-Host $_.ErrorDetails.Message
        }
    }
}

Upload-Dashboard -Path "grafana_exports\factory-overview.json"
Upload-Dashboard -Path "grafana_exports\production-site.json"
