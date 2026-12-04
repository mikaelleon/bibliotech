import { useRouter } from "expo-router";
import {
  Baby,
  BookOpen,
  Briefcase,
  Cpu,
  Feather,
  FlaskConical,
  GraduationCap,
  Hourglass,
  Landmark,
  LayoutGrid,
  Lightbulb,
  type LucideIcon,
} from "lucide-react-native";
import { Animated, Pressable, ScrollView, StyleSheet, Text } from "react-native";

import { usePressScale } from "@/hooks/use-press-scale";
import { CATEGORIES, type Category } from "@/lib/types";
import { colors, font, radius } from "@/theme/tokens";

type CategoryFilterProps = {
  selected?: string;
};

const ICONS: Record<string, LucideIcon> = {
  All: LayoutGrid,
  Fiction: BookOpen,
  Classics: Landmark,
  Philosophy: Lightbulb,
  History: Hourglass,
  Science: FlaskConical,
  Technology: Cpu,
  Business: Briefcase,
  Poetry: Feather,
  Children: Baby,
  Education: GraduationCap,
};

export function CategoryFilter({ selected }: CategoryFilterProps) {
  const router = useRouter();
  const current = CATEGORIES.includes(selected as Category) ? selected : "All";
  const options = ["All", ...CATEGORIES];

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      style={styles.scroller}
      contentContainerStyle={styles.row}
    >
      {options.map((option) => {
        const on = option === current;
        return (
          <Chip
            key={option}
            label={option}
            on={on}
            onPress={() => router.setParams({ category: option === "All" ? "" : option })}
          />
        );
      })}
    </ScrollView>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const press = usePressScale();
  const Icon = ICONS[label] ?? BookOpen;
  return (
    <Animated.View style={{ transform: [{ scale: press.scale }] }}>
      <Pressable
        {...press.handlers}
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected: on }}
        onPress={onPress}
        style={[styles.chip, on && styles.chipOn]}
      >
        <Icon size={20} strokeWidth={1.5} color={on ? colors.onPrimary : colors.ink} />
        {on ? <Text style={[styles.label, styles.labelOn]}>{label}</Text> : null}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  scroller: {
    marginHorizontal: -16,
    marginTop: 24,
    marginBottom: 24,
    flexGrow: 0,
  },
  row: {
    gap: 8,
    paddingHorizontal: 16,
  },
  chip: {
    minHeight: 44,
    minWidth: 44,
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: radius.panel,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  chipOn: {
    backgroundColor: colors.primary,
  },
  label: {
    fontFamily: font.sans,
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink,
  },
  labelOn: {
    color: colors.onPrimary,
  },
});
