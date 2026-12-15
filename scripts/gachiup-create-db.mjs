import pg from "pg";

const source = new URL(process.env.DATABASE_URL ?? "");
if (source.hostname !== "127.0.0.1" || source.pathname !== "/mz_qa") {
  console.error("refusing database target");
  process.exit(1);
}
const admin = new URL(source.toString());
admin.pathname = "/postgres";
const client = new pg.Client({ connectionString: admin.toString() });
await client.connect();
const found = await client.query("SELECT 1 FROM pg_database WHERE datname = 'mz_qa'");
if (found.rowCount === 0) await client.query("CREATE DATABASE mz_qa");
await client.end();
