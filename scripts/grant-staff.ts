// Gives an existing account a staff role. Run by an operator with database access:
//   ADMIN_DATABASE_URL=... npx tsx scripts/grant-staff.ts person@example.com admin
import pg from "pg";
const [email, role = "admin"] = process.argv.slice(2), url = process.env.ADMIN_DATABASE_URL;
if (!url || !email || !["admin", "support", "none"].includes(role)) throw new Error("usage: ADMIN_DATABASE_URL=... grant-staff.ts <email> <admin|support|none>");
const c = new pg.Client({ connectionString: url }); await c.connect();
try {
  const u = await c.query("select id from auth.users where email=$1", [email.toLowerCase()]); if (!u.rowCount) throw new Error("no account with that email; sign up first");
  if (role === "none") await c.query("update staff_members set active=false where user_id=$1", [u.rows[0].id]);
  else await c.query("insert into staff_members (user_id, role) values ($1,$2) on conflict (user_id) do update set role=excluded.role, active=true", [u.rows[0].id, role]);
  await c.query("insert into audit_events (action, target_type, target_id, metadata_redacted) values ('staff.changed','staff',$1,$2)", [u.rows[0].id, JSON.stringify({ role })]); console.log("done");
} finally { await c.end(); }
