import mongoose from 'mongoose';
import config from './env.js';

let memoryServerInstance = null;

function maskMongoUri(uri) {
  if (!uri) return '';
  return uri.includes('@') ? uri.replace(/\/\/[^@]+@/, '//***:***@') : uri;
}

export async function connectDatabase({ uri, useInMemory = false } = {}) {
  const shouldUseMemory = useInMemory || config.useInMemoryDb;
  let targetUri = uri || config.mongoUri;

  if (shouldUseMemory) {
    if (config.isProduction) {
      throw new Error('USE_IN_MEMORY_DB is not permitted in production.');
    }
    try {
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      memoryServerInstance = await MongoMemoryServer.create({
        instance: {
          dbName: 'reviewflow',
        },
      });
      targetUri = memoryServerInstance.getUri();
      console.warn('[db] Running with ephemeral in-memory MongoDB (development/testing only).');
      console.warn('[db] Data will reset when the server stops. Configure MONGODB_URI for persistence.');
    } catch (err) {
      const wrapped = new Error(
        `Failed to start in-memory MongoDB (${err.message}). Verify ~/.cache/mongodb-binaries is writable and network access is available on first run, or configure MONGODB_URI for MongoDB Atlas.`
      );
      wrapped.code = 'MEMORY_DB_START_FAILED';
      throw wrapped;
    }
  }

  mongoose.set('strictQuery', true);

  try {
    await mongoose.connect(targetUri, {
      serverSelectionTimeoutMS: 8000,
    });
  } catch (err) {
    if (memoryServerInstance) {
      await memoryServerInstance.stop().catch(() => {});
      memoryServerInstance = null;
    }
    const masked = maskMongoUri(targetUri);
    const wrapped = new Error(
      [
        `Could not connect to MongoDB at ${masked} (${err.message}).`,
        'ReviewFlow does NOT fall back to an in-memory database during normal startup.',
        'Options:',
        '  1. Start persistent local MongoDB: npm run db:start  (stores data in ~/.local/share/mongodb/data)',
        '  2. Or set MONGODB_URI in server/.env to a MongoDB Atlas connection string.',
        '  3. For temporary non-persistent testing only, run: npm run dev:memory',
      ].join('\n')
    );
    wrapped.code = 'DB_CONNECTION_FAILED';
    throw wrapped;
  }

  const mode = shouldUseMemory ? 'ephemeral in-memory' : 'persistent';
  console.log(`[db] Connected to MongoDB (${mode}): ${maskMongoUri(targetUri)}`);
  return mongoose.connection;
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect().catch(() => {});
  }
  if (memoryServerInstance) {
    await memoryServerInstance.stop().catch(() => {});
    memoryServerInstance = null;
  }
}

export function isUsingInMemoryDb() {
  return Boolean(memoryServerInstance);
}
