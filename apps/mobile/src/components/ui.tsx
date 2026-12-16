import { useRef, type ReactNode } from "react";
import { Animated, Platform, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle, type RefreshControlProps } from "react-native";
import { BlurView } from "expo-blur";
import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { LinearGradient } from "expo-linear-gradient";
import { Feather } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { formatINR } from "@fin/shared";
import { Spacing, TabBarInset, useTheme } from "@/constants/theme";

type FeatherName = keyof typeof Feather.glyphMap;

/** Soft colored light behind everything: the thing the glass picks up. */
export function Aurora() {
  const t = useTheme();
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: t.bg }]} pointerEvents="none">
      <LinearGradient colors={[t.aurora[0], "transparent"]} start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 0.7 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={["transparent", t.aurora[2]]} start={{ x: 0.2, y: 0.4 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={[t.aurora[1], "transparent"]} start={{ x: 1, y: 0 }} end={{ x: 0.3, y: 0.5 }} style={StyleSheet.absoluteFill} />
    </View>
  );
}

/** A glass panel. Uses the real iOS Liquid Glass material when the device has it, otherwise a blurred translucent fill. */
export function Glass({ children, style, radius = 22, interactive = false }: { children?: ReactNode; style?: StyleProp<ViewStyle>; radius?: number; interactive?: boolean }) {
  const t = useTheme();
  if (Platform.OS === "ios" && isLiquidGlassAvailable()) {
    return (
      <GlassView glassEffectStyle="regular" isInteractive={interactive} style={[{ borderRadius: radius, overflow: "hidden" }, style]}>
        {children}
      </GlassView>
    );
  }
  return (
    <View style={[{ borderRadius: radius, overflow: "hidden", borderWidth: StyleSheet.hairlineWidth, borderColor: t.edge }, style]}>
      <BlurView intensity={t.dark ? 40 : 55} tint={t.dark ? "dark" : "light"} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: t.glassFill }]} pointerEvents="none" />
      {/* bright top edge, the "specular" line */}
      <View pointerEvents="none" style={{ position: "absolute", top: 0, left: radius * 0.6, right: radius * 0.6, height: 1, backgroundColor: t.edge }} />
      {/* Content gets its own positioned wrapper so it always paints above the decorative layers. */}
      <View>{children}</View>
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Glass style={style}>
      <View style={{ padding: Spacing.three }}>{children}</View>
    </Glass>
  );
}

/** Scrolling page on the aurora, padded for the safe area and the tab bar. */
export function Screen({ title, subtitle, children, refreshControl }: { title: string; subtitle?: string; children: ReactNode; refreshControl?: React.ReactElement<RefreshControlProps> }) {
  return (
    <View style={{ flex: 1 }}>
      <Aurora />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          refreshControl={refreshControl}
          contentContainerStyle={{ padding: Spacing.three, paddingBottom: TabBarInset + Spacing.four, gap: Spacing.three }}>
          <View style={{ gap: 2, paddingTop: Spacing.two }}>
            <H1>{title}</H1>
            {subtitle ? <Body muted>{subtitle}</Body> : null}
          </View>
          {children}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const display = Platform.select({ ios: "ui-rounded", default: undefined });

export function H1({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text accessibilityRole="header" style={{ color: t.ink, fontSize: 30, fontWeight: "700", letterSpacing: -0.6, fontFamily: display }}>{children}</Text>;
}
export function H2({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useTheme();
  return <Text accessibilityRole="header" style={[{ color: t.ink, fontSize: 18, fontWeight: "700", letterSpacing: -0.3, fontFamily: display }, style]}>{children}</Text>;
}
export function Body({ children, muted, small, style, ...rest }: { children: ReactNode; muted?: boolean; small?: boolean; style?: StyleProp<TextStyle> } & Omit<React.ComponentProps<typeof Text>, "style" | "children">) {
  const t = useTheme();
  return (
    <Text {...rest} style={[{ color: muted ? t.ink2 : t.ink, fontSize: small ? 13 : 15, lineHeight: small ? 18 : 21 }, style]}>
      {children}
    </Text>
  );
}

export function Money({ paise, signed, size = 16, style }: { paise: number; signed?: boolean; size?: number; style?: StyleProp<TextStyle> }) {
  const t = useTheme();
  const color = signed ? (paise > 0 ? t.credit : paise < 0 ? t.stamp : t.ink) : t.ink;
  const text = (signed && paise > 0 ? "+" : signed && paise < 0 ? "−" : "") + formatINR(signed ? Math.abs(paise) : paise);
  return <Text style={[{ color, fontSize: size, fontWeight: "700", fontVariant: ["tabular-nums"], fontFamily: display }, style]}>{text}</Text>;
}

/** A button that springs on press, like a native one. */
export function Button({ label, onPress, icon, kind = "primary", disabled, loading }: { label: string; onPress: () => void; icon?: FeatherName; kind?: "primary" | "glass" | "danger"; disabled?: boolean; loading?: boolean }) {
  const t = useTheme();
  const scale = useRef(new Animated.Value(1)).current;
  const spring = (to: number) => Animated.spring(scale, { toValue: to, useNativeDriver: true, speed: 40, bounciness: 8 }).start();
  const filled = kind !== "glass";
  const bg = kind === "danger" ? t.stamp : t.bank;
  const fg = filled ? t.onBank : t.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled || loading) }}
      disabled={disabled || loading}
      onPress={onPress}
      onPressIn={() => spring(0.96)}
      onPressOut={() => spring(1)}>
      <Animated.View style={{ transform: [{ scale }], opacity: disabled ? 0.5 : 1 }}>
        <Glass radius={999} interactive style={filled ? { backgroundColor: bg } : undefined}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 13, paddingHorizontal: 20, backgroundColor: filled ? bg : "transparent" }}>
            {icon ? <Feather name={icon} size={16} color={fg} /> : null}
            <Text style={{ color: fg, fontSize: 15, fontWeight: "600" }}>{loading ? "Please wait…" : label}</Text>
          </View>
        </Glass>
      </Animated.View>
    </Pressable>
  );
}

export function ProgressBar({ pct, tone = "bank" }: { pct: number; tone?: "bank" | "amber" | "stamp" }) {
  const t = useTheme();
  const color = tone === "stamp" ? t.stamp : tone === "amber" ? t.amber : t.bank;
  return (
    <View style={{ height: 9, borderRadius: 999, backgroundColor: t.rule, overflow: "hidden" }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}>
      <View style={{ width: `${Math.max(2, Math.min(100, pct))}%`, height: "100%", borderRadius: 999, backgroundColor: color }} />
    </View>
  );
}

/** Rounded colored tile with a Feather icon, for categories and accounts. */
export function IconTile({ name, hue = 0, size = 34 }: { name: FeatherName; hue?: number; size?: number }) {
  const t = useTheme();
  const color = t.cats[hue % t.cats.length];
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, alignItems: "center", justifyContent: "center", backgroundColor: color + "26", borderWidth: StyleSheet.hairlineWidth, borderColor: color + "55" }}>
      <Feather name={name} size={size * 0.52} color={color} />
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: "row", alignItems: "center", gap: 12 }, style]}>{children}</View>;
}

export function ErrorNote({ message }: { message: string | null }) {
  const t = useTheme();
  return message ? <Text accessibilityRole="alert" style={{ color: t.stamp, fontSize: 13 }}>{message}</Text> : null;
}
