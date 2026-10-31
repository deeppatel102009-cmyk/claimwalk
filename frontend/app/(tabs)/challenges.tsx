import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { Avatar, Button, Card, DemoTag, EmptyView, ErrorView, LoadingView, SectionHeader } from "@/src/components/ui";
import { fmt, fmtDuration, useAct, useApi, useCountdown } from "@/src/hooks";
import { usesNativeTabs } from "@/src/navigation";
import { F, makeStyles, R, S, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";

function MatchRow({ m }: { m: any }) {
  const s = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const remaining = useCountdown(m.end_at, m.server_time);
  const status =
    m.status === "active" ? `${fmtDuration(remaining)} left` : m.status === "pending" ? "Waiting for opponent" : m.status === "completed" ? m.outcome.toUpperCase() : "Invite";
  return (
    <Pressable testID={`match-row-${m.match_id}`} onPress={() => router.push(`/challenge/${m.match_id}`)} style={s.row}>
      <Avatar name={m.opponent.name} color={m.opponent.color} size={40} />
      <View style={{ flex: 1 }}>
        <Text style={s.body}>{m.challenge.name}</Text>
        <Text style={s.small}>
          vs {m.opponent.name} {m.status === "active" || m.status === "completed" ? `· ${fmt(m.my_score ?? 0)}–${fmt(m.opp_score ?? 0)}` : ""}
        </Text>
      </View>
      <Text
        style={[
          s.status,
          { color: m.status === "completed" ? (m.outcome === "win" ? colors.coin : m.outcome === "loss" ? colors.error : colors.muted) : colors.warning },
        ]}
      >
        {status}
      </Text>
    </Pressable>
  );
}

export default function Challenges() {
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const q = useApi<any>(["challenges"], "/challenges", 4000);
  const accept = useAct((id: string) => api(`/challenges/${id}/accept`, { method: "POST" }), (r) => {
    toast.show("Challenge accepted — go!", "success");
    router.push(`/challenge/${r.match_id}`);
  });
  const decline = useAct((id: string) => api(`/challenges/${id}/decline`, { method: "POST" }), () => toast.show("Invite declined"));
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;

  if (q.isLoading) return <LoadingView label="Finding opponents…" />;
  if (q.isError || !q.data) return <ErrorView message={(q.error as Error)?.message} onRetry={q.refetch} />;
  const d = q.data;
  const invites = d.matches.filter((m: any) => m.status === "invited");
  const live = d.matches.filter((m: any) => m.status === "active" || m.status === "pending");
  const done = d.matches.filter((m: any) => m.status === "completed");

  return (
    <View style={s.root}>
      <View style={[s.header, { paddingTop: insets.top + S.sm }]}>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>Challenges</Text>
          <Text style={s.small} testID="challenges-reward-limit">
            Rewarded matches today: {d.rewarded_today}/{d.max_rewarded_per_day}
          </Text>
        </View>
        <Button testID="challenges-new-button" small label="New" icon="add" onPress={() => router.push("/challenge/new")} />
      </View>
      <ScrollView
        contentContainerStyle={[s.content, { paddingBottom: bottomChrome + S.xl }]}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={q.refetch} tintColor={colors.brandPrimary} />}
      >
        <View style={s.notice}>
          <Ionicons name="information-circle" size={18} color={colors.warning} />
          <Text style={s.noticeText}>Opponents are fictional sample players with simulated results. Scores are computed on the server.</Text>
        </View>

        {invites.length > 0 && <SectionHeader title="Incoming invites" />}
        {invites.map((m: any) => (
          <Card key={m.match_id} glow style={{ gap: S.md }} testID={`invite-${m.match_id}`}>
            <View style={s.vs}>
              <Avatar name={m.opponent.name} color={m.opponent.color} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={s.body}>{m.opponent.name} challenged you</Text>
                <Text style={s.small}>
                  {m.challenge.name} · first to {fmt(m.challenge.target)} {m.challenge.metric}
                </Text>
              </View>
              <DemoTag label="SAMPLE" />
            </View>
            <View style={s.btnRow}>
              <Button testID={`invite-accept-${m.match_id}`} label="Accept" icon="checkmark" loading={accept.isPending} onPress={() => accept.mutate(m.match_id)} style={{ flex: 1 }} />
              <Button testID={`invite-decline-${m.match_id}`} label="Decline" variant="ghost" loading={decline.isPending} onPress={() => decline.mutate(m.match_id)} style={{ flex: 1 }} />
            </View>
          </Card>
        ))}

        <SectionHeader title="Active" />
        {live.length === 0 ? (
          <EmptyView testID="challenges-active-empty" icon="flash-outline" text="No active challenges. Pick a mode below." />
        ) : (
          live.map((m: any) => <MatchRow key={m.match_id} m={m} />)
        )}

        <SectionHeader title="Challenge modes" />
        {d.types.map((t: any) => (
          <Pressable key={t.id} testID={`mode-${t.id}`} onPress={() => router.push({ pathname: "/challenge/new", params: { type: t.id } })}>
            <View style={s.row}>
              <View style={s.modeIcon}>
                <Ionicons name={t.icon} size={20} color={colors.brandSecondary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.body}>{t.name}</Text>
                <Text style={s.small} numberOfLines={2}>
                  {t.description}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </View>
          </Pressable>
        ))}

        <SectionHeader title="Match history" />
        {done.length === 0 ? (
          <EmptyView testID="challenges-history-empty" icon="time-outline" text="Finished matches appear here." />
        ) : (
          done.map((m: any) => <MatchRow key={m.match_id} m={m} />)
        )}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: S.lg, paddingBottom: S.md, borderBottomWidth: 1, borderBottomColor: c.border },
  title: { color: c.onSurface, fontFamily: F.display, fontSize: 24 },
  content: { padding: S.lg, gap: S.sm },
  body: { color: c.onSurface, fontFamily: F.semi, fontSize: 15 },
  small: { color: c.muted, fontFamily: F.body, fontSize: 12 },
  status: { fontFamily: F.bold, fontSize: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: S.md, backgroundColor: c.card, borderRadius: R.md, padding: S.md, borderWidth: 1, borderColor: c.border },
  modeIcon: { width: 40, height: 40, borderRadius: R.md, backgroundColor: c.brandTertiary, alignItems: "center", justifyContent: "center" },
  vs: { flexDirection: "row", alignItems: "center", gap: S.md },
  btnRow: { flexDirection: "row", gap: S.sm },
  notice: { flexDirection: "row", gap: S.sm, padding: S.md, borderRadius: R.md, backgroundColor: "rgba(245,158,11,0.08)", borderWidth: 1, borderColor: "rgba(245,158,11,0.4)" },
  noticeText: { color: c.onSurfaceTertiary, fontFamily: F.body, fontSize: 12, flex: 1 },
}));
