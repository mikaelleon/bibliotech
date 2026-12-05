import { ArrowLeft, BookOpen } from "lucide-react-native";
import { Link, Redirect, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { BookCover } from "@/components/BookCover";
import { Button } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { ShelfButtons } from "@/components/ShelfButtons";
import { AddToLibraryModal } from "@/components/AddToLibraryModal";
import { SignUpPrompt, type ShelfKind } from "@/components/SignUpPrompt";
import { Toast, type ToastItem } from "@/components/Toast";
import { listMemberships, restoreMemberships } from "@/lib/collections";
import { DownloadActions } from "@/components/DownloadActions";
import { FadeIn } from "@/components/FadeIn";
import { TabBar } from "@/components/TabBar";
import { getBook } from "@/lib/books";
import { useCatalogBooks } from "@/lib/catalog";
import { GUEST_LIMIT } from "@/lib/quota";
import { useSession } from "@/lib/session";
import { colors, font } from "@/theme/tokens";
import * as Linking from "expo-linking";

export default function BookScreen() {
  const { session } = useSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  useCatalogBooks();
  const book = typeof id === "string" ? getBook(id) : undefined;

  if (session.kind === "none") return <Redirect href="/login" />;

  return (
    <SafeAreaView edges={["top"]} style={styles.safe}>
      {book ? <BookBody id={book.id} /> : <Missing />}
      <TabBar />
    </SafeAreaView>
  );
}

let toldAdd = false;

function BookBody({ id }: { id: string }) {
  const { session, favoriteIds, libraryIds, setFavorite, setInLibrary } = useSession();
  const [asking, setAsking] = useState<ShelfKind | null>(null);
  const [picking, setPicking] = useState(false);
  const [menu, setMenu] = useState(false);
  const [notice, setNotice] = useState<ToastItem | null>(null);
  const book = getBook(id);
  if (!book) return null;
  const summary = book.summaryShort ?? book.summary;
  const signedIn = session.kind === "user";
  const favorite = signedIn && favoriteIds.includes(book.id);
  const inLibrary = signedIn && libraryIds.includes(book.id);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Link href="/browse" asChild>
        <Pressable accessibilityRole="link" accessibilityLabel="Back to Browse" style={styles.back}>
          <ArrowLeft color={colors.muted} size={16} strokeWidth={1.5} />
          <Text style={styles.backLabel}>Back to Browse</Text>
        </Pressable>
      </Link>
      <FadeIn style={styles.cover}>
        <BookCover book={book} />
      </FadeIn>
      {/* The details settle in order once the cover is in: 80ms, then 30ms apart. */}
      <FadeIn start={settle} index={0}>
        <Text style={styles.title}>{book.title}</Text>
      </FadeIn>
      <FadeIn start={settle} index={1}>
        <Text style={styles.author}>{book.author}</Text>
      </FadeIn>
      <FadeIn start={settle} index={2} style={styles.meta}>
        <Meta term="Category" value={book.category} />
        <Meta term="Language" value={book.language} />
        <Meta term="License" value={book.license} />
        <View style={styles.metaRow}>
          <Text style={styles.term}>Source</Text>
          <Text
            accessibilityRole="link"
            onPress={() => void Linking.openURL(book.sourceUrl)}
            style={styles.source}
          >
            {book.sourceName}
          </Text>
        </View>
      </FadeIn>
      <FadeIn start={settle} index={3}>
        <Text style={styles.summary}>{summary}</Text>
      </FadeIn>
      <FadeIn start={settle} index={4} style={styles.actions}>
        <ShelfButtons
          signedIn={signedIn}
          inLibrary={inLibrary}
          favorite={favorite}
          onLibrary={() => {
            if (!signedIn) return;
            if (inLibrary) {
              setMenu(true);
              return;
            }
            void setInLibrary(book.id, true);
            const first = !toldAdd;
            toldAdd = true;
            setNotice({
              id: Date.now(),
              message: first ? "Added to Library. Adding doesn't use a download." : "Added to Library",
              actionLabel: "Add to collection",
              onAction: () => setPicking(true),
            });
          }}
          onFavorite={() => setFavorite(book.id, !favorite)}
          onLocked={setAsking}
        />
        <DownloadActions
          bookId={book.id}
          title={book.title}
          author={book.author}
          category={book.category}
          hasFile={book.hasFile}
          canDownload={(session.kind === "user" && session.role !== "admin") || session.kind === "guest"}
          guest={session.kind === "guest"}
          verified={session.kind === "user" ? session.verified : false}
          limit={session.kind === "user" ? session.downloadLimit : session.kind === "guest" ? GUEST_LIMIT : 0}
          resetsAt={session.kind === "user" ? session.resetsAt : null}
        />
      </FadeIn>
      <SignUpPrompt kind={asking} onClose={() => setAsking(null)} />
      <AddToLibraryModal
        visible={picking}
        userId={session.kind === "user" ? session.id : ""}
        bookIds={[book.id]}
        onClose={() => setPicking(false)}
      />
      {menu ? (
        <View style={styles.menu}>
          <Button label="Add to collection" variant="outline" onPress={() => { setMenu(false); setPicking(true); }} />
          <Button
            label="Remove from Library"
            onPress={() => {
              setMenu(false);
              void listMemberships([book.id]).then(async (memberships) => {
                const ok = await setInLibrary(book.id, false);
                if (!ok) return;
                const count = new Set(memberships.map((row) => row.collectionId)).size;
                setNotice({
                  id: Date.now(),
                  message: count === 0 ? "Removed from Library" : `Removed from Library and ${count === 1 ? "1 collection" : `${count} collections`}`,
                  actionLabel: "Undo",
                  onAction: () => {
                    void setInLibrary(book.id, true);
                    void restoreMemberships(memberships);
                  },
                });
              });
            }}
          />
          <Button label="Cancel" variant="outline" onPress={() => setMenu(false)} />
        </View>
      ) : null}
      <Toast item={notice} onDone={() => setNotice(null)} />
    </ScrollView>
  );
}

/** Delay before the detail column starts, so it follows the cover. */
const settle = 80;

function Meta({ term, value }: { term: string; value: string }) {
  return (
    <View style={styles.metaRow}>
      <Text style={styles.term}>{term}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

function Missing() {
  return (
    <View style={styles.missing}>
      <EmptyState
        icon={<BookOpen color={colors.muted} size={24} strokeWidth={1.5} />}
        title="This book isn’t in the library"
        action={<Button label="Back to Browse" href="/browse" variant="outline" />}
      >
        It may have been removed.
      </EmptyState>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 32,
  },
  back: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
  },
  backLabel: {
    fontFamily: font.sans,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  cover: {
    width: 192,
    marginTop: 8,
  },
  title: {
    marginTop: 24,
    fontFamily: font.serif,
    fontSize: 32,
    lineHeight: 40,
    color: colors.ink,
  },
  author: {
    marginTop: 4,
    fontFamily: font.sans,
    fontSize: 16,
    lineHeight: 24,
    color: colors.muted,
  },
  meta: {
    marginTop: 16,
  },
  metaRow: {
    flexDirection: "row",
    gap: 24,
    marginBottom: 8,
  },
  term: {
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink,
  },
  value: {
    flex: 1,
    fontFamily: font.sans,
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink,
  },
  source: {
    flex: 1,
    fontFamily: font.sans,
    fontSize: 14,
    lineHeight: 20,
    color: colors.atext,
    textDecorationLine: "underline",
  },
  summary: {
    marginTop: 16,
    fontFamily: font.sans,
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink,
  },
  actions: {
    marginTop: 16,
    gap: 8,
  },
  menu: {
    marginTop: 12,
    gap: 8,
  },
  missing: {
    flex: 1,
    padding: 16,
    justifyContent: "center",
  },
});
