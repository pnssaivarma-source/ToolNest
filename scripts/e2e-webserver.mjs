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

if ('keepAliveTimeout' in server.httpServer) {
  server.httpServer.keepAliveTimeout = 200;
}
server.printUrls();

const shutdown = () => {
  const httpServer = server.httpServer;
  if ('closeAllConnections' in httpServer && typeof httpServer.closeAllConnections === 'function') {
    httpServer.closeAllConnections();
  }
  void server.close().finally(() => process.exit(0));
  setTimeout(() => process.exit(0), 250).unref();
};

process.on('SIGINT', shutdown);
process.on('SIGBREAK', shutdown);
process.on('SIGTERM', shutdown);
process.on('SIGHUP', shutdown);
process.on('disconnect', shutdown);
