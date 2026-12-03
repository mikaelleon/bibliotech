import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Skeleton } from "@/components/Skeleton";
import Svg, { Path } from "react-native-svg";

import { COVER_VIEWBOX, coverArt, titleSize } from "@/lib/cover";
import { shortTitle } from "@/lib/title";
import type { Book } from "@/lib/types";
import { colors, font, radius } from "@/theme/tokens";

type BookCoverProps = {
  book: Book;
  decorative?: boolean;
};

export function BookCover({ book, decorative = false }: BookCoverProps) {
  const [width, setWidth] = useState(0);
  const scene = useMemo(() => coverArt(book), [book.id, book.title, book.category]);
  const title = shortTitle(book.title);
  const label = `Cover of ${book.title} by ${book.author}`;

  return (
    <View
      accessibilityRole={decorative ? undefined : "image"}
      accessibilityLabel={decorative ? undefined : label}
      accessibilityElementsHidden={decorative}
      importantForAccessibility={decorative ? "no-hide-descendants" : "yes"}
      onLayout={(event) => {
        const next = Math.round(event.nativeEvent.layout.width);
        if (next > 0 && next !== width) setWidth(next);
      }}
      style={styles.frame}
    >
      {width === 0 ? (
        <Skeleton style={styles.pending} />
      ) : (
        <View
          style={[
            styles.cover,
            {
              backgroundColor: scene.background,
              paddingTop: width * 0.11,
              paddingHorizontal: width * 0.09,
              paddingBottom: width * 0.09,
            },
          ]}
        >
          <Svg
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
            viewBox={COVER_VIEWBOX}
            preserveAspectRatio="xMidYMid slice"
          >
            {scene.shapes.map((shape, index) => (
              <Path
                key={index}
                d={shape.d}
                fill={shape.fill}
                fillRule="evenodd"
                stroke={shape.stroke}
                strokeWidth={shape.strokeWidth}
                strokeLinejoin="round"
              />
            ))}
          </Svg>
          <View style={{ alignItems: "center", gap: width * 0.04 }}>
            <Text
              numberOfLines={4}
              style={{
                color: scene.ink,
                fontFamily: font.serif,
                fontSize: width * (titleSize(title) / 100),
                lineHeight: width * (titleSize(title) / 100) * 1.1,
                textAlign: "center",
              }}
            >
              {title}
            </Text>
            {width >= 130 ? (
              <>
              <View
                style={{
                  width: width * 0.12,
                  height: Math.max(1, width * 0.008),
                  backgroundColor: scene.ink,
                  opacity: 0.55,
                }}
              />
              <Text
                numberOfLines={2}
                style={{
                  color: scene.ink,
                  fontFamily: font.sans,
                  fontSize: width * 0.056,
                  lineHeight: width * 0.056 * 1.35,
                  letterSpacing: width * 0.056 * 0.12,
                  textTransform: "uppercase",
                  textAlign: "center",
                }}
              >
                {book.author}
              </Text>
              </>
            ) : null}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: "100%",
  },
  pending: {
    width: "100%",
    aspectRatio: 2 / 3,
  },
  cover: {
    width: "100%",
    aspectRatio: 2 / 3,
    borderRadius: radius.cover,
    justifyContent: "flex-start",
    overflow: "hidden",
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 4,
  },
});
