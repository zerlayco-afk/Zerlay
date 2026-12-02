// Promote an existing user to admin. Usage: DATABASE_URL=... node scripts/make-admin.mjs someone@example.com
import postgres from "postgres";
const [email] = process.argv.slice(2);
if (!email || !process.env.DATABASE_URL) { console.error("Usage: DATABASE_URL=... node scripts/make-admin.mjs <email>"); process.exit(1); }
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
const rows = await sql`update users set role = 'admin' where email = ${email.toLowerCase()} returning username`;
console.log(rows.length ? `@${rows[0].username} is now an admin.` : "No user with that email.");
await sql.end();
