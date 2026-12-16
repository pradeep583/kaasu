// A real Postgres database running inside the app (PGlite), used through the same Prisma client API as the server.
import { PGlite } from "@electric-sql/pglite";
import { PrismaPGlite } from "pglite-prisma-adapter";
import { PrismaClient as Generated } from "./generated/client";

// The server's own migration files create the tables, so updates to the app upgrade an existing database.
const migrations = import.meta.glob<string>("../../../api/prisma/migrations/*/migration.sql", { query: "?raw", import: "default", eager: true });

/** In tests the database lives in memory; on the phone it is saved in the app's storage. */
// relaxedDurability: answer as soon as the change is made, and copy it to storage straight after,
// instead of keeping the person waiting for that copy.
const db = new PGlite(import.meta.env.MODE === "test" ? "memory://" : "idb://ledgerly", { relaxedDurability: true });

async function migrate() {
  await db.exec('CREATE TABLE IF NOT EXISTS "_device_migrations" (name text PRIMARY KEY)');
  const done = new Set((await db.query<{ name: string }>('SELECT name FROM "_device_migrations"')).rows.map((r) => r.name));
  for (const path of Object.keys(migrations).sort()) {
    const name = path.split("/").at(-2)!;
    if (done.has(name)) continue;
    await db.transaction(async (tx) => {
      await tx.exec(migrations[path]!);
      await tx.query('INSERT INTO "_device_migrations" (name) VALUES ($1)', [name]);
    });
  }
}

export const ready = migrate();

/**
 * The adapter reports "duplicate entry" as a raw Postgres error, which Prisma passes through. Translate it,
 * so the routes see the same P2002 code as on the server and show their friendly message.
 */
function reportDuplicates(connection: any) {
  for (const name of ["queryRaw", "executeRaw"]) {
    const original = connection[name].bind(connection);
    connection[name] = (...args: unknown[]) =>
      original(...args).catch((e: any) => {
        if (e?.cause?.code === "23505") e.cause = { kind: "UniqueConstraintViolation", constraint: { fields: [] }, originalCode: "23505", originalMessage: e.cause.message };
        throw e;
      });
  }
  return connection;
}

const factory: any = new PrismaPGlite(db);
const connect = factory.connect.bind(factory);
factory.connect = async () => {
  const connection = reportDuplicates(await connect());
  const begin = connection.startTransaction.bind(connection);
  connection.startTransaction = async (...args: unknown[]) => reportDuplicates(await begin(...args));
  return connection;
};

export class PrismaClient extends Generated {
  constructor() {
    super({ adapter: factory });
  }
}
