import { connectDatabase, disconnectDatabase } from '../config/db.js';
import config from '../config/env.js';

/**
 * Read-only database inspection script.
 * Prints database name, collection counts, and non-sensitive user/project summaries.
 * Never outputs password hashes, JWT secrets, or connection credentials.
 */
async function inspectDatabase() {
  if (config.useInMemoryDb) {
    throw new Error(
      'USE_IN_MEMORY_DB=true is set in your environment. Unset it (or set USE_IN_MEMORY_DB=false) to inspect your persistent MongoDB database.'
    );
  }

  const conn = await connectDatabase();
  const db = conn.db;

  console.log(`\nDatabase: ${db.databaseName}`);

  const collections = await db.listCollections().toArray();
  collections.sort((a, b) => a.name.localeCompare(b.name));

  if (collections.length === 0) {
    console.log('No collections exist yet.');
    return;
  }

  console.log('\nCollections & Document Counts:');
  for (const col of collections) {
    const count = await db.collection(col.name).countDocuments();
    console.log(`  - ${col.name.padEnd(18)} ${count}`);
  }

  const usersCol = db.collection('users');
  const usersCount = await usersCol.countDocuments();
  if (usersCount > 0) {
    const users = await usersCol
      .find({}, { projection: { passwordHash: 0, __v: 0 } })
      .sort({ createdAt: 1 })
      .toArray();
    console.log('\nUsers (passwordHash excluded):');
    for (const u of users) {
      const tag = u.isDemoAccount ? ' [demo]' : '';
      console.log(`  - ${u.email} (${u.role})${tag} — ${u.name}`);
    }
  }

  const changesCol = db.collection('changerequests');
  const changesCount = await changesCol.countDocuments();
  if (changesCount > 0) {
    const changes = await changesCol
      .find({}, { projection: { changeNumber: 1, title: 1, status: 1, 'riskAssessment.level': 1, isDemo: 1 } })
      .sort({ changeNumber: 1 })
      .limit(20)
      .toArray();
    console.log('\nChange Requests (up to 20):');
    for (const cr of changes) {
      const tag = cr.isDemo ? ' [demo]' : '';
      console.log(
        `  - ${cr.changeNumber} | ${cr.status} | ${cr.riskAssessment?.level || 'Unknown'} risk | ${cr.title}${tag}`
      );
    }
  }

  console.log('');
}

inspectDatabase()
  .then(() => disconnectDatabase())
  .then(() => process.exit(0))
  .catch(async (err) => {
    console.error(`[inspect] Failed:\n${err.message}`);
    await disconnectDatabase();
    process.exit(1);
  });
