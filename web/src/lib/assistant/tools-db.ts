import "server-only";

import { createClient } from "@supabase/supabase-js";

import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/env";
import { cleanTitle } from "@/lib/title";

import { safeTerm, type BookRecord, type SearchQuery, type ToolBackend } from "./tools";

type Row = {
  slug: string;
  title: string;
  author: string;
  category: string;
  language: string | null;
  published: string | null;
  summary: string;
  summary_short: string | null;
  license: string | null;
};

const COLUMNS = "slug, title, author, category, language, published, summary, summary_short, license";
const FETCH_CAP = 40;

function toRecord(row: Row, full: boolean): BookRecord {
  return {
    slug: row.slug,
    title: cleanTitle(row.title),
    author: row.author,
    category: row.category,
    language: row.language ?? "English",
    published: row.published ?? undefined,
    summary: full ? row.summary || row.summary_short || "" : row.summary_short?.trim() || row.summary,
    license: row.license ?? undefined,
  };
}

/**
 * Live reads of the `books` table with the publishable key (`books_select_all` makes it public), so
 * this works for cookie and Bearer callers alike. The search runs in Postgres on every call, so a
 * book added a second ago is found; nothing here is the 60 second catalog cache.
 */
export function createDbBackend(): ToolBackend {
  const supabase = createClient(supabaseUrl(), supabasePublishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  return {
    async search(query: SearchQuery) {
      let request = supabase.from("books").select(COLUMNS);
      const terms = query.terms.map(safeTerm).filter(Boolean);
      if (terms.length) {
        // Any term may match in any of the four text columns. `safeTerm` leaves no comma, parenthesis
        // or wildcard that could change the filter's meaning.
        request = request.or(
          terms.flatMap((t) => [`title.ilike.%${t}%`, `author.ilike.%${t}%`, `category.ilike.%${t}%`, `summary.ilike.%${t}%`]).join(","),
        );
      }
      const category = query.category && safeTerm(query.category);
      const author = query.author && safeTerm(query.author);
      const language = query.language && safeTerm(query.language);
      if (category) request = request.ilike("category", `%${category}%`);
      if (author) request = request.ilike("author", `%${author}%`);
      if (language) request = request.ilike("language", `%${language}%`);
      const { data, error } = await request.order("title", { ascending: true }).limit(FETCH_CAP);
      if (error) throw new Error("search_failed");
      return ((data ?? []) as Row[]).map((row) => toRecord(row, false));
    },

    async find(ref: string) {
      const bySlug = await supabase.from("books").select(COLUMNS).eq("slug", ref).maybeSingle();
      if (bySlug.error) throw new Error("find_failed");
      if (bySlug.data) return toRecord(bySlug.data as Row, true);
      const title = safeTerm(ref);
      if (!title) return null;
      const byTitle = await supabase
        .from("books")
        .select(COLUMNS)
        .ilike("title", `%${title}%`)
        .order("title", { ascending: true })
        .limit(1);
      if (byTitle.error) throw new Error("find_failed");
      const row = (byTitle.data ?? [])[0] as Row | undefined;
      return row ? toRecord(row, true) : null;
    },

    async categories() {
      const { data, error } = await supabase.from("books").select("category");
      if (error) throw new Error("categories_failed");
      const counts = new Map<string, number>();
      for (const row of (data ?? []) as { category: string }[]) counts.set(row.category, (counts.get(row.category) ?? 0) + 1);
      return [...counts.entries()].map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count);
    },
  };
}
