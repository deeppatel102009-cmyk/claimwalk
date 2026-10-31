import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { Button, Card, DemoTag, ErrorView, LoadingView, ProgressBar, SectionHeader, ScreenHeader, haptic } from "@/src/components/ui";
import { fmt, useAct, useApi } from "@/src/hooks";
import { F, makeStyles, R, S, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";

const GOALS = [6000, 8000, 10000, 12000];

export default function Activity() {
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const q = useApi<any>(["activity"], "/activity");
  const add = useAct((amount: number) => api("/activity/demo-steps", { method: "POST", body: { amount } }), (r) => {
    haptic();
    toast.show(`+${fmt(r.added)} demo steps${r.xp_earned ? ` · +${r.xp_earned} XP` : ""}${r.capped ? " (daily cap)" : ""}`, "success");
  });
  const goal = useAct((g: number) => api("/activity/goal", { method: "PATCH", body: { goal: g } }), () => toast.show("Daily goal updated", "success"));

  if (q.isLoading) return <LoadingView label="Syncing activity…" />;
  if (q.isError || !q.data) return <ErrorView message={(q.error as Error)?.message} onRetry={q.refetch} />;
  const d = q.data;
  const maxDay = Math.max(d.daily_goal, ...d.week.map((w: any) => w.demo_steps + w.verified_steps));
  const capLeft = d.demo_cap - d.today.demo_steps;

  return (
    <View style={s.root}>
      <ScreenHeader title="Activity" subtitle="Mission log" right={<DemoTag label="DEMO MODE" testID="activity-demo-tag" />} />
      <ScrollView
        contentContainerStyle={[s.content, { paddingBottom: insets.bottom + S.xl }]}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={q.refetch} tintColor={colors.brandPrimary} />}
      >
        <View style={s.notice} testID="activity-source-note">
          <Ionicons name="warning" size={18} color={colors.warning} />
          <Text style={s.noticeText}>{d.source_note} Health Connect integration is planned and needs a native build plus your permission.</Text>
        </View>

        <Card>
          <Text style={s.kicker}>TODAY</Text>
          <Text style={s.big} testID="activity-steps-today">
            {fmt(d.steps)}
          </Text>
          <Text style={s.muted}>of {fmt(d.daily_goal)} step goal</Text>
          <View style={{ marginTop: S.md }}>
            <ProgressBar value={d.steps} max={d.daily_goal} height={12} testID="activity-goal-progress" />
          </View>
          <View style={s.split}>
            <View style={{ flex: 1 }}>
              <Text style={s.val}>{fmt(d.today.demo_steps)}</Text>
              <Text style={s.small}>Demo steps</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.val}>{fmt(d.today.verified_steps)}</Text>
              <Text style={s.small}>Verified steps</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[s.val, { color: colors.xp }]} testID="activity-xp-today">
                +{fmt(d.today.xp_earned)}
              </Text>
              <Text style={s.small}>XP from walking</Text>
            </View>
          </View>
        </Card>

        <Card style={{ gap: S.md, borderColor: colors.warning }} testID="activity-demo-panel">
          <View style={s.rowBetween}>
            <Text style={s.panelTitle}>Manual override</Text>
            <DemoTag label="SIMULATED STEPS" />
          </View>
          <Text style={s.small}>
            Adds sample steps so you can test the game. Limited to {fmt(d.demo_max_per_action)} per tap, {fmt(d.demo_cap)} per day, with a short cooldown. XP: 1 per 50 steps.
          </Text>
          <View style={s.btnRow}>
            {[250, 500, 1000].map((a) => (
              <Button
                key={a}
                testID={`activity-add-${a}`}
                label={`+${a}`}
                variant={a === 1000 ? "primary" : "secondary"}
                disabled={capLeft <= 0}
                loading={add.isPending && add.variables === a}
                onPress={() => add.mutate(a)}
                style={{ flex: 1 }}
              />
            ))}
          </View>
          <Text style={s.small} testID="activity-cap-left">
            Demo allowance left today: {fmt(Math.max(0, capLeft))} steps
          </Text>
        </Card>

        <SectionHeader title="Daily goal" />
        <View style={s.chips}>
          {GOALS.map((g) => (
            <Pressable key={g} testID={`activity-goal-${g}`} onPress={() => goal.mutate(g)} style={[s.chip, d.daily_goal === g && s.chipOn]}>
              <Text style={s.chipText}>{fmt(g)}</Text>
            </Pressable>
          ))}
        </View>

        <SectionHeader title="This week" />
        <Card testID="activity-week-chart">
          <View style={s.chart}>
            {d.week.map((w: any) => {
              const total = w.demo_steps + w.verified_steps;
              const h = Math.max(4, (total / maxDay) * 120);
              const isToday = w === d.week[d.week.length - 1];
              return (
                <View key={w.date} style={s.barCol}>
                  <Text style={s.barVal}>{total >= 1000 ? `${(total / 1000).toFixed(1)}k` : total}</Text>
                  <View style={[s.bar, { height: h, backgroundColor: total >= d.daily_goal ? colors.brandPrimary : isToday ? colors.xp : colors.surfaceTertiary }]} />
                  <Text style={s.barDay}>{new Date(w.date + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short" }).slice(0, 2)}</Text>
                </View>
              );
            })}
          </View>
          <Text style={[s.small, { marginTop: S.sm }]}>Past days are seeded sample history. Green = goal met.</Text>
        </Card>

        <SectionHeader title="Challenge progress" action="All challenges" onAction={() => router.push("/challenges")} testID="activity-challenges-link" />
        {d.active_matches.length === 0 ? (
          <Text style={s.muted}>No active challenge. Steps you add now count toward any match you start.</Text>
        ) : (
          d.active_matches.map((m: any) => (
            <Pressable key={m.match_id} testID={`activity-match-${m.match_id}`} onPress={() => router.push(`/challenge/${m.match_id}`)}>
              <Card style={{ gap: 6 }}>
                <Text style={s.panelTitle}>
                  {m.challenge.name} vs {m.opponent.name}
                </Text>
                <ProgressBar value={m.my_score} max={m.challenge.target} />
                <Text style={s.small}>
                  {fmt(m.my_score)} / {fmt(m.challenge.target)} {m.challenge.metric}
                </Text>
              </Card>
            </Pressable>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: S.lg, gap: S.md },
  notice: { flexDirection: "row", gap: S.sm, padding: S.md, borderRadius: R.md, backgroundColor: "rgba(245,158,11,0.08)", borderWidth: 1, borderColor: "rgba(245,158,11,0.4)" },
  noticeText: { color: c.onSurfaceTertiary, fontFamily: F.body, fontSize: 12, flex: 1 },
  kicker: { color: c.muted, fontFamily: F.bold, fontSize: 11, letterSpacing: 1.2 },
  big: { color: c.onSurface, fontFamily: F.display, fontSize: 52, lineHeight: 58 },
  muted: { color: c.muted, fontFamily: F.body, fontSize: 14 },
  small: { color: c.muted, fontFamily: F.body, fontSize: 12 },
  split: { flexDirection: "row", marginTop: S.lg, gap: S.sm },
  val: { color: c.onSurface, fontFamily: F.display, fontSize: 18 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  panelTitle: { color: c.onSurface, fontFamily: F.display, fontSize: 16 },
  btnRow: { flexDirection: "row", gap: S.sm },
  chips: { flexDirection: "row", gap: S.sm, flexWrap: "wrap" },
  chip: { height: 36, paddingHorizontal: S.lg, borderRadius: R.pill, borderWidth: 1, borderColor: c.borderStrong, justifyContent: "center", backgroundColor: c.card },
  chipOn: { borderColor: c.brandPrimary, backgroundColor: c.brandTertiary },
  chipText: { color: c.onSurface, fontFamily: F.semi, fontSize: 13 },
  chart: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", height: 160 },
  barCol: { flex: 1, alignItems: "center", gap: 4 },
  bar: { width: 18, borderRadius: 6 },
  barVal: { color: c.muted, fontFamily: F.body, fontSize: 9 },
  barDay: { color: c.onSurfaceTertiary, fontFamily: F.semi, fontSize: 11 },
}));
