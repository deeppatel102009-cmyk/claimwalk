import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  ZoomIn,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { ExploreModeSwitch, RealExplore, useExploreMode } from "@/src/components/RealExplore";
import { Button, Card, DemoTag, ErrorView, LoadingView, haptic } from "@/src/components/ui";
import { fmt, timeAgo, useAct, useApi } from "@/src/hooks";
import { usesNativeTabs } from "@/src/navigation";
import { F, makeStyles, R, S, ThemeColors, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";

const TYPE_ICON: Record<string, any> = { crystal: "diamond", relic: "hourglass", chest: "cube", landmark: "flag" };
const typeColor = (t: string, c: ThemeColors) => ({ crystal: c.brandSecondary, relic: c.xp, chest: c.coin, landmark: c.warning })[t] ?? c.brandSecondary;

export default function Explore() {
  const [mode, setMode] = useExploreMode();
  if (mode === null) return <LoadingView label="Loading explorer…" />;
  const sw = <ExploreModeSwitch mode={mode} onChange={setMode} />;
  return mode === "real" ? <RealExplore modeSwitch={sw} onUseDemo={() => setMode("demo")} /> : <DemoExplore modeSwitch={sw} />;
}

function Pulse({ color, size }: { color: string; size: number }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.out(Easing.quad) }), -1, false);
  }, [v]);
  const st = useAnimatedStyle(() => ({ opacity: 0.6 * (1 - v.value), transform: [{ scale: 1 + v.value * 1.2 }] }));
  return <Animated.View pointerEvents="none" style={[{ position: "absolute", width: size, height: size, borderRadius: size / 2, backgroundColor: color }, st]} />;
}

export function DemoExplore({ modeSwitch }: { modeSwitch: React.ReactNode }) {
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const params = useLocalSearchParams<{ focus?: string }>();
  const { width } = useWindowDimensions();
  const q = useApi<any>(["map"], "/map");
  const [selected, setSelected] = useState<string | null>(null);
  const [discovery, setDiscovery] = useState<any>(null);
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;

  useEffect(() => {
    if (params.focus) setSelected(params.focus);
  }, [params.focus]);

  const mapW = Math.min(width, 560) - S.lg * 2;
  const scale = q.data ? mapW / q.data.width : 0;
  const mapH = q.data ? q.data.height * scale : 0;

  const px = useSharedValue(-100);
  const py = useSharedValue(-100);
  useEffect(() => {
    if (!q.data) return;
    const first = px.value < 0;
    const tx = q.data.player.x * scale;
    const ty = q.data.player.y * scale;
    px.value = first ? tx : withTiming(tx, { duration: 900, easing: Easing.inOut(Easing.cubic) });
    py.value = first ? ty : withTiming(ty, { duration: 900, easing: Easing.inOut(Easing.cubic) });
  }, [q.data, scale, px, py]);
  const playerStyle = useAnimatedStyle(() => ({ transform: [{ translateX: px.value - 14 }, { translateY: py.value - 14 }] }));

  const move = useAct((target_id: string) => api("/map/move", { method: "POST", body: { target_id } }), (r) => {
    toast.show(r.new_area ? `New area discovered! Walked ${fmt(r.meters)} m` : `Walked ${fmt(r.meters)} m`, "success");
  });
  const claim = useAct((point_id: string) => api("/map/claim", { method: "POST", body: { point_id } }), (r) => {
    haptic("success");
    setDiscovery(r);
  });

  const point = useMemo(() => q.data?.points.find((p: any) => p.id === selected), [q.data, selected]);

  if (q.isLoading) return <LoadingView label="Scanning sector…" />;
  if (q.isError || !q.data) return <ErrorView message={(q.error as Error)?.message} onRetry={q.refetch} />;
  const m = q.data;
  const stepsNeeded = point ? Math.ceil(point.distance_m / m.meters_per_step) : 0;
  const budgetSteps = Math.floor(m.walk_budget_m / m.meters_per_step);

  return (
    <View style={s.root}>
      <View style={[s.header, { paddingTop: insets.top + S.sm }]}>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>Explore</Text>
          <Text style={s.sub} testID="explore-counters">
            Areas {m.discovered}/{m.total_territories} · Collected {m.history.length}/{m.points.length}
          </Text>
        </View>
        <DemoTag label="SIMULATED MAP" testID="explore-simulated-tag" />
      </View>
      {modeSwitch}

      <ScrollView contentContainerStyle={[s.content, { paddingBottom: bottomChrome + S.xl }]}>
        <View style={s.budget} testID="explore-walk-budget">
          <Ionicons name="footsteps" size={18} color={colors.brandSecondary} />
          <Text style={s.budgetText}>
            Walk range: <Text style={{ color: colors.brandSecondary }}>{fmt(m.walk_budget_m)} m</Text> ({fmt(budgetSteps)} steps left today)
          </Text>
          <Pressable testID="explore-add-steps-link" onPress={() => router.push("/activity")} hitSlop={10}>
            <Text style={s.link}>+ Steps</Text>
          </Pressable>
        </View>

        <View style={[s.map, { width: mapW, height: mapH }]} testID="explore-map">
          {m.territories.map((t: any) => (
            <View
              key={t.id}
              testID={`territory-${t.id}`}
              style={[
                s.tile,
                { left: t.x * scale, top: t.y * scale, width: t.w * scale, height: t.h * scale },
                !t.discovered && { backgroundColor: colors.fog },
                t.owned && { backgroundColor: "rgba(16,185,129,0.12)", borderColor: colors.brandPrimary },
              ]}
            >
              <Text style={[s.tileName, t.owned && { color: colors.brandSecondary }]} numberOfLines={1}>
                {t.discovered ? t.name : "Unexplored"}
              </Text>
              {t.owned && <Text style={s.tileLvl}>Lv{t.level}</Text>}
              {!t.discovered && <Ionicons name="cloud" size={18} color={colors.surfaceTertiary} style={{ alignSelf: "center", marginTop: "25%" }} />}
            </View>
          ))}
          <View pointerEvents="none" style={[s.river, { top: mapH * 0.38, width: mapW * 1.4, left: -mapW * 0.2 }]} />

          <Pressable
            testID="map-hq-marker"
            onPress={() => setSelected("hq")}
            style={[s.hq, { left: m.hq.x * scale - 16, top: m.hq.y * scale - 16 }, selected === "hq" && s.selectedRing]}
          >
            <Ionicons name="business" size={18} color={colors.onBrandPrimary} />
          </Pressable>

          {m.points.map((p: any) => {
            const col = p.status === "locked" ? colors.muted : p.status === "claimed" ? colors.surfaceTertiary : typeColor(p.type, colors);
            const live = p.status === "available" || p.status === "claimable";
            return (
              <Pressable
                key={p.id}
                testID={`map-point-${p.id}`}
                onPress={() => {
                  haptic();
                  setSelected(p.id);
                }}
                hitSlop={8}
                style={[s.markerWrap, { left: p.x * scale - 16, top: p.y * scale - 16 }]}
              >
                {live && <Pulse color={col} size={26} />}
                <View style={[s.marker, { backgroundColor: col, shadowColor: col }, selected === p.id && s.selectedRing]}>
                  <Ionicons
                    name={p.status === "locked" ? "lock-closed" : p.status === "claimed" ? "checkmark" : p.discovered ? TYPE_ICON[p.type] : "help"}
                    size={13}
                    color={colors.surface}
                  />
                </View>
              </Pressable>
            );
          })}

          <Animated.View pointerEvents="none" style={[s.playerWrap, playerStyle]} testID="map-player-marker">
            <Pulse color={colors.xp} size={28} />
            <View style={s.player}>
              <Ionicons name="walk" size={14} color={colors.onSurface} />
            </View>
          </Animated.View>
        </View>

        <Card testID="explore-panel" style={{ gap: S.sm }}>
          {selected === "hq" ? (
            <>
              <Text style={s.panelTitle}>Headquarters</Text>
              <Text style={s.sub}>Your base. Manage upgrades and coin production.</Text>
              <View style={s.btnRow}>
                <Button testID="explore-open-hq-button" label="Open HQ" icon="business" onPress={() => router.push("/hq")} style={{ flex: 1 }} />
                <Button
                  testID="explore-return-hq-button"
                  label="Walk back"
                  icon="return-down-back"
                  variant="secondary"
                  loading={move.isPending}
                  onPress={() => move.mutate("hq")}
                  style={{ flex: 1 }}
                />
              </View>
            </>
          ) : point ? (
            <>
              <View style={s.rowBetween}>
                <Text style={s.panelTitle} testID="explore-point-name">
                  {point.discovered || point.status === "claimed" ? point.name : "Unknown signal"}
                </Text>
                <Text style={[s.status, { color: point.status === "claimable" ? colors.brandSecondary : point.status === "locked" ? colors.warning : colors.muted }]} testID="explore-point-status">
                  {point.status.toUpperCase()}
                </Text>
              </View>
              <Text style={s.sub}>
                {fmt(point.distance_m)} m away · +{point.coins} coins · +{point.xp} XP
              </Text>
              {point.status === "claimable" && (
                <Button testID="explore-claim-button" label="Claim collectible" icon="sparkles" loading={claim.isPending} onPress={() => claim.mutate(point.id)} />
              )}
              {point.status === "available" &&
                (budgetSteps >= stepsNeeded ? (
                  <Button testID="explore-walk-button" label={`Walk here · ${fmt(stepsNeeded)} steps`} icon="walk" loading={move.isPending} onPress={() => move.mutate(point.id)} />
                ) : (
                  <>
                    <Text style={[s.sub, { color: colors.warning }]} testID="explore-need-steps">
                      Need {fmt(stepsNeeded - budgetSteps)} more steps to reach this point.
                    </Text>
                    <Button testID="explore-get-steps-button" label="Add demo steps" icon="add-circle" variant="secondary" onPress={() => router.push("/activity")} />
                  </>
                ))}
              {point.status === "locked" && (
                <Text style={[s.sub, { color: colors.warning }]} testID="explore-locked-text">
                  Locked — reach level {point.min_level} to claim.
                </Text>
              )}
              {point.status === "claimed" && <Text style={s.sub}>Already in your collection.</Text>}
            </>
          ) : (
            <Text style={s.sub} testID="explore-hint">
              Tap a glowing marker to inspect it. Walking uses today&apos;s (demo) step distance. Claim when within {m.claim_radius_m} m.
            </Text>
          )}
        </Card>

        <View style={s.legend}>
          {[
            ["Available", colors.brandSecondary],
            ["Locked", colors.muted],
            ["Owned area", colors.brandPrimary],
            ["You", colors.xp],
          ].map(([l, c]) => (
            <View key={l} style={s.legendItem}>
              <View style={[s.dot, { backgroundColor: c }]} />
              <Text style={s.small}>{l}</Text>
            </View>
          ))}
        </View>

        <Text style={s.section}>Collection history</Text>
        {m.history.length === 0 ? (
          <Text style={s.sub} testID="explore-history-empty">
            Nothing collected yet. Walk to a marker and claim it.
          </Text>
        ) : (
          m.history.map((h: any) => (
            <View key={h.id} style={s.histRow} testID={`history-${h.id}`}>
              <Ionicons name={TYPE_ICON[h.type]} size={18} color={typeColor(h.type, colors)} />
              <Text style={[s.body, { flex: 1 }]}>{h.name}</Text>
              <Text style={s.small}>
                +{h.coins} · {timeAgo(h.ts)}
              </Text>
            </View>
          ))
        )}
        <Text style={s.note}>{m.note} Real GPS will require location permission and will never show your exact position to other players.</Text>
      </ScrollView>

      <Modal visible={!!discovery} transparent animationType="fade" onRequestClose={() => setDiscovery(null)}>
        <View style={s.overlay}>
          {discovery && (
            <Animated.View entering={ZoomIn.springify()} style={s.discovery} testID="discovery-modal">
              <View style={s.discIcon}>
                <Ionicons name="sparkles" size={40} color={colors.onBrandPrimary} />
              </View>
              <Text style={s.discTitle}>Discovered!</Text>
              <Text style={s.discReward} testID="discovery-reward">
                +{discovery.coins} coins · +{discovery.xp} XP
              </Text>
              {discovery.new_territory && (
                <Text style={[s.sub, { color: colors.brandSecondary, textAlign: "center" }]} testID="discovery-territory">
                  You now own {discovery.territory_name}!
                </Text>
              )}
              <Button testID="discovery-close-button" label="Awesome" onPress={() => setDiscovery(null)} style={{ alignSelf: "stretch" }} />
            </Animated.View>
          )}
        </View>
      </Modal>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: S.lg, paddingBottom: S.md, borderBottomWidth: 1, borderBottomColor: c.border },
  title: { color: c.onSurface, fontFamily: F.display, fontSize: 24 },
  sub: { color: c.muted, fontFamily: F.body, fontSize: 13 },
  small: { color: c.muted, fontFamily: F.body, fontSize: 12 },
  body: { color: c.onSurface, fontFamily: F.semi, fontSize: 14 },
  link: { color: c.brandSecondary, fontFamily: F.bold, fontSize: 13 },
  content: { padding: S.lg, gap: S.md, alignItems: "center" },
  budget: { flexDirection: "row", alignItems: "center", gap: S.sm, alignSelf: "stretch", backgroundColor: c.card, borderRadius: R.md, padding: S.md, borderWidth: 1, borderColor: c.border },
  budgetText: { color: c.onSurfaceTertiary, fontFamily: F.semi, fontSize: 12, flex: 1 },
  map: { backgroundColor: c.mapBase, borderRadius: R.lg, overflow: "hidden", borderWidth: 1, borderColor: c.borderStrong },
  tile: { position: "absolute", borderWidth: 0.5, borderColor: "rgba(148,163,184,0.15)", padding: 4 },
  tileName: { color: c.muted, fontFamily: F.semi, fontSize: 10 },
  tileLvl: { color: c.brandSecondary, fontFamily: F.display, fontSize: 9 },
  river: { position: "absolute", height: 14, backgroundColor: c.river, opacity: 0.25, transform: [{ rotate: "-18deg" }] },
  hq: { position: "absolute", width: 32, height: 32, borderRadius: 8, backgroundColor: c.brandPrimary, alignItems: "center", justifyContent: "center", shadowColor: c.brandPrimary, shadowOpacity: 0.8, shadowRadius: 10, elevation: 6 },
  markerWrap: { position: "absolute", width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  marker: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", shadowOpacity: 0.9, shadowRadius: 8, shadowOffset: { width: 0, height: 0 }, elevation: 5 },
  selectedRing: { borderWidth: 2, borderColor: c.onSurface },
  playerWrap: { position: "absolute", left: 0, top: 0, width: 28, height: 28, alignItems: "center", justifyContent: "center" },
  player: { width: 22, height: 22, borderRadius: 11, backgroundColor: c.info, borderWidth: 2, borderColor: c.onSurface, alignItems: "center", justifyContent: "center" },
  panelTitle: { color: c.onSurface, fontFamily: F.display, fontSize: 18, flex: 1 },
  status: { fontFamily: F.bold, fontSize: 11, letterSpacing: 1 },
  rowBetween: { flexDirection: "row", alignItems: "center", gap: S.sm },
  btnRow: { flexDirection: "row", gap: S.sm },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: S.md, alignSelf: "stretch" },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  section: { color: c.onSurface, fontFamily: F.display, fontSize: 18, alignSelf: "stretch", marginTop: S.sm },
  histRow: { flexDirection: "row", alignItems: "center", gap: S.md, alignSelf: "stretch", backgroundColor: c.card, borderRadius: R.md, padding: S.md, borderWidth: 1, borderColor: c.border },
  note: { color: c.muted, fontFamily: F.body, fontSize: 11, alignSelf: "stretch" },
  overlay: { flex: 1, backgroundColor: c.scrim, alignItems: "center", justifyContent: "center", padding: S.xl },
  discovery: { backgroundColor: c.surfaceSecondary, borderRadius: R.lg, padding: S.xl, alignItems: "center", gap: S.md, width: "100%", maxWidth: 360, borderWidth: 1, borderColor: c.brandPrimary },
  discIcon: { width: 80, height: 80, borderRadius: 40, backgroundColor: c.brandPrimary, alignItems: "center", justifyContent: "center", shadowColor: c.brandPrimary, shadowOpacity: 0.9, shadowRadius: 24, elevation: 10 },
  discTitle: { color: c.onSurface, fontFamily: F.display, fontSize: 28 },
  discReward: { color: c.coin, fontFamily: F.display, fontSize: 18 },
}));
