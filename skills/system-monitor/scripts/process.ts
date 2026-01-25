import { $ } from 'bun';
import * as os from 'os';

interface MonitorParams {
    action: 'ping' | 'curl' | 'ps' | 'df' | 'sysinfo';
    target?: string;
    input?: any;
}

interface MonitorResult {
    success: boolean;
    data?: any;
    error?: string;
}

export async function execute(params: MonitorParams): Promise<MonitorResult> {
    try {
        if (params.input && typeof params.input === 'object') {
            params = { ...params, ...params.input };
        }

        const { action, target } = params;
        console.log(`[system-monitor] Action: ${action}, Target: ${target}`);

        switch (action) {
            case 'ping':
                if (!target) return { success: false, error: "Missing 'target' for ping" };
                // Ping 4 times
                const pingResult = await $`ping -c 4 ${target}`.text();
                return { success: true, data: pingResult };

            case 'curl':
                if (!target) return { success: false, error: "Missing 'target' for curl" };
                const curlResult = await $`curl -I -L -m 5 ${target}`.text();
                return { success: true, data: curlResult };

            case 'ps':
                const psResult = await $`ps aux | sort -nr -k 3 | head -10`.text();
                return { success: true, data: psResult };

            case 'df':
                const dfResult = await $`df -h`.text();
                return { success: true, data: dfResult };

            case 'sysinfo':
                const info = {
                    platform: os.platform(),
                    release: os.release(),
                    uptime: os.uptime(),
                    totalMem: os.totalmem(),
                    freeMem: os.freemem(),
                    cpus: os.cpus().length,
                    loadAvg: os.loadavg()
                };
                return { success: true, data: info };

            default:
                return { success: false, error: `Unknown action: ${action}` };
        }

    } catch (error: any) {
        console.error("[system-monitor] Error:", error);
        return { success: false, error: error.message };
    }
}
