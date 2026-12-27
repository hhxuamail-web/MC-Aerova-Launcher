const { execFile } = require('child_process');

const OPTIMIZE_SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class AetherMemoryNative {
    [StructLayout(LayoutKind.Sequential)]
    public struct PROCESS_MEMORY_COUNTERS {
        public uint cb;
        public uint PageFaultCount;
        public UIntPtr PeakWorkingSetSize;
        public UIntPtr WorkingSetSize;
        public UIntPtr QuotaPeakPagedPoolUsage;
        public UIntPtr QuotaPagedPoolUsage;
        public UIntPtr QuotaPeakNonPagedPoolUsage;
        public UIntPtr QuotaNonPagedPoolUsage;
        public UIntPtr PagefileUsage;
        public UIntPtr PeakPagefileUsage;
    }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Auto)]
    private struct MEMORYSTATUSEX {
        public uint dwLength;
        public uint dwMemoryLoad;
        public ulong ullTotalPhys;
        public ulong ullAvailPhys;
        public ulong ullTotalPageFile;
        public ulong ullAvailPageFile;
        public ulong ullTotalVirtual;
        public ulong ullAvailVirtual;
        public ulong ullAvailExtendedVirtual;
    }
    [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern bool GlobalMemoryStatusEx(ref MEMORYSTATUSEX lpBuffer);
    [DllImport("psapi.dll", SetLastError = true)]
    public static extern bool EmptyWorkingSet(IntPtr hProcess);
    [DllImport("psapi.dll", SetLastError = true)]
    private static extern bool GetProcessMemoryInfo(IntPtr hProcess, out PROCESS_MEMORY_COUNTERS counters, uint cb);
    [DllImport("kernel32.dll", SetLastError = true)]
    public static extern IntPtr OpenProcess(uint access, bool inheritHandle, int processId);
    [DllImport("kernel32.dll", SetLastError = true)]
    public static extern bool CloseHandle(IntPtr hObject);
    public static long AvailablePhysicalBytes() {
        MEMORYSTATUSEX status = new MEMORYSTATUSEX();
        status.dwLength = (uint)Marshal.SizeOf(typeof(MEMORYSTATUSEX));
        if (!GlobalMemoryStatusEx(ref status)) return 0;
        return (long)status.ullAvailPhys;
    }
    public static long WorkingSetBytes(IntPtr hProcess) {
        uint size = (uint)Marshal.SizeOf(typeof(PROCESS_MEMORY_COUNTERS));
        PROCESS_MEMORY_COUNTERS counters = new PROCESS_MEMORY_COUNTERS();
        counters.cb = size;
        if (!GetProcessMemoryInfo(hProcess, out counters, size)) return 0;
        return (long)counters.WorkingSetSize.ToUInt64();
    }
}
"@
$before = [AetherMemoryNative]::AvailablePhysicalBytes()
$watch = [System.Diagnostics.Stopwatch]::StartNew()
$trimmed = 0
$trimmedBytes = [int64]0
$failed = 0
$skipped = 0
$critical = @('System','Idle','Registry','MemCompression','csrss','wininit','winlogon','services','lsass','smss','Secure System')
foreach ($item in (Get-Process -ErrorAction SilentlyContinue)) {
    if ($critical -contains $item.ProcessName -or $item.Id -eq $PID -or $item.WorkingSet64 -lt 8MB) {
        $skipped++
        continue
    }
    $handle = [IntPtr]::Zero
    try {
        $canMeasure = $true
        $handle = [AetherMemoryNative]::OpenProcess(0x0510, $false, $item.Id)
        if ($handle -eq [IntPtr]::Zero) {
            $canMeasure = $false
            $handle = [AetherMemoryNative]::OpenProcess(0x0500, $false, $item.Id)
        }
        if ($handle -eq [IntPtr]::Zero) {
            $failed++
            continue
        }
        $beforeWorkingSet = if ($canMeasure) { [AetherMemoryNative]::WorkingSetBytes($handle) } else { 0 }
        if ([AetherMemoryNative]::EmptyWorkingSet($handle)) {
            $trimmed++
            if ($canMeasure) {
                $afterWorkingSet = [AetherMemoryNative]::WorkingSetBytes($handle)
                if ($beforeWorkingSet -gt $afterWorkingSet) {
                    $trimmedBytes += ($beforeWorkingSet - $afterWorkingSet)
                }
            }
        } else {
            $failed++
        }
    } catch {
        $failed++
    } finally {
        if ($handle -ne [IntPtr]::Zero) {
            [void][AetherMemoryNative]::CloseHandle($handle)
        }
    }
}
Start-Sleep -Milliseconds 80
$after = [AetherMemoryNative]::AvailablePhysicalBytes()
$watch.Stop()
[pscustomobject]@{
    beforeFreeBytes = $before
    afterFreeBytes = $after
    trimmedBytes = $trimmedBytes
    trimmedProcesses = $trimmed
    failedProcesses = $failed
    skippedProcesses = $skipped
    elapsedMs = [int]$watch.ElapsedMilliseconds
} | ConvertTo-Json -Compress
`;

let activeOptimization = null;

function runPowerShell(script, timeout = 20000) {
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { encoding: 'utf8', windowsHide: true, timeout, maxBuffer: 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error && !String(stdout || '').trim()) {
          reject(new Error(String(stderr || error.message || '内存优化命令执行失败').trim()));
          return;
        }
        resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') });
      }
    );
  });
}

async function optimizeMemory() {
  if (process.platform !== 'win32') {
    throw new Error('内存优化目前仅支持 Windows');
  }
  if (activeOptimization) return activeOptimization;
  activeOptimization = (async () => {
    const { stdout } = await runPowerShell(OPTIMIZE_SCRIPT);
    const output = stdout.trim().split(/\r?\n/).filter(Boolean).pop() || '';
    let raw;
    try {
      raw = JSON.parse(output);
    } catch {
      throw new Error('内存优化未返回有效结果');
    }
    const beforeFreeBytes = Math.max(0, Number(raw.beforeFreeBytes) || 0);
    const afterFreeBytes = Math.max(0, Number(raw.afterFreeBytes) || 0);
    return {
      ok: true,
      platform: 'win32',
      beforeFreeBytes,
      afterFreeBytes,
      reclaimedBytes: Math.max(0, afterFreeBytes - beforeFreeBytes),
      trimmedBytes: Math.max(0, Number(raw.trimmedBytes) || 0),
      trimmedProcesses: Math.max(0, Number(raw.trimmedProcesses) || 0),
      failedProcesses: Math.max(0, Number(raw.failedProcesses) || 0),
      skippedProcesses: Math.max(0, Number(raw.skippedProcesses) || 0),
      elapsedMs: Math.max(0, Number(raw.elapsedMs) || 0),
      timestamp: new Date().toISOString()
    };
  })().finally(() => {
    activeOptimization = null;
  });
  return activeOptimization;
}

module.exports = { optimizeMemory };
