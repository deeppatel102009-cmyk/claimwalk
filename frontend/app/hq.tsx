import { Ionicons } from "@react-native-vector-icons/ionicons";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { Button, Card, ErrorView, IconName, LoadingView, Pill, ProgressBar, SectionHeader, ScreenHeader, haptic } from "@/src/components/ui";
import { fmt, useAct, useApi } from "@/src/hooks";
import { F, makeStyles, R, S, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";

const MOD_ICON: Record<string, IconName> = { command: "business", walls: "shield", mine: "hammer" };
const MOD_DESC: Record<string, string> = {
  command: "Unlocks higher module levels (+20 defense/level)",
  walls: "+25 defense per level",
  mine: "+20 coins/hour per level",
};

export default function HQ() {
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const q = useApi<any>(["hq"], "/hq");
  const upgrade = useAct((module: string) => api("/hq/upgrade", { method: "POST", body: { module } }), (r) => {
    haptic("heavy");
    toast.show(`Upgraded to level ${r.level} (−${r.cost} coins)`, "success");
  });
  const upTerr = useAct((tid: string) => api(`/territories/${tid}/upgrade`, { method: "POST" }), (r) => {
    haptic("heavy");
    toast.show(`Territory now level ${r.level} (−${r.cost} coins)`, "success");
  });
  const collect = useAct(() => api("/hq/collect", { method: "POST" }), (r) => {
    haptic("success");
    toast.show(`Collected ${fmt(r.collected)} coins`, "success");
  });

  if (q.isLoading) return <LoadingView label="Loading base schematics…" />;
  if (q.isError || !q.data) return <ErrorView message={(q.error as Error)?.message} onRetry={q.refetch} />;
  const d = q.data;
  const cap = d.production_per_hour * d.storage_hours;

  return (
    <View style={s.root}>
      <ScreenHeader title="Headquarters" subtitle="Strategy layer" right={<Pill testID="hq-coin-balance" icon="logo-bitcoin" color={colors.coin} label={fmt(d.coins)} />} />
      <ScrollView
        contentContainerStyle={[s.content, { paddingBottom: insets.bottom + S.xl }]}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={q.refetch} tintColor={colors.brandPrimary} />}
      >
        <View style={s.statRow}>
          <Card style={s.stat}>
            <Ionicons name="trending-up" size={20} color={colors.coin} />
            <Text style={s.statVal} testID="hq-production">
              {fmt(d.production_per_hour)}/h
            </Text>
            <Text style={s.small}>Coin production</Text>
          </Card>
          <Card style={s.stat}>
            <Ionicons name="shield-checkmark" size={20} color={colors.xp} />
            <Text style={s.statVal} testID="hq-defense">
              {fmt(d.defense)}
            </Text>
            <Text style={s.small}>Defensive strength</Text>
          </Card>
        </View>

        <Card style={{ gap: S.sm }} glow>
          <View style={s.rowBetween}>
            <Text style={s.title}>Coin vault</Text>
            <Text style={[s.statVal, { color: colors.coin }]} testID="hq-pending-coins">
              {fmt(d.pending_coins)}
            </Text>
          </View>
          <ProgressBar value={d.pending_coins} max={cap} color={colors.coin} />
          <Text style={s.small}>Fills over time (holds {d.storage_hours}h of production). Computed by the server.</Text>
          <Button testID="hq-collect-button" label="Collect coins" icon="download" disabled={d.pending_coins < 1} loading={collect.isPending} onPress={() => collect.mutate()} />
        </Card>

        <SectionHeader title="Base modules" />
        {d.modules.map((m: any) => (
          <View key={m.id} style={s.plate} testID={`hq-module-${m.id}`}>
            <View style={s.icon}>
              <Ionicons name={MOD_ICON[m.id]} size={20} color={colors.brandSecondary} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.body}>
                {m.name} · Lv {m.level}
              </Text>
              <Text style={s.small}>{MOD_DESC[m.id]}</Text>
            </View>
            <Button
              small
              testID={`hq-upgrade-${m.id}`}
              label={m.level >= m.max ? "MAX" : `${fmt(m.cost)}`}
              icon={m.level >= m.max ? undefined : "arrow-up"}
              disabled={m.level >= m.max || d.coins < m.cost}
              loading={upgrade.isPending && upgrade.variables === m.id}
              onPress={() => upgrade.mutate(m.id)}
            />
          </View>
        ))}

        <SectionHeader title={`Territories (${d.territories.length})`} />
        <Text style={[s.small, { marginTop: -S.sm }]}>Claim a collectible in a new area on the map to take ownership.</Text>
        {d.territories.map((t: any) => (
          <View key={t.id} style={s.plate} testID={`hq-territory-${t.id}`}>
            <View style={s.icon}>
              <Ionicons name={t.is_hq ? "business" : "flag"} size={20} color={colors.brandSecondary} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.body}>
                {t.name} · Lv {t.level}
              </Text>
              <Text style={s.small}>
                +{t.production} coins/h · +{t.defense} defense
              </Text>
            </View>
            <Button
              small
              testID={`hq-territory-upgrade-${t.id}`}
              label={t.level >= t.max ? "MAX" : `${fmt(t.cost)}`}
              icon={t.level >= t.max ? undefined : "arrow-up"}
              disabled={t.level >= t.max || d.coins < t.cost}
              loading={upTerr.isPending && upTerr.variables === t.id}
              onPress={() => upTerr.mutate(t.id)}
            />
          </View>
        ))}
        <Text style={s.small}>Raids and territory battles are planned for a later version — no real-time multiplayer in this demo.</Text>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: S.lg, gap: S.md },
  statRow: { flexDirection: "row", gap: S.md },
  stat: { flex: 1, gap: 4 },
  statVal: { color: c.onSurface, fontFamily: F.display, fontSize: 22 },
  title: { color: c.onSurface, fontFamily: F.display, fontSize: 18 },
  small: { color: c.muted, fontFamily: F.body, fontSize: 12 },
  body: { color: c.onSurface, fontFamily: F.semi, fontSize: 15 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  plate: { flexDirection: "row", alignItems: "center", gap: S.md, backgroundColor: c.card, borderRadius: R.md, padding: S.md, borderWidth: 1, borderColor: c.border },
  icon: { width: 40, height: 40, borderRadius: R.md, backgroundColor: c.brandTertiary, alignItems: "center", justifyContent: "center" },
}));
