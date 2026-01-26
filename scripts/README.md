# Scripts Directory

This directory contains utility scripts for managing the development environment.

## Port Cleanup Scripts

These scripts help clean up processes that are occupying development ports, which is useful when you need to restart the development servers.

### Available Scripts

1. **cleanup-ports.sh** - Original bash script for Unix/Linux/macOS
2. **cleanup-ports.ps1** - PowerShell script for Windows
3. **cleanup-ports-enhanced.ps1** - Enhanced PowerShell script with better process detection
4. **cleanup-ports.bat** - Batch script for Windows CMD

### Usage

#### Enhanced PowerShell (Recommended for Windows)
```powershell
# Run from project root - Most robust option
powershell -ExecutionPolicy Bypass -File scripts/cleanup-ports-enhanced.ps1
```

#### Standard PowerShell
```powershell
# Run from project root
powershell -ExecutionPolicy Bypass -File scripts/cleanup-ports.ps1
```

#### Batch File (Windows CMD)
```cmd
# Run from project root
scripts\cleanup-ports.bat
```

#### Bash (Unix/Linux/macOS)
```bash
# Run from project root
chmod +x scripts/cleanup-ports.sh
./scripts/cleanup-ports.sh
```

### Features

- Automatically reads port configuration from `.env` file
- Falls back to default ports (3000 for API, 5173 for Web) if `.env` is not found
- Shows process names and PIDs before terminating
- Provides colored output for better visibility
- Handles errors gracefully

### Default Ports

- **API_PORT**: 3000
- **WEB_PORT**: 5173

These can be overridden by setting the corresponding values in your `.env` file.

### Script Comparison

| Script | Platform | Robustness | Process Detection | Force Kill |
|--------|----------|------------|-------------------|------------|
| cleanup-ports.sh | Unix/Linux/macOS | ⭐⭐⭐ | lsof | kill -9 |
| cleanup-ports.ps1 | Windows | ⭐⭐⭐ | netstat + parsing | Stop-Process + taskkill |
| cleanup-ports-enhanced.ps1 | Windows | ⭐⭐⭐⭐⭐ | Get-NetTCPConnection + netstat fallback | taskkill /F /T |
| cleanup-ports.bat | Windows CMD | ⭐⭐⭐ | netstat + improved parsing | taskkill /F /T + wmic |

**Recommendation**: Use `cleanup-ports-enhanced.ps1` for the most reliable port cleanup on Windows systems.