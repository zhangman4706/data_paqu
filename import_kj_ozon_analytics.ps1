param(
    [string]$SqlFile = ".\ozon_category_tables\import_kj_ozon_analytics.sql",
    [string]$HostName = "rm-bp1j0g7ic03vucai5.mysql.rds.aliyuncs.com",
    [int]$Port = 3306,
    [string]$Database = "umlinks",
    [string]$UserName = $env:MYSQL_USER,
    [string]$Password = $env:MYSQL_PWD
)

if (-not (Test-Path -LiteralPath $SqlFile)) {
    throw "SQL file not found: $SqlFile"
}

if (-not $UserName) {
    throw "Missing database user. Set `$env:MYSQL_USER first."
}

if (-not $Password) {
    throw "Missing database password. Set `$env:MYSQL_PWD first."
}

$mysql = (Get-Command mysql.exe -ErrorAction SilentlyContinue)
if (-not $mysql) {
    throw "mysql.exe not found in PATH. Install MySQL client or provide a machine that has it."
}

& $mysql.Source `
    --host=$HostName `
    --port=$Port `
    --user=$UserName `
    --password=$Password `
    --default-character-set=utf8mb4 `
    --database=$Database `
    --show-warnings `
    --binary-mode `
    --execute="source $((Resolve-Path -LiteralPath $SqlFile).Path.Replace('\', '/'))"
