import net from 'node:net';
import config from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { createApp } from './app.js';
import { seedDemoData } from './utils/seed.js';

const HOST = '127.0.0.1';

function checkPortAvailable(port, host) {
  return new Promise((resolve, reject) => {
    const tester = net.createServer();
    tester.once('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        const conflict = new Error(
          [
            `Port ${port} is already in use on ${host} (EADDRINUSE).`,
            'A ReviewFlow backend (or another service) may already be running.',
            `Inspect what is using port ${port} before stopping anything:`,
            `  ss -tlnp | grep :${port}`,
            `  ps -fp <PID>`,
            'Do not kill unrelated processes. Stop only an existing ReviewFlow server instance, or set a different PORT in server/.env.',
          ].join('\n')
        );
        conflict.code = 'EADDRINUSE';
        reject(conflict);
        return;
      }
      reject(err);
    });
    tester.once('listening', () => {
      tester.close(() => resolve(true));
    });
    tester.listen(port, host);
  });
}

async function start() {
  // Check port BEFORE launching MongoDB/in-memory mongod to prevent duplicate startup side effects.
  await checkPortAvailable(config.port, HOST);

  await connectDatabase();

  if (config.autoSeed) {
    await seedDemoData({ onlyIfEmpty: true });
  }

  const app = createApp();
  const server = app.listen(config.port, HOST, () => {
    console.log(`[server] ReviewFlow API listening on http://${HOST}:${config.port}/api`);
    console.log(`[server] Environment: ${config.env}`);
    console.log(`[server] Allowed CORS origins: ${config.allowedOrigins.join(', ')}`);
  });

  let shuttingDown = false;
  const shutdown = async (signal, exitCode = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\n[server] Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(exitCode);
    });
    // Force exit if keep-alive sockets linger too long
    setTimeout(async () => {
      await disconnectDatabase();
      process.exit(exitCode);
    }, 5000).unref();
  };

  server.on('error', async (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`[server] Port ${config.port} is already in use on ${HOST}. Exiting cleanly.`);
    } else {
      console.error('[server] HTTP server error:', err);
    }
    await disconnectDatabase();
    process.exit(1);
  });

  process.on('SIGINT', () => shutdown('SIGINT', 0));
  process.on('SIGTERM', () => shutdown('SIGTERM', 0));
}

start().catch(async (err) => {
  if (err.code === 'EADDRINUSE' || err.code === 'DB_CONNECTION_FAILED' || err.code === 'MEMORY_DB_START_FAILED') {
    console.error(`[server] Startup aborted:\n${err.message}`);
  } else {
    console.error('[server] Fatal startup error:', err);
  }
  await disconnectDatabase();
  process.exit(1);
});
