import { Ionicons } from "@react-native-vector-icons/ionicons";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { ComponentProps, PropsWithChildren, ReactNode, useEffect } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleProp,
  Text,
  View,
  ViewStyle,
} from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { F, makeStyles, R, S, ThemeColors, useTheme } from "@/src/theme";

export type IconName = ComponentProps<typeof Ionicons>["name"];

export const haptic = (kind: "light" | "success" | "heavy" = "light") => {
  if (Platform.OS === "web") return;
  if (kind === "success") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  else Haptics.impactAsync(kind === "heavy" ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light);
};

type BtnProps = {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  small?: boolean;
  testID: string;
  style?: StyleProp<ViewStyle>;
};

export function Button({ label, onPress, variant = "primary", icon, loading, disabled, small, testID, style }: BtnProps) {
  const s = useStyles();
  const { colors } = useTheme();
  const bg = { primary: colors.brandPrimary, secondary: colors.surfaceTertiary, danger: colors.error, ghost: "transparent" }[variant];
  const fg = { primary: colors.onBrandPrimary, secondary: colors.onSurface, danger: colors.onSurface, ghost: colors.brandSecondary }[variant];
  const off = disabled || loading;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      disabled={off}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [
        s.btn,
        small && s.btnSmall,
        { backgroundColor: bg, opacity: off ? 0.45 : 1 },
        variant === "ghost" && { borderWidth: 1, borderColor: colors.borderStrong },
        pressed && { transform: [{ scale: 0.97 }] },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={small ? 16 : 18} color={fg} />}
          <Text numberOfLines={1} style={[s.btnText, small && { fontSize: 13 }, { color: fg }]}>
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

export function Card({ children, style, testID, glow }: PropsWithChildren<{ style?: StyleProp<ViewStyle>; testID?: string; glow?: boolean }>) {
  const s = useStyles();
  return (
    <View testID={testID} style={[s.card, glow && s.cardGlow, style]}>
      {children}
    </View>
  );
}

export function ProgressBar({ value, max, color, height = 8, testID }: { value: number; max: number; color?: string; height?: number; testID?: string }) {
  const { colors } = useTheme();
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  const w = useSharedValue(0);
  useEffect(() => {
    w.value = withTiming(pct, { duration: 600 });
  }, [pct, w]);
  const st = useAnimatedStyle(() => ({ width: `${w.value}%` }));
  return (
    <View testID={testID} style={{ height, borderRadius: height, backgroundColor: colors.surfaceTertiary, overflow: "hidden" }}>
      <Animated.View style={[{ height, borderRadius: height, backgroundColor: color ?? colors.brandPrimary }, st]} />
    </View>
  );
}

export function DemoTag({ label = "DEMO", testID }: { label?: string; testID?: string }) {
  const s = useStyles();
  return (
    <View testID={testID} style={s.demo}>
      <Text style={s.demoText}>{label}</Text>
    </View>
  );
}

export function Pill({ icon, label, color, testID, onPress }: { icon: IconName; label: string; color: string; testID: string; onPress?: () => void }) {
  const s = useStyles();
  return (
    <Pressable testID={testID} onPress={onPress} disabled={!onPress} style={({ pressed }) => [s.pill, pressed && { opacity: 0.8 }]}>
      <Ionicons name={icon} size={14} color={color} />
      <Text style={s.pillText}>{label}</Text>
    </Pressable>
  );
}

export function SectionHeader({ title, action, onAction, testID }: { title: string; action?: string; onAction?: () => void; testID?: string }) {
  const s = useStyles();
  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>{title}</Text>
      {action && onAction && (
        <Pressable testID={testID} onPress={onAction} hitSlop={12}>
          <Text style={s.sectionAction}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

/** Sticky header for stack (non-tab) screens. */
export function ScreenHeader({ title, subtitle, right, back = true }: { title: string; subtitle?: string; right?: ReactNode; back?: boolean }) {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <View style={[s.header, { paddingTop: insets.top + S.sm }]}>
      {back && (
        <Pressable
          testID="header-back-button"
          accessibilityLabel="Go back"
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
          style={s.backBtn}
        >
          <Ionicons name="chevron-back" size={24} color={colors.onSurface} />
        </Pressable>
      )}
      <View style={{ flex: 1 }}>
        <Text style={s.headerTitle} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? <Text style={s.headerSub}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

export function LoadingView({ label = "Loading…" }: { label?: string }) {
  const s = useStyles();
  const { colors } = useTheme();
  return (
    <View testID="loading-view" style={s.center}>
      <ActivityIndicator size="large" color={colors.brandPrimary} />
      <Text style={s.muted}>{label}</Text>
    </View>
  );
}

export function ErrorView({ message, onRetry }: { message?: string; onRetry: () => void }) {
  const s = useStyles();
  const { colors } = useTheme();
  return (
    <View testID="error-view" style={s.center}>
      <Ionicons name="cloud-offline" size={40} color={colors.error} />
      <Text style={s.errText}>{message ?? "Something went wrong"}</Text>
      <Button testID="error-retry-button" label="Retry" icon="refresh" onPress={onRetry} variant="secondary" />
    </View>
  );
}

export function EmptyView({ icon, text, testID }: { icon: IconName; text: string; testID?: string }) {
  const s = useStyles();
  const { colors } = useTheme();
  return (
    <View testID={testID} style={s.empty}>
      <Ionicons name={icon} size={28} color={colors.muted} />
      <Text style={s.muted}>{text}</Text>
    </View>
  );
}

export function Sheet({ visible, onClose, children, testID }: PropsWithChildren<{ visible: boolean; onClose: () => void; testID?: string }>) {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={s.sheetWrap}>
        <Pressable testID="sheet-backdrop" style={s.backdrop} onPress={onClose} />
        <View testID={testID} style={[s.sheet, { paddingBottom: insets.bottom + S.lg }]}>
          <View style={s.grabber} />
          {children}
        </View>
      </View>
    </Modal>
  );
}

// ------------------------------------------------------------------ avatars
export const AVATAR_IMAGES = [
  "https://images.unsplash.com/photo-1740252117027-4275d3f84385?w=200&q=70",
  "https://images.unsplash.com/photo-1740252117013-4fb21771e7ca?w=200&q=70",
  "https://images.unsplash.com/photo-1740252117012-bb53ad05e370?w=200&q=70",
];
const AVATAR_ICONS: IconName[] = ["rocket", "flame", "leaf"];

export function frameColor(frame: string | null | undefined, c: ThemeColors) {
  return frame === "v_frame_gold" ? c.frameGold : frame === "v_frame_ion" ? c.frameIon : frame === "v_frame_neon" ? c.frameNeon : null;
}

export function Avatar({
  avatar,
  name,
  color,
  size = 44,
  frame,
  testID,
}: {
  avatar?: number | null;
  name: string;
  color?: string;
  size?: number;
  frame?: string | null;
  testID?: string;
}) {
  const { colors } = useTheme();
  const ring = frameColor(frame, colors);
  const inner = size - (ring ? 6 : 0);
  let content: ReactNode;
  if (avatar !== undefined && avatar !== null && avatar < 3) {
    content = <Image source={{ uri: AVATAR_IMAGES[avatar] }} style={{ width: inner, height: inner, borderRadius: inner / 2 }} contentFit="cover" transition={200} />;
  } else if (avatar !== undefined && avatar !== null) {
    content = (
      <View style={{ width: inner, height: inner, borderRadius: inner / 2, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name={AVATAR_ICONS[avatar - 3] ?? "person"} size={inner * 0.5} color={colors.brandSecondary} />
      </View>
    );
  } else {
    content = (
      <View style={{ width: inner, height: inner, borderRadius: inner / 2, backgroundColor: color ?? colors.surfaceTertiary, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: colors.onBrandPrimary, fontFamily: F.display, fontSize: inner * 0.4 }}>{name.slice(0, 1).toUpperCase()}</Text>
      </View>
    );
  }
  return (
    <View
      testID={testID}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: ring ? 3 : 0,
        borderColor: ring ?? "transparent",
      }}
    >
      {content}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  btn: {
    minHeight: 48,
    borderRadius: R.md,
    paddingHorizontal: S.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: S.sm,
  },
  btnSmall: { minHeight: 40, paddingHorizontal: S.md },
  btnText: { fontFamily: F.bold, fontSize: 15, letterSpacing: 0.3 },
  card: { backgroundColor: c.card, borderRadius: R.lg, padding: S.lg, borderWidth: 1, borderColor: c.border },
  cardGlow: { borderColor: c.brandTertiary, shadowColor: c.brandPrimary, shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 0 }, elevation: 4 },
  demo: { backgroundColor: "rgba(245,158,11,0.15)", borderColor: c.warning, borderWidth: 1, borderRadius: R.pill, paddingHorizontal: 8, paddingVertical: 2, alignSelf: "flex-start" },
  demoText: { color: c.warning, fontFamily: F.bold, fontSize: 10, letterSpacing: 0.8 },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: c.surfaceSecondary, borderRadius: R.pill, paddingHorizontal: 12, minHeight: 32 },
  pillText: { color: c.onSurface, fontFamily: F.bold, fontSize: 13 },
  section: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: S.xl, marginBottom: S.md },
  sectionTitle: { color: c.onSurface, fontFamily: F.display, fontSize: 18, letterSpacing: 0.3 },
  sectionAction: { color: c.brandSecondary, fontFamily: F.semi, fontSize: 14 },
  header: { flexDirection: "row", alignItems: "center", gap: S.sm, paddingHorizontal: S.lg, paddingBottom: S.md, backgroundColor: c.surface, borderBottomWidth: 1, borderBottomColor: c.border },
  backBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center", marginLeft: -S.sm },
  headerTitle: { color: c.onSurface, fontFamily: F.display, fontSize: 22 },
  headerSub: { color: c.muted, fontFamily: F.body, fontSize: 12, marginTop: 2 },
  center: { flex: 1, backgroundColor: c.surface, alignItems: "center", justifyContent: "center", gap: S.md, padding: S.xl },
  muted: { color: c.muted, fontFamily: F.body, fontSize: 14, textAlign: "center" },
  errText: { color: c.onSurface, fontFamily: F.semi, fontSize: 15, textAlign: "center" },
  empty: { alignItems: "center", gap: S.sm, padding: S.xl, backgroundColor: c.card, borderRadius: R.lg, borderWidth: 1, borderColor: c.border, borderStyle: "dashed" },
  sheetWrap: { flex: 1, justifyContent: "flex-end" },
  backdrop: { ...({ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const), backgroundColor: c.scrim },
  sheet: { backgroundColor: c.surfaceSecondary, borderTopLeftRadius: R.lg, borderTopRightRadius: R.lg, padding: S.lg, gap: S.md, maxHeight: "90%" },
  grabber: { width: 40, height: 4, borderRadius: 2, backgroundColor: c.surfaceTertiary, alignSelf: "center", marginBottom: S.sm },
}));
