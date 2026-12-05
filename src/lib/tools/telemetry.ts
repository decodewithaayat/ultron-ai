import os from 'os';
import { promises as fs } from 'fs';
import path from 'path';
import type { SystemTelemetry } from '../types';

export async function getSystemTelemetry(): Promise<SystemTelemetry> {
  const isVercel = process.env.VERCEL === '1';
  const cpus = os.cpus();
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;
  const loadAvg = os.loadavg()[0] ?? 0;
  const cpuLoadPercent =
    cpus.length > 0 && loadAvg > 0
      ? Math.min(100, Math.round((loadAvg / cpus.length) * 100))
      : Math.round(
          cpus.reduce((acc, c) => {
            const total =
              c.times.user + c.times.nice + c.times.sys + c.times.idle + c.times.irq;
            return acc + (total > 0 ? ((total - c.times.idle) / total) * 100 : 0);
          }, 0) / Math.max(1, cpus.length)
        );

  let diskTotalGb: number | undefined;
  let diskFreeGb: number | undefined;
  let diskUsedPercent: number | undefined;

  try {
    const rootPath =
      process.platform === 'win32' ? path.parse(process.cwd()).root : '/';
    const stat = await fs.statfs(rootPath);
    const totalBytes = Number(stat.blocks) * Number(stat.bsize);
    const freeBytes = Number(stat.bavail) * Number(stat.bsize);
    if (totalBytes > 0) {
      diskTotalGb = Number((totalBytes / 1024 ** 3).toFixed(1));
      diskFreeGb = Number((freeBytes / 1024 ** 3).toFixed(1));
      diskUsedPercent = Math.round(((totalBytes - freeBytes) / totalBytes) * 100);
    }
  } catch {
    // statfs unavailable in restricted runtimes
  }

  return {
    timestamp: new Date().toISOString(),
    environment: isVercel ? 'vercel' : 'local',
    platform: `${os.platform()} (${os.arch()})`,
    hostname: isVercel ? 'vercel-serverless' : os.hostname(),
    uptimeSeconds: Math.round(os.uptime()),
    cpuCores: cpus.length,
    cpuLoadPercent,
    totalMemoryGb: Number((totalMem / 1024 ** 3).toFixed(1)),
    freeMemoryGb: Number((freeMem / 1024 ** 3).toFixed(1)),
    memoryUsedPercent: Math.round((usedMem / Math.max(1, totalMem)) * 100),
    diskTotalGb,
    diskFreeGb,
    diskUsedPercent,
  };
}
