import assert from "node:assert/strict";
import { before, describe, test } from "node:test";

import { as, createDb } from "./harness.mjs";

const DEVICE = "a".repeat(64);
const OTHER_DEVICE = "b".repeat(64);

let db;
let books = [];

before(async () => {
  db = await createDb();
  await db.exec("update public.books set file_path = 'x/' || slug || '.epub' where id in (select id from public.books order by slug limit 8)");
  books = (await db.query("select id from public.books where file_path is not null order by slug limit 8")).rows.map((r) => r.id);
  assert.equal(books.length, 8, "needs 8 books with files");
});

async function take(device, book) {
  const result = await db.query("select public.request_guest_download($1, $2) as r", [device, book]);
  return result.rows[0].r;
}

describe("request_guest_download", () => {
  test("counts new books up to the guest limit, then refuses", async () => {
    for (let i = 0; i < 5; i += 1) {
      const result = await take(DEVICE, books[i]);
      assert.equal(result.status, "ok");
      assert.equal(result.used, i + 1);
      assert.equal(result.limit, 5);
    }
    const sixth = await take(DEVICE, books[5]);
    assert.equal(sixth.status, "quota_exceeded");
    assert.equal(sixth.used, 5);
  });

  test("a book the device already has is free, even at the limit", async () => {
    const again = await take(DEVICE, books[0]);
    assert.equal(again.status, "repeat_ok");
    assert.equal(again.used, 5);
  });

  test("another device has its own count", async () => {
    const result = await take(OTHER_DEVICE, books[5]);
    assert.equal(result.status, "ok");
    assert.equal(result.used, 1);
  });

  test("a malformed device id and a book without a file are refused", async () => {
    assert.equal((await take("short", books[0])).status, "not_found");
    await db.exec("update public.books set file_path = null where id = '" + books[7] + "'");
    assert.equal((await take(OTHER_DEVICE, books[7])).status, "not_available");
  });

  test("the limit is read from quota_limits", async () => {
    await db.exec("update public.quota_limits set max_books = 6 where tier = 'guest'");
    const result = await take(DEVICE, books[5]);
    assert.equal(result.status, "ok");
    assert.equal(result.limit, 6);
    await db.exec("update public.quota_limits set max_books = 5 where tier = 'guest'");
  });
});

describe("guest_download_status", () => {
  test("reports what a device has used, and zero for an unknown one", async () => {
    const known = (await db.query("select public.guest_download_status($1) as r", [DEVICE])).rows[0].r;
    assert.equal(known.used, 6);
    assert.equal(known.limit, 5);
    const unknown = (await db.query("select public.guest_download_status($1) as r", ["c".repeat(64)])).rows[0].r;
    assert.equal(unknown.used, 0);
    assert.equal(unknown.resetsAt, null);
  });
});

describe("guest_downloads is closed to clients", () => {
  for (const role of ["anon", "authenticated"]) {
    test(`${role} cannot read the table or call the function`, async () => {
      await assert.rejects(as(db, { role }, (c) => c.query("select * from public.guest_downloads")), /permission denied/);
      await assert.rejects(
        as(db, { role }, (c) => c.query("select public.request_guest_download($1, $2)", [DEVICE, books[0]])),
        /permission denied/,
      );
    });
  }
});
