import { spawnSync } from 'node:child_process';
import { preview } from 'vite';

const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';

if (process.env.PW_SKIP_BUILD !== '1') {
  const buildResult = spawnSync(npmCommand, ['run', 'build'], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (buildResult.status !== 0) {
    process.exit(buildResult.status ?? 1);
  }
}

const server = await preview({
  preview: {
    port: 4173,
    strictPort: true,
    host: '127.0.0.1',
  },
});

server.printUrls();

const shutdown = () => {
  void server.close().finally(() => process.exit(0));
  setTimeout(() => process.exit(0), 500).unref();
};

process.on('SIGINT', shutdown);
process.on('SIGBREAK', shutdown);
process.on('SIGTERM', shutdown);
process.on('SIGHUP', shutdown);
