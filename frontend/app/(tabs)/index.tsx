import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { Avatar, Button, Card, DemoTag, ErrorView, LoadingView, Pill, ProgressBar, SectionHeader, haptic } from "@/src/components/ui";
import { fmt, fmtDuration, useAct, useCountdown, useGame } from "@/src/hooks";
import { usesNativeTabs } from "@/src/navigation";
import { F, makeStyles, R, S, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";

const TYPE_ICON: Record<string, any> = { crystal: "diamond", relic: "hourglass", chest: "cube", landmark: "flag" };

function ActiveMatchCard({ m }: { m: any }) {
  const s = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const remaining = useCountdown(m.end_at, m.server_time);
  const label = m.status === "invited" ? "Invite from" : m.status === "pending" ? "Waiting for" : "vs";
  return (
    <Pressable testID={`home-active-match-${m.match_id}`} onPress={() => router.push(`/challenge/${m.match_id}`)}>
      <Card glow style={{ gap: S.sm }}>
        <View style={s.rowBetween}>
          <Text style={s.cardKicker}>CURRENT CHALLENGE</Text>
          <DemoTag label="SAMPLE OPPONENT" />
        </View>
        <Text style={s.cardTitle}>{m.challenge.name}</Text>
        <Text style={s.muted}>
          {label} {m.opponent.name}
        </Text>
        {m.status === "active" ? (
          <>
            <View style={s.rowBetween}>
              <Text style={s.small}>You {fmt(m.my_score ?? 0)}</Text>
              <Text style={[s.small, { color: colors.warning }]} testID="home-match-countdown">
                {fmtDuration(remaining)} left
              </Text>
              <Text style={s.small}>{fmt(m.opp_score ?? 0)} Rival</Text>
            </View>
            <ProgressBar value={m.my_score ?? 0} max={m.challenge.target} />
            <ProgressBar value={m.opp_score ?? 0} max={m.challenge.target} color={colors.error} height={5} />
          </>
        ) : (
          <Text style={[s.small, { color: colors.warning }]}>{m.status === "invited" ? "Tap to accept or decline" : "Sample opponent is accepting…"}</Text>
        )}
      </Card>
    </Pressable>
  );
}

export default function Home() {
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const q = useGame();
  const claimQuest = useAct((id: string) => api(`/quests/${id}/claim`, { method: "POST" }), (r) => {
    haptic("success");
    toast.show(`Quest reward: +${r.coins} coins, +${r.xp} XP`, "success");
  });
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;

  if (q.isLoading) return <LoadingView label="Loading HQ…" />;
  if (q.isError || !q.data) return <ErrorView message={(q.error as Error)?.message} onRetry={q.refetch} />;
  const g = q.data;
  const lv = g.level;
  const active = g.active_matches[0];

  return (
    <View style={s.root}>
      <View style={[s.header, { paddingTop: insets.top + S.sm }]}>
        <Pressable testID="home-profile-button" onPress={() => router.push("/profile")} style={s.nameplate}>
          <Avatar avatar={g.player.avatar} frame={g.player.frame} name={g.player.username} size={48} />
          <View style={{ flex: 1 }}>
            <Text style={s.username} numberOfLines={1} testID="home-username">
              {g.player.username}
            </Text>
            <View style={s.rowGap}>
              <Text style={s.level} testID="home-level">
                LV {lv.level}
              </Text>
              <View style={{ flex: 1 }}>
                <ProgressBar value={lv.xp_into_level} max={lv.xp_for_next} color={colors.xp} height={6} testID="home-xp-bar" />
              </View>
            </View>
          </View>
        </Pressable>
        <View style={s.headerPills}>
          <Pill testID="home-coins-pill" icon="logo-bitcoin" color={colors.coin} label={fmt(g.player.coins)} onPress={() => router.push("/shop")} />
          <Pill testID="home-rank-pill" icon="trophy" color={colors.brandSecondary} label={`#${g.rank}`} onPress={() => router.push("/leaderboard")} />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[s.content, { paddingBottom: bottomChrome + S.xl }]}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={q.refetch} tintColor={colors.brandPrimary} />}
      >
        <Animated.View entering={FadeInDown.duration(350)}>
          <Pressable testID="home-steps-card" onPress={() => router.push("/activity")}>
            <Card>
              <View style={s.rowBetween}>
                <Text style={s.cardKicker}>TODAY&apos;S STEPS</Text>
                <DemoTag label="SIMULATED" testID="home-steps-demo-tag" />
              </View>
              <View style={[s.rowBetween, { alignItems: "flex-end", marginTop: S.sm }]}>
                <Text style={s.bigNum} testID="home-steps-count">
                  {fmt(g.today.steps)}
                </Text>
                <Text style={s.muted}>/ {fmt(g.player.daily_goal)} goal</Text>
              </View>
              <View style={{ marginTop: S.sm }}>
                <ProgressBar value={g.today.steps} max={g.player.daily_goal} height={10} testID="home-steps-progress" />
              </View>
              <View style={[s.statsRow, { marginTop: S.md }]}>
                <Stat label="XP" value={fmt(g.player.xp)} color={colors.xp} />
                <Stat label="Coins" value={fmt(g.player.coins)} color={colors.coin} />
                <Stat label="Rank" value={`#${g.rank}`} color={colors.brandSecondary} />
                <Stat label="Walk range" value={`${fmt(g.walk_budget_m)}m`} color={colors.onSurface} />
              </View>
            </Card>
          </Pressable>
        </Animated.View>

        <View style={s.ctaRow}>
          <Button testID="home-explore-button" label="Explore" icon="map" onPress={() => router.push("/explore")} style={{ flex: 1 }} />
          <Button testID="home-challenge-button" label="Challenge" icon="flash" variant="secondary" onPress={() => router.push("/challenge/new")} style={{ flex: 1 }} />
        </View>

        {active ? (
          <ActiveMatchCard m={active} />
        ) : (
          <Pressable testID="home-no-challenge-card" onPress={() => router.push("/challenge/new")}>
            <Card style={s.rowGap}>
              <Ionicons name="flash-outline" size={22} color={colors.brandSecondary} />
              <Text style={[s.body, { flex: 1 }]}>No active challenge. Start one against a sample rival.</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </Card>
          </Pressable>
        )}

        <SectionHeader title="Nearby collectibles" action="Open map" onAction={() => router.push("/explore")} testID="home-open-map-link" />
        <Text style={[s.small, { marginTop: -S.sm, marginBottom: S.sm }]}>Simulated map positions — not your real location.</Text>
        {g.nearby.length === 0 ? (
          <Text style={s.muted}>You&apos;ve collected everything in this sector.</Text>
        ) : (
          g.nearby.map((c: any) => (
            <Pressable key={c.id} testID={`home-nearby-${c.id}`} onPress={() => router.push({ pathname: "/explore", params: { focus: c.id } })}>
              <View style={s.listRow}>
                <View style={[s.iconBox, { backgroundColor: colors.brandTertiary }]}>
                  <Ionicons name={c.locked ? "lock-closed" : TYPE_ICON[c.type]} size={18} color={colors.brandSecondary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.body}>{c.name}</Text>
                  <Text style={s.small}>
                    {fmt(c.distance_m)} m away · {c.locked ? "Locked" : `+${c.coins} coins`}
                  </Text>
                </View>
                <Ionicons name="navigate" size={18} color={colors.muted} />
              </View>
            </Pressable>
          ))
        )}

        <SectionHeader title="Daily quests" />
        {g.quests.map((qq: any) => (
          <View key={qq.id} style={s.listRow} testID={`quest-${qq.id}`}>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={s.body}>{qq.name}</Text>
              <ProgressBar value={qq.progress} max={qq.target} height={6} color={qq.complete ? colors.brandPrimary : colors.xp} />
              <Text style={s.small}>
                {fmt(qq.progress)}/{fmt(qq.target)} · +{qq.coins} coins · +{qq.xp} XP
              </Text>
            </View>
            {qq.claimed ? (
              <Ionicons name="checkmark-circle" size={26} color={colors.brandPrimary} testID={`quest-claimed-${qq.id}`} />
            ) : (
              <Button
                small
                testID={`quest-claim-${qq.id}`}
                label="Claim"
                disabled={!qq.complete}
                loading={claimQuest.isPending && claimQuest.variables === qq.id}
                onPress={() => claimQuest.mutate(qq.id)}
              />
            )}
          </View>
        ))}

        <SectionHeader title="Achievements" action="All" onAction={() => router.push("/profile")} testID="home-badges-link" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: S.sm }}>
          {g.badges.map((b: any) => (
            <View key={b.id} style={[s.badge, !b.earned && { opacity: 0.4 }]} testID={`badge-${b.id}`}>
              <Ionicons name={b.earned ? b.icon : "lock-closed"} size={22} color={b.earned ? colors.coin : colors.muted} />
              <Text style={s.badgeText} numberOfLines={1}>
                {b.name}
              </Text>
            </View>
          ))}
        </ScrollView>

        <SectionHeader title="Recent matches" action="History" onAction={() => router.push("/challenges")} testID="home-history-link" />
        {g.recent_matches.length === 0 ? (
          <Text style={s.muted} testID="home-no-recent">
            No finished matches yet.
          </Text>
        ) : (
          g.recent_matches.map((m: any) => (
            <Pressable key={m.match_id} testID={`home-recent-${m.match_id}`} onPress={() => router.push(`/challenge/${m.match_id}`)}>
              <View style={s.listRow}>
                <Ionicons
                  name={m.outcome === "win" ? "trophy" : m.outcome === "tie" ? "remove-circle" : "close-circle"}
                  size={22}
                  color={m.outcome === "win" ? colors.coin : m.outcome === "tie" ? colors.muted : colors.error}
                />
                <View style={{ flex: 1 }}>
                  <Text style={s.body}>
                    {m.outcome.toUpperCase()} · {m.challenge.name}
                  </Text>
                  <Text style={s.small}>
                    vs {m.opponent.name} · {fmt(m.my_score)}–{fmt(m.opp_score)}
                  </Text>
                </View>
                {!m.rewards_claimed && m.rewards.coins > 0 && <DemoTag label="REWARD READY" />}
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>
    </View>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color: string }) {
  const s = useStyles();
  return (
    <View style={{ flex: 1 }}>
      <Text style={[s.statVal, { color }]} numberOfLines={1}>
        {value}
      </Text>
      <Text style={s.small}>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  header: { paddingHorizontal: S.lg, paddingBottom: S.md, flexDirection: "row", alignItems: "center", gap: S.md, borderBottomWidth: 1, borderBottomColor: c.border },
  nameplate: { flex: 1, flexDirection: "row", alignItems: "center", gap: S.md },
  username: { color: c.onSurface, fontFamily: F.display, fontSize: 18 },
  level: { color: c.xp, fontFamily: F.display, fontSize: 13 },
  headerPills: { gap: 6, alignItems: "flex-end" },
  content: { padding: S.lg, gap: S.md },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  rowGap: { flexDirection: "row", alignItems: "center", gap: S.sm },
  cardKicker: { color: c.muted, fontFamily: F.bold, fontSize: 11, letterSpacing: 1.2 },
  cardTitle: { color: c.onSurface, fontFamily: F.display, fontSize: 20 },
  bigNum: { color: c.onSurface, fontFamily: F.display, fontSize: 40, lineHeight: 44 },
  statsRow: { flexDirection: "row", gap: S.sm },
  statVal: { fontFamily: F.display, fontSize: 16 },
  ctaRow: { flexDirection: "row", gap: S.md },
  muted: { color: c.muted, fontFamily: F.body, fontSize: 14 },
  small: { color: c.muted, fontFamily: F.body, fontSize: 12 },
  body: { color: c.onSurface, fontFamily: F.semi, fontSize: 15 },
  listRow: { flexDirection: "row", alignItems: "center", gap: S.md, backgroundColor: c.card, borderRadius: R.md, padding: S.md, borderWidth: 1, borderColor: c.border, marginBottom: S.sm },
  iconBox: { width: 40, height: 40, borderRadius: R.md, alignItems: "center", justifyContent: "center" },
  badge: { width: 92, height: 80, borderRadius: R.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center", gap: 6, flexShrink: 0 },
  badgeText: { color: c.onSurfaceTertiary, fontFamily: F.semi, fontSize: 11, paddingHorizontal: 4 },
}));
