# This acceptance test installs and uninstalls an actual NSIS build as the runner user.
# Never run it against a workstation's current user profile.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if (!$IsWindows -or $env:GITHUB_ACTIONS -ne 'true' -or
    $env:GITHUB_EVENT_NAME -ne 'workflow_dispatch' -or $env:SECOND_MOON_RUNNER_KIND -ne 'github-hosted') {
    throw 'Requires a manually dispatched GitHub-hosted Windows runner.'
}

$installers = @(Get-ChildItem -File 'src-tauri/target/debug/bundle/nsis/*-setup.exe')
if ($installers.Count -ne 1) { throw 'Expected exactly one NSIS installer.' }
$installer = $installers[0].FullName
$verifyRuntime = (Resolve-Path 'scripts/verify-desktop-runtime.mjs').Path
$setupNode = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$pwsh = Join-Path $PSHOME 'pwsh.exe'
$cmd = Join-Path $env:SystemRoot 'System32\cmd.exe'
$scratch = Join-Path $env:RUNNER_TEMP ('secondmoon-' + [guid]::NewGuid().ToString('N'))
$destination = Join-Path $scratch '科研 软件 安装'
$cliDir = Join-Path $destination 'cli'
$launcher = Join-Path $cliDir 'secondmoon.exe'
$node = Join-Path $destination 'research-node.exe'
$runtime = Join-Path $destination 'runtime'
$uninstaller = Join-Path $destination 'uninstall.exe'
$offlineProfile = Join-Path $scratch 'no profile for offline commands'
$originalMachinePath = [Environment]::GetEnvironmentVariable('Path', 'Machine')
$envKey = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Environment')
$rawValue = [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames
$wasPresent = $envKey.GetValueNames() -contains 'Path'
$oldPath = $envKey.GetValue('Path', $null, $rawValue)
$oldKind = if ($wasPresent) { $envKey.GetValueKind('Path') }
           else { [Microsoft.Win32.RegistryValueKind]::ExpandString }

function RawUserPath { return [string]$envKey.GetValue('Path', '', $rawValue) }
function WithEntry([string]$value, [string]$entry) {
    if ($value.Length) { return "$value;$entry" }
    return $entry
}
function FreshPath {
    $system = [Environment]::GetEnvironmentVariable('Path', 'Machine')
    return [Environment]::ExpandEnvironmentVariables("$system;$(RawUserPath)")
}
function MarkerExists {
    $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Software\Sihuangtech\SecondMoon\OwnedCliPaths')
    if (!$key) { return $false }
    try { return $key.GetValueNames() -contains $cliDir } finally { $key.Dispose() }
}
function Install {
    # NSIS requires /D= to be last, with no surrounding quotes even for spaces or non-ASCII text.
    $p = Start-Process -FilePath $installer -ArgumentList "/S /D=$destination" -Wait -PassThru
    if ($p.ExitCode -ne 0) { throw "NSIS install failed: $($p.ExitCode)" }
    foreach ($file in @($node, $launcher, (Join-Path $runtime 'scripts/second-moon.mjs'), $uninstaller)) {
        if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "Missing installed file: $file" }
    }
}
function Uninstall {
    $p = Start-Process -FilePath $uninstaller -ArgumentList '/S' -Wait -PassThru
    if ($p.ExitCode -ne 0) { throw "NSIS uninstall failed: $($p.ExitCode)" }
    for ($i = 0; $i -lt 50 -and (Test-Path -LiteralPath $launcher); $i++) { Start-Sleep -Milliseconds 200 }
    if (Test-Path -LiteralPath $launcher) { throw 'Uninstall left the installed CLI executable behind.' }
}
function Probe([string]$exe, [string[]]$argv, [string]$path, [bool]$ok = $true) {
    # The build step used setup-node. Children must see only the supplied PATH, not inherited CI tools.
    $start = [Diagnostics.ProcessStartInfo]::new($exe)
    $start.UseShellExecute = $false
    $start.RedirectStandardOutput = $true
    $start.RedirectStandardError = $true
    $start.WorkingDirectory = $scratch
    foreach ($argument in $argv) { $start.ArgumentList.Add($argument) }
    $start.Environment['Path'] = $path
    $start.Environment['SECOND_MOON_CLI_HOME'] = $offlineProfile
    $start.Environment['SECOND_MOON_EXPECTED_EXE'] = $launcher
    $start.Environment['SECOND_MOON_URL'] = 'http://127.0.0.1:1'
    foreach ($name in @('AGENTIC_TOKEN','VITE_AGENTIC_TOKEN','SECOND_MOON_KEY','NODE_OPTIONS')) {
        [void]$start.Environment.Remove($name)
    }
    $process = [Diagnostics.Process]::Start($start)
    try {
        $stdout = $process.StandardOutput.ReadToEndAsync()
        $stderr = $process.StandardError.ReadToEndAsync()
        if (!$process.WaitForExit(30000)) {
            $process.Kill($true)
            throw 'Command timed out; offline commands must not contact the service or ask for credentials.'
        }
        $out = $stdout.GetAwaiter().GetResult()
        $err = $stderr.GetAwaiter().GetResult()
        if (($process.ExitCode -eq 0) -ne $ok) { throw "Unexpected exit $($process.ExitCode): $out $err" }
        return $out + $err
    } finally { $process.Dispose() }
}
function ExpectStages([string]$output) {
    foreach ($stage in @('direction','literature','plan','experiment','draft','final')) {
        if ($output -notmatch "(?m)^$stage\s") { throw "Missing offline stage: $stage" }
    }
}
function ShellResult([string]$command, [string]$path, [bool]$ok = $true) {
    return Probe $pwsh @('-NoLogo','-NoProfile','-NonInteractive','-Command', $command) $path $ok
}

$before = Join-Path $scratch 'unrelated tool already on PATH'
$later = Join-Path $scratch 'unrelated tool added after installation'
try {
    [void](New-Item -ItemType Directory -Path $before, $later -Force)
    $baseline = WithEntry ([string]$oldPath) $before
    $envKey.SetValue('Path', $baseline, $oldKind)
    Install
    if (!(MarkerExists) -or (@((RawUserPath) -split ';' | Where-Object { $_ -ieq $cliDir }).Count -ne 1)) {
        throw 'Setup did not register precisely one owned, per-user CLI folder.'
    }
    if ($envKey.GetValueKind('Path') -ne $oldKind) { throw 'Setup changed the registry PATH value type.' }
    $fresh = FreshPath
    [void](ShellResult 'if ((Get-Command secondmoon -CommandType Application).Source -ine $env:SECOND_MOON_EXPECTED_EXE) {exit 1}; exit 0' $fresh)
    if ([Environment]::GetEnvironmentVariable('Path', 'Machine') -cne $originalMachinePath) { throw 'Setup changed machine PATH.' }
    $help = ShellResult 'secondmoon --help; exit $LASTEXITCODE' $fresh
    if ($help -notmatch 'secondmoon') { throw 'Installed PowerShell help output missing.' }
    ExpectStages (Probe $cmd @('/d','/c','secondmoon stages') $fresh)

    # A missing PATH node.exe must not break the CLI. A missing *bundled* Node must fail even when
    # setup-node's genuine, functional node.exe is available. Never modify the runner's global Node.
    $minimal = "$cliDir;$env:SystemRoot\System32;$env:SystemRoot"
    [void](ShellResult 'if (Get-Command node.exe -ErrorAction SilentlyContinue) {exit 1}; exit 0' $minimal)
    ExpectStages (ShellResult 'secondmoon stages; exit $LASTEXITCODE' $minimal)
    $withNode = "$minimal;$(Split-Path $setupNode)"
    $version = ShellResult 'node.exe --version; exit $LASTEXITCODE' $withNode
    if ($version -notmatch 'v\d+\.') { throw 'Global Node fallback fixture is invalid.' }
    [IO.File]::Move($node, "$node.test-disabled")
    try {
        $failure = Probe $cmd @('/d','/c','secondmoon stages') $withNode $false
        if ($failure -notmatch 'bundled Node') { throw 'Missing-runtime failure came from the wrong executable.' }
    } finally { [IO.File]::Move("$node.test-disabled", $node) }
    if (Test-Path -LiteralPath $offlineProfile) { throw 'Offline command unexpectedly opened a profile.' }
    # Keep the original health/handshake test for the actually installed sidecar.
    & $setupNode $verifyRuntime $node $runtime
    if ($LASTEXITCODE -ne 0) { throw 'Packaged sidecar smoke test failed.' }

    $envKey.SetValue('Path', (WithEntry (RawUserPath) $later), $oldKind)
    Uninstall
    $expected = WithEntry $baseline $later
    if ((RawUserPath) -cne $expected -or (MarkerExists)) { throw 'Uninstall changed unrelated PATH data or left a marker.' }
    [void](ShellResult 'if (Get-Command secondmoon -ErrorAction SilentlyContinue) {exit 1}; exit 0' (FreshPath))

    # A separately managed PATH entry is not ours: a second install/uninstall must leave it untouched.
    $preexisting = WithEntry $expected $cliDir
    $envKey.SetValue('Path', $preexisting, $oldKind)
    Install
    if ((RawUserPath) -cne $preexisting -or (MarkerExists)) { throw 'Setup claimed an existing PATH entry.' }
    Uninstall
    if ((RawUserPath) -cne $preexisting -or (MarkerExists)) { throw 'Uninstall removed a preexisting PATH entry.' }
    if ([Environment]::GetEnvironmentVariable('Path', 'Machine') -cne $originalMachinePath) { throw 'Uninstall changed machine PATH.' }
    Write-Host 'Verified short command in PowerShell and cmd, bundled Node, offline stages, and isolated PATH cleanup.'
} finally {
    try {
        if ((Test-Path -LiteralPath $uninstaller -PathType Leaf) -and (Test-Path -LiteralPath $launcher -PathType Leaf)) {
            Uninstall
        }
    } finally {
        if ($wasPresent) { $envKey.SetValue('Path', $oldPath, $oldKind) }
        else { $envKey.DeleteValue('Path', $false) }
        $envKey.Dispose()
        if (Test-Path -LiteralPath $scratch) { Remove-Item -LiteralPath $scratch -Recurse -Force }
    }
}
