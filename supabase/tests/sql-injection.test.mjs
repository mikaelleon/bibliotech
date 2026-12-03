import assert from "node:assert/strict";
import { before, describe, test } from "node:test";

import { as, createDb } from "./harness.mjs";

const ADMIN = "00000000-0000-0000-0000-0000000000a1";
const USER = "00000000-0000-0000-0000-0000000000b1";
const OTHER = "00000000-0000-0000-0000-0000000000b2";

const PAYLOADS = [
  "'; drop table public.books; --",
  "' or '1'='1",
  "' or 1=1 --",
  "%",
  "_",
  "\\",
  "\\'; delete from public.profiles; --",
  "x' union select id::text, email, null, null, null, null from auth.users --",
  "$$; drop schema public cascade; --",
];

let db;
let baseBooks = 0;

before(async () => {
  db = await createDb();
  await db.exec(`
    insert into auth.users (id, email) values
      ('${ADMIN}', 'admin@example.com'),
      ('${USER}', 'reader@example.com'),
      ('${OTHER}', 'other@example.com');
    update public.profiles set role = 'admin', display_name = 'Admin Person' where id = '${ADMIN}';
    update public.profiles set display_name = 'Reader One' where id = '${USER}';
    insert into public.favorites (user_id, book_id) select '${OTHER}', id from public.books limit 1;
  `);
  baseBooks = await tableCount("books");
});

async function tableCount(name) {
  const result = await db.query(`select count(*)::int as n from public.${name}`);
  return result.rows[0].n;
}

describe("admin search treats input as data", () => {
  for (const payload of PAYLOADS) {
    test(`admin_list_users survives ${JSON.stringify(payload)}`, async () => {
      const rows = await as(db, { id: ADMIN }, (c) =>
        c.query("select * from public.admin_list_users($1, 50, 0, null, null)", [payload]),
      );
      // A payload that is not a real name or email must match nothing: it must not widen to every row.
      assert.equal(rows.rows.length, 0, "injection payload returned rows");
      assert.equal(await tableCount("books"), baseBooks);
      assert.equal(await tableCount("profiles"), 3);
    });
  }

  test("wildcards are escaped, so % does not list every user", async () => {
    const rows = await as(db, { id: ADMIN }, (c) => c.query("select * from public.admin_list_users('%', 50, 0, null, null)"));
    assert.equal(rows.rows.length, 0);
  });

  test("a normal search still finds the account", async () => {
    const rows = await as(db, { id: ADMIN }, (c) => c.query("select * from public.admin_list_users('reader', 50, 0, null, null)"));
    assert.equal(rows.rows.length, 1);
  });

  test("role and type filters reject unexpected values without erroring open", async () => {
    const rows = await as(db, { id: ADMIN }, (c) =>
      c.query("select * from public.admin_list_users('', 50, 0, $1, $2)", ["admin' or '1'='1", "x' --"]),
    );
    assert.equal(rows.rows.length, 0);
  });
});

describe("admin writes treat input as data", () => {
  test("admin_delete_book with a tautology slug deletes nothing", async () => {
    await as(db, { id: ADMIN }, async (c) => {
      await assert.rejects(c.query("select public.admin_delete_book($1)", ["' or '1'='1"]), /not found/);
    });
    assert.equal(await tableCount("books"), baseBooks);
  });

  test("admin_save_book stores payload text literally", async () => {
    const title = "Robert'); drop table public.books;--";
    await as(db, { id: ADMIN }, async (c) => {
      await c.query("select public.admin_save_book(null,$1,'A','Fiction','English','PD','Src','https://example.com','', '')", [title]);
      const count = await c.query("select count(*)::int as n from public.books");
      assert.equal(count.rows[0].n, baseBooks + 1);
      const saved = await c.query("select title from public.books where title = $1", [title]);
      assert.equal(saved.rows.length, 1);
    });
  });

  test("admin_save_book rejects javascript: and data: URLs", async () => {
    for (const url of ["javascript:alert(1)", "data:text/html,<script>1</script>"]) {
      await as(db, { id: ADMIN }, async (c) => {
        await assert.rejects(
          c.query("select public.admin_save_book(null,'T','A','Fiction','English','PD','S',$1,'', '')", [url]),
          /invalid/,
        );
      });
    }
  });
});

describe("privilege boundaries hold", () => {
  const adminFns = [
    ["admin_list_users('', 5, 0, null, null)"],
    ["admin_stats(30)"],
    ["admin_list_downloads(5, 0)"],
    ["admin_list_audit(5, 0)"],
    ["admin_insights(30)"],
    [`admin_get_user('${USER}')`],
    [`admin_set_user_role('${USER}', 'admin')`],
    ["admin_delete_book('moby-dick')"],
  ];

  for (const [call] of adminFns) {
    test(`regular user cannot call ${call.split("(")[0]}`, async () => {
      await as(db, { id: USER }, async (c) => {
        await assert.rejects(c.query(`select * from public.${call}`), /not allowed|permission denied/);
      });
    });
    test(`anonymous cannot call ${call.split("(")[0]}`, async () => {
      await as(db, { role: "anon" }, async (c) => {
        await assert.rejects(c.query(`select * from public.${call}`), /permission denied/);
      });
    });
  }

  test("users can still edit their own display name", async () => {
    await as(db, { id: USER }, async (c) => {
      const r = await c.query(`update public.profiles set display_name = $1 where id = '${USER}'`, ["O'Brien'; --"]);
      assert.equal(r.affectedRows, 1);
    });
  });

  test("users cannot make themselves admin through profiles", async () => {
    await as(db, { id: USER }, async (c) => {
      await assert.rejects(c.query(`update public.profiles set role = 'admin' where id = '${USER}'`), /permission denied|not allowed/);
    });
    const role = await db.query(`select role from public.profiles where id = '${USER}'`);
    assert.equal(role.rows[0].role, "user");
  });

  test("users cannot edit someone else's profile", async () => {
    await as(db, { id: USER }, async (c) => {
      const r = await c.query(`update public.profiles set display_name = 'pwned' where id = '${OTHER}'`);
      assert.equal(r.affectedRows, 0);
    });
  });

  test("admin_set_user_role still works for admins", async () => {
    await as(db, { id: ADMIN }, async (c) => {
      await c.query(`select public.admin_set_user_role('${OTHER}', 'admin')`);
      const r = await c.query(`select role from public.profiles where id = '${OTHER}'`);
      assert.equal(r.rows[0].role, "admin");
    });
  });

  test("users cannot read or write another user's favorites", async () => {
    await as(db, { id: USER }, async (c) => {
      const seen = await c.query("select * from public.favorites");
      assert.equal(seen.rows.length, 0);
      await assert.rejects(
        c.query(`insert into public.favorites (user_id, book_id) select '${OTHER}', id from public.books limit 1`),
        /row-level security|violates/,
      );
    });
  });

  test("users cannot read other profiles", async () => {
    await as(db, { id: USER }, async (c) => {
      const rows = await c.query("select id from public.profiles");
      assert.deepEqual(rows.rows.map((r) => r.id), [USER]);
    });
  });

  test("users cannot forge download records or call service-only functions", async () => {
    await as(db, { id: USER }, async (c) => {
      await assert.rejects(
        c.query(`insert into public.downloads (user_id, book_id) select '${USER}', id from public.books limit 1`),
        /permission denied|row-level security/,
      );
    });
    await as(db, { id: USER }, async (c) => {
      await assert.rejects(c.query("select public.verify_email_token('abc')"), /permission denied/);
    });
    await as(db, { id: USER }, async (c) => {
      await assert.rejects(c.query("select public.reserve_ai_request($1, 'h', 1, 1, 1, 1)", [USER]), /permission denied/);
    });
  });

  test("tokens table is not readable by users or anonymous callers", async () => {
    for (const who of [{ id: USER }, { role: "anon" }]) {
      await as(db, who, async (c) => {
        await assert.rejects(c.query("select * from public.email_verifications"), /permission denied|row-level security/);
      });
    }
  });
});

describe("definer functions pin search_path", () => {
  test("every security definer function in public sets an empty search_path", async () => {
    const rows = await db.query(`
      select p.proname
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosecdef
        and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c = 'search_path=""')
    `);
    assert.deepEqual(rows.rows.map((r) => r.proname), []);
  });

  test("no public function builds dynamic SQL with EXECUTE", async () => {
    const rows = await db.query(`
      select p.proname
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosrc ~* '\\mexecute\\M\\s+(format|\\x27|\\w+\\s*\\|\\|)'
    `);
    assert.deepEqual(rows.rows.map((r) => r.proname), []);
  });
});
