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
        <View style={[styles.cover, { backgroundColor: scene.background }]}>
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
          {/* Title band: the top 36% of the right column, text on its bottom edge. */}
          <View
            style={{
              position: "absolute",
              top: 0,
              left: width * 0.25,
              width: width * 0.75,
              height: width * 1.5 * 0.36,
              justifyContent: "flex-end",
              gap: width * 0.03,
              paddingLeft: width * 0.08,
              paddingRight: width * 0.07,
              paddingBottom: width * 0.06,
            }}
          >
            <Text
              numberOfLines={4}
              style={{
                color: scene.titleColor,
                fontFamily: font.title,
                fontSize: width * (titleSize(title) / 100),
                lineHeight: width * (titleSize(title) / 100) * 1.14,
                letterSpacing: -width * (titleSize(title) / 100) * 0.01,
              }}
            >
              {title}
            </Text>
            {width >= 150 ? (
              <Text
                numberOfLines={2}
                style={{
                  color: scene.authorColor,
                  fontFamily: font.title,
                  fontSize: width * 0.044,
                  lineHeight: width * 0.044 * 1.3,
                }}
              >
                {book.author}
              </Text>
            ) : null}
          </View>
          {/* Series line down the white strip, reading top to bottom. */}
          {width >= 150 ? (
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                top: width * 1.5 * 0.41 + width * 0.2 - width * 0.02,
                left: width * 0.125 - width * 0.2,
                width: width * 0.4,
                height: width * 0.04,
                alignItems: "flex-start",
                justifyContent: "center",
                transform: [{ rotate: "90deg" }],
              }}
            >
              <Text
                numberOfLines={1}
                style={{
                  color: scene.titleColor,
                  fontFamily: font.sans,
                  fontSize: width * 0.029,
                  letterSpacing: width * 0.029 * 0.32,
                  textTransform: "uppercase",
                }}
              >
                Bibliotech · {book.category}
              </Text>
            </View>
          ) : null}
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
    overflow: "hidden",
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 4,
  },
});
