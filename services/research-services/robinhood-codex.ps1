# Load the project MCP settings explicitly for CLI commands such as "mcp login".
$projectConfig = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot '.codex/config.toml')
$settings = @()
$inResearchServer = $false
foreach ($line in ($projectConfig -split '\r?\n')) {
    if ($line.StartsWith('[')) {
        $inResearchServer = $line.Trim() -eq '[mcp_servers.robinhood_research]'
    } elseif ($inResearchServer -and $line -match '^(url|enabled_tools)\s*=\s*(.+)$') {
        $settings += '-c', "mcp_servers.robinhood_research.$($Matches[1])=$($Matches[2])"
    }
}
if ($settings.Count -ne 4) { throw 'Expected a Robinhood URL and enabled tool list.' }
& codex @settings @args
exit $LASTEXITCODE
