import { Ionicons } from "@react-native-vector-icons/ionicons";
import * as Location from "expo-location";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Linking, Modal, Pressable, ScrollView, Text, View } from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import RealMap, { RealPoint } from "@/src/components/RealMap";
import { Button, Card, haptic } from "@/src/components/ui";
import { fmt, timeAgo, useAct } from "@/src/hooks";
import { usesNativeTabs } from "@/src/navigation";
import { F, makeStyles, R, S, ThemeColors, useTheme } from "@/src/theme";
import { storage } from "@/src/utils/storage";

type Mode = "real" | "demo";
const MODE_KEY = "explore_mode";
const ICON: Record<string, any> = { crystal: "diamond", relic: "hourglass", chest: "cube", landmark: "flag" };
const typeColor = (t: string, c: ThemeColors) => ({ crystal: c.brandSecondary, relic: c.xp, chest: c.coin, landmark: c.warning })[t] ?? c.brandSecondary;

export function useExploreMode(): [Mode | null, (m: Mode) => void] {
  const [mode, setMode] = useState<Mode | null>(null);
  useEffect(() => {
    storage.getItem<Mode>(MODE_KEY, "real").then(setMode);
  }, []);
  const set = useCallback((m: Mode) => {
    setMode(m);
    storage.setItem(MODE_KEY, m);
  }, []);
  return [mode, set];
}

export function ExploreModeSwitch({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) {
  const s = useStyles();
  const { colors } = useTheme();
  return (
    <View style={s.switchWrap}>
      <View style={s.seg}>
        {(["real", "demo"] as const).map((m) => (
          <Pressable key={m} testID={`explore-mode-${m}`} onPress={() => onChange(m)} style={[s.segBtn, mode === m && s.segOn]}>
            <Ionicons name={m === "real" ? "earth" : "game-controller"} size={16} color={mode === m ? colors.onBrandPrimary : colors.muted} />
            <Text style={[s.segText, mode === m && { color: colors.onBrandPrimary }]}>{m === "real" ? "Real world" : "Demo map"}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000;
  const toR = (d: number) => (d * Math.PI) / 180;
  const dLat = toR(b.lat - a.lat);
  const dLng = toR(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

type Perm = "checking" | "undetermined" | "denied" | "blocked" | "granted" | "services_off";

export function RealExplore({ modeSwitch, onUseDemo }: { modeSwitch: React.ReactNode; onUseDemo: () => void }) {
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;
  const [perm, setPerm] = useState<Perm>("checking");
  const [fix, setFix] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [data, setData] = useState<any>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [discovery, setDiscovery] = useState<any>(null);
  const lastFetch = useRef<{ lat: number; lng: number; ts: number } | null>(null);

  const checkPerm = useCallback(async () => {
    const r = await Location.getForegroundPermissionsAsync();
    if (r.granted) {
      const on = await Location.hasServicesEnabledAsync().catch(() => true);
      setPerm(on ? "granted" : "services_off");
    } else if (r.status === "undetermined") setPerm("undetermined");
    else setPerm(r.canAskAgain ? "denied" : "blocked");
  }, []);

  useEffect(() => {
    checkPerm();
    const sub = AppState.addEventListener("change", (st) => st === "active" && checkPerm());
    return () => sub.remove();
  }, [checkPerm]);

  const request = async () => {
    const r = await Location.requestForegroundPermissionsAsync();
    if (r.granted) setPerm("granted");
    else setPerm(r.canAskAgain ? "denied" : "blocked");
  };

  const fetchNearby = useCallback(async (f: { lat: number; lng: number; accuracy: number }) => {
    try {
      const r = await api("/real/nearby", { method: "POST", body: { lat: f.lat, lng: f.lng, accuracy: f.accuracy } });
      setData(r);
      setLoadErr(null);
      lastFetch.current = { lat: f.lat, lng: f.lng, ts: Date.now() };
    } catch (e: any) {
      setLoadErr(e.message);
    }
  }, []);

  // live position while this screen is open (foreground only, never in background)
  useEffect(() => {
    if (perm !== "granted") return;
    let sub: Location.LocationSubscription | null = null;
    let cancelled = false;
    (async () => {
      try {
        sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, distanceInterval: 5, timeInterval: 4000 }, (loc) => {
          if (cancelled) return;
          const f = { lat: loc.coords.latitude, lng: loc.coords.longitude, accuracy: loc.coords.accuracy ?? 999 };
          setFix(f);
          const lf = lastFetch.current;
          if (!lf || haversine(lf, f) > 60 || Date.now() - lf.ts > 60000) fetchNearby(f);
        });
      } catch (e: any) {
        setLoadErr(e?.message ?? "Couldn't read your location");
      }
    })();
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [perm, fetchNearby]);

  // refresh periodically even when standing still
  const fixRef = useRef(fix);
  fixRef.current = fix;
  useEffect(() => {
    if (perm !== "granted") return;
    const t = setInterval(() => fixRef.current && fetchNearby(fixRef.current), 60000);
    return () => clearInterval(t);
  }, [perm, fetchNearby]);

  const points: (RealPoint & { coins: number; xp: number; distance: number })[] = useMemo(() => {
    if (!data) return [];
    return data.points
      .map((p: any) => ({ ...p, distance: fix ? haversine(fix, p) : p.distance_m }))
      .sort((a: any, b: any) => (a.status === "claimed" ? 1 : 0) - (b.status === "claimed" ? 1 : 0) || a.distance - b.distance);
  }, [data, fix]);
  const radius = data?.claim_radius_m ?? 40;
  const sel = points.find((p) => p.id === selected) ?? null;

  const claim = useAct(
    (id: string) => api("/real/claim", { method: "POST", body: { point_id: id, lat: fix!.lat, lng: fix!.lng, accuracy: fix!.accuracy } }),
    (r) => {
      haptic("success");
      setDiscovery(r);
      if (fix) fetchNearby(fix);
    },
  );

  const colorFor = (p: RealPoint) => (p.status === "claimed" ? colors.surfaceTertiary : typeColor(p.type, colors));

  const header = (
    <View style={[s.header, { paddingTop: insets.top + S.sm }]}>
      <View style={{ flex: 1 }}>
        <Text style={s.title}>Explore</Text>
        <Text style={s.sub} testID="real-counters">
          {data ? `Found today ${data.claimed_today} · Nearby ${points.filter((p) => p.status !== "claimed").length}` : "Real-world mode"}
        </Text>
      </View>
      {fix && (
        <View style={s.gps} testID="real-gps-accuracy">
          <Ionicons name="locate" size={14} color={fix.accuracy <= 30 ? colors.brandSecondary : colors.warning} />
          <Text style={s.gpsText}>±{Math.round(fix.accuracy)} m</Text>
        </View>
      )}
    </View>
  );

  if (perm !== "granted") {
    const blocked = perm === "blocked";
    return (
      <View style={s.root}>
        {header}
        {modeSwitch}
        <ScrollView contentContainerStyle={[s.content, { paddingBottom: bottomChrome + S.xl }]}>
          <Card style={{ gap: S.md, alignItems: "center" }} testID="real-permission-card">
            <View style={s.permIcon}>
              <Ionicons name={perm === "services_off" ? "cloud-offline" : "navigate"} size={32} color={colors.onBrandPrimary} />
            </View>
            <Text style={s.permTitle}>{perm === "services_off" ? "Location services are off" : "Explore your real neighbourhood"}</Text>
            <Text style={s.permText}>
              {perm === "services_off"
                ? "Turn on location in your phone settings to see collectibles on nearby streets."
                : "StrideQuest uses your location only while this screen is open, to place collectibles near you and confirm you reached them. Other players never see where you are."}
            </Text>
            {perm === "checking" ? null : perm === "undetermined" ? (
              <Button testID="real-enable-location-button" label="Enable location" icon="navigate" onPress={request} style={{ alignSelf: "stretch" }} />
            ) : perm === "denied" ? (
              <>
                <Text style={[s.permText, { color: colors.warning }]}>Location was declined. Real-world mode needs it to work.</Text>
                <Button testID="real-retry-location-button" label="Allow location" icon="navigate" onPress={request} style={{ alignSelf: "stretch" }} />
              </>
            ) : (
              <>
                {blocked && <Text style={[s.permText, { color: colors.warning }]}>Location is blocked for StrideQuest. Enable it in Settings.</Text>}
                <Button testID="real-open-settings-button" label="Open Settings" icon="settings" onPress={() => Linking.openSettings()} style={{ alignSelf: "stretch" }} />
              </>
            )}
            <Button testID="real-use-demo-button" label="Play on the demo map instead" variant="ghost" onPress={onUseDemo} style={{ alignSelf: "stretch" }} />
          </Card>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={s.root}>
      {header}
      {modeSwitch}
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: bottomChrome + S.xl }]}>
        <RealMap me={fix} points={points} selected={selected} onSelect={setSelected} colorFor={colorFor} claimRadius={radius} />

        {!fix && (
          <Text style={s.sub} testID="real-locating">
            Finding your position…
          </Text>
        )}
        {loadErr && (
          <View style={s.errBox} testID="real-error">
            <Text style={s.errText}>{loadErr}</Text>
            <Button testID="real-retry-button" small label="Retry" variant="secondary" disabled={!fix} onPress={() => fix && fetchNearby(fix)} />
          </View>
        )}

        {sel && (
          <Card testID="real-panel" style={{ gap: S.sm, alignSelf: "stretch" }} glow={sel.distance <= radius && sel.status !== "claimed"}>
            <View style={s.rowBetween}>
              <Text style={s.panelTitle} testID="real-point-name">
                {sel.name}
              </Text>
              <Text style={s.small}>+{sel.coins} coins · +{sel.xp} XP</Text>
            </View>
            {sel.status === "claimed" ? (
              <Text style={s.sub}>Already collected.</Text>
            ) : sel.distance <= radius ? (
              <Button testID="real-claim-button" label="Claim collectible" icon="sparkles" loading={claim.isPending} disabled={!fix} onPress={() => claim.mutate(sel.id)} />
            ) : (
              <Text style={s.sub} testID="real-walk-hint">
                Walk {fmt(Math.max(0, sel.distance - radius))} m closer to claim it (within {radius} m).
              </Text>
            )}
          </Card>
        )}

        <Text style={s.section}>Near you</Text>
        {data && points.length === 0 && <Text style={s.sub}>No collectibles here yet. Walk a few blocks and new ones will appear.</Text>}
        {points.map((p) => (
          <Pressable key={p.id} testID={`real-point-${p.id}`} onPress={() => setSelected(p.id)} style={[s.row, selected === p.id && { borderColor: colors.brandPrimary }]}>
            <View style={[s.dot, { backgroundColor: colorFor(p) }]}>
              <Ionicons name={p.status === "claimed" ? "checkmark" : ICON[p.type]} size={14} color={colors.surface} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.body}>{p.name}</Text>
              <Text style={s.small}>{p.status === "claimed" ? "Collected" : `${fmt(p.distance)} m away`}</Text>
            </View>
            {p.status !== "claimed" && p.distance <= radius && <Text style={s.ready}>IN RANGE</Text>}
          </Pressable>
        ))}

        {data?.history?.length > 0 && <Text style={s.section}>Collected today</Text>}
        {data?.history?.map((h: any) => (
          <View key={h.id} style={s.row}>
            <Ionicons name={ICON[h.type]} size={18} color={typeColor(h.type, colors)} />
            <Text style={[s.body, { flex: 1 }]}>{h.name}</Text>
            <Text style={s.small}>
              +{h.coins} · {timeAgo(h.ts)}
            </Text>
          </View>
        ))}
        <Text style={s.note}>
          Collectibles are placed at random spots near you, so a few may land on buildings or private land. Only claim from safe, public places. Your exact location is never shown to other players, and nearby spots older than 2 days are cleared.
        </Text>
      </ScrollView>

      <Modal visible={!!discovery} transparent animationType="fade" onRequestClose={() => setDiscovery(null)}>
        <View style={s.overlay}>
          {discovery && (
            <Animated.View entering={ZoomIn.springify()} style={s.discovery} testID="real-discovery-modal">
              <View style={s.permIcon}>
                <Ionicons name="sparkles" size={36} color={colors.onBrandPrimary} />
              </View>
              <Text style={s.permTitle}>Found it!</Text>
              <Text style={s.permText} testID="real-discovery-name">
                {discovery.name}
              </Text>
              <Text style={s.reward}>
                +{discovery.coins} coins · +{discovery.xp} XP
              </Text>
              <Button testID="real-discovery-close" label="Keep exploring" onPress={() => setDiscovery(null)} style={{ alignSelf: "stretch" }} />
            </Animated.View>
          )}
        </View>
      </Modal>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: S.lg, paddingBottom: S.md },
  title: { color: c.onSurface, fontFamily: F.display, fontSize: 24 },
  sub: { color: c.muted, fontFamily: F.body, fontSize: 13 },
  small: { color: c.muted, fontFamily: F.body, fontSize: 12 },
  body: { color: c.onSurface, fontFamily: F.semi, fontSize: 14 },
  switchWrap: { paddingHorizontal: S.lg, paddingBottom: S.md, borderBottomWidth: 1, borderBottomColor: c.border },
  seg: { flexDirection: "row", backgroundColor: c.surfaceSecondary, borderRadius: R.md, padding: 4 },
  segBtn: { flex: 1, minHeight: 40, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", borderRadius: R.sm },
  segOn: { backgroundColor: c.brandPrimary },
  segText: { color: c.muted, fontFamily: F.semi, fontSize: 14 },
  gps: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: c.surfaceSecondary, borderRadius: R.pill, paddingHorizontal: 10, minHeight: 28 },
  gpsText: { color: c.onSurface, fontFamily: F.semi, fontSize: 12 },
  content: { padding: S.lg, gap: S.md },
  permIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: c.brandPrimary, alignItems: "center", justifyContent: "center", shadowColor: c.brandPrimary, shadowOpacity: 0.8, shadowRadius: 18, elevation: 8 },
  permTitle: { color: c.onSurface, fontFamily: F.display, fontSize: 20, textAlign: "center" },
  permText: { color: c.onSurfaceTertiary, fontFamily: F.body, fontSize: 13, textAlign: "center", lineHeight: 19 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: S.sm },
  panelTitle: { color: c.onSurface, fontFamily: F.display, fontSize: 18, flex: 1 },
  section: { color: c.onSurface, fontFamily: F.display, fontSize: 18, marginTop: S.sm },
  row: { flexDirection: "row", alignItems: "center", gap: S.md, backgroundColor: c.card, borderRadius: R.md, padding: S.md, borderWidth: 1, borderColor: c.border },
  dot: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  ready: { color: c.brandSecondary, fontFamily: F.bold, fontSize: 11, letterSpacing: 1 },
  errBox: { flexDirection: "row", alignItems: "center", gap: S.sm, padding: S.md, borderRadius: R.md, borderWidth: 1, borderColor: c.error },
  errText: { color: c.onSurface, fontFamily: F.body, fontSize: 13, flex: 1 },
  note: { color: c.muted, fontFamily: F.body, fontSize: 11 },
  overlay: { flex: 1, backgroundColor: c.scrim, alignItems: "center", justifyContent: "center", padding: S.xl },
  discovery: { backgroundColor: c.surfaceSecondary, borderRadius: R.lg, padding: S.xl, alignItems: "center", gap: S.md, width: "100%", maxWidth: 360, borderWidth: 1, borderColor: c.brandPrimary },
  reward: { color: c.coin, fontFamily: F.display, fontSize: 18 },
}));
