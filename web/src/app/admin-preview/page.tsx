// TEMPORARY: renders admin components with fake data so mobile layout can be checked. Delete after use.
import { AdminAuditTable } from "@/components/admin-audit-table";
import { AdminBooksTable } from "@/components/admin-books-table";
import { AdminDownloadsTable } from "@/components/admin-downloads-table";
import { AdminUsersFilters } from "@/components/admin-users-filters";
import { AdminUsersTable } from "@/components/admin-users-table";
import { BarList } from "@/components/bar-list";
import { DownloadChart } from "@/components/download-chart";
import { PageHeader } from "@/components/page-header";
import { RangeTabs } from "@/components/range-tabs";
import { StatRow } from "@/components/stat-row";
import { listCatalog } from "@/lib/catalog";

export default async function Preview() {
  const books = (await listCatalog()).slice(0, 4);
  const points = Array.from({ length: 30 }, (_, i) => ({ date: `2026-11-${String((i % 28) + 1).padStart(2, "0")}`, count: (i * 7) % 9 }));
  return (
    <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-10 px-4 py-6 md:px-8 md:py-8">
      <PageHeader title="Dashboard" />
      <StatRow
        items={[
          { label: "Books", value: "242", context: "In the catalog" },
          { label: "Verified users", value: "18", context: "4 not verified yet" },
          { label: "Books downloaded", value: "64", context: "12 new in 30 days. 3 repeat saves" },
        ]}
      />
      <RangeTabs ranges={[7, 30, 90]} days={30} />
      <DownloadChart points={points} days={30} />
      <BarList items={[{ label: "Fiction", count: 106 }, { label: "Classics", count: 40 }]} />
      <h2 className="text-xl">Books</h2>
      <AdminBooksTable books={books} />
      <h2 className="text-xl">Users</h2>
      <AdminUsersFilters query="" />
      <AdminUsersTable
        rows={[
          { id: "1", name: "Dane Reyes", email: "d***@elibrary.local", role: "user", tier: "Registered", joined: "Nov 3, 2026", downloadsUsed: 3, downloadLimit: 10, status: "Active" },
          { id: "2", name: "Ada Admin", email: "a***@elibrary.local", role: "admin", tier: "Registered", joined: "Oct 1, 2026", downloadsUsed: 0, downloadLimit: 0, status: "Active" },
        ]}
      />
      <h2 className="text-xl">Downloads</h2>
      <AdminDownloadsTable rows={[{ id: "a", who: "Dane Reyes", book: "Moby-Dick", date: "2026-11-30T10:00:00Z", times: 2 }]} />
      <h2 className="text-xl">Activity</h2>
      <AdminAuditTable rows={[{ id: "a", at: "2026-11-30T10:00:00Z", admin: "Ada Admin", action: "Viewed account", target: "Dane Reyes" }]} />
    </main>
  );
}
