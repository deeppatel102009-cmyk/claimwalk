import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { Avatar, Button, Card, DemoTag, ErrorView, LoadingView, ProgressBar, ScreenHeader, haptic } from "@/src/components/ui";
import { fmt, fmtDuration, useAct, useApi, useCountdown, useGame } from "@/src/hooks";
import { useSubscription } from "@/src/revenuecat";
import { F, makeStyles, R, S, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";

export default function MatchScreen() {
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const game = useGame();
  const q = useApi<any>(["match", id], `/challenges/${id}`, 1500);
  const m = q.data;
  const remaining = useCountdown(m?.end_at, m?.server_time);
  const [adVisible, setAdVisible] = useState(false);
  const adLogged = useRef(false);
  const { isSubscribed, isLoading: subLoading } = useSubscription();

  const addSteps = useAct((amount: number) => api("/activity/demo-steps", { method: "POST", body: { amount } }), (r) =>
    toast.show(`+${fmt(r.added)} demo steps`, "success"),
  );
  const accept = useAct(() => api(`/challenges/${id}/accept`, { method: "POST" }));
  const decline = useAct(() => api(`/challenges/${id}/decline`, { method: "POST" }), () => router.back());
  const finish = useAct(() => api(`/challenges/${id}/finish`, { method: "POST" }));
  const claim = useAct(() => api(`/challenges/${id}/claim`, { method: "POST" }), (r) => {
    haptic("success");
    toast.show(`Collected +${r.coins} coins · +${r.xp} XP`, "success");
  });
  const recap = useAct(() => api(`/challenges/${id}/recap`, { method: "POST" }));

  // Ad placeholder: only on a completed results screen, server frequency-capped, never for Premium subscribers.
  useEffect(() => {
    if (m?.status === "completed" && m.show_ad && !isSubscribed && !subLoading && !adLogged.current) {
      adLogged.current = true;
      setAdVisible(true);
      api("/ads/impression", { method: "POST" }).catch(() => {});
    }
  }, [m?.status, m?.show_ad, isSubscribed, subLoading]);

  if (q.isLoading) return <LoadingView label="Loading match…" />;
  if (q.isError || !m) return <ErrorView message={(q.error as Error)?.message} onRetry={q.refetch} />;
  const ct = m.challenge;
  const done = m.status === "completed";
  const unit = ct.metric === "steps" ? "steps" : "finds";
  const outcomeColor = m.outcome === "win" ? colors.coin : m.outcome === "loss" ? colors.error : colors.onSurface;

  return (
    <View style={s.root}>
      <ScreenHeader title={ct.name} subtitle={ct.description} right={<DemoTag label="SIMULATED" />} />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + S.xl }]}>
        <Card glow style={{ gap: S.lg }} testID="match-vs-card">
          <View style={s.vsRow}>
            <View style={s.side}>
              <Avatar avatar={game.data?.player.avatar} frame={game.data?.player.frame} name={game.data?.player.username ?? "You"} size={64} />
              <Text style={s.sideName} numberOfLines={1}>
                {ct.team ? "Your team" : "You"}
              </Text>
            </View>
            <View style={{ alignItems: "center" }}>
              <Text style={s.vs}>VS</Text>
              <Text style={[s.status, { color: done ? outcomeColor : colors.warning }]} testID="match-status">
                {done ? m.outcome.toUpperCase() : m.status === "active" ? fmtDuration(remaining) : m.status === "pending" ? "WAITING" : "INVITE"}
              </Text>
            </View>
            <View style={s.side}>
              <Avatar name={m.opponent.name} color={m.opponent.color} size={64} />
              <Text style={s.sideName} numberOfLines={1}>
                {m.opponent.name}
              </Text>
            </View>
          </View>
          {(m.status === "active" || done) && (
            <View style={{ gap: S.sm }}>
              <View style={s.rowBetween}>
                <Text style={s.label}>{ct.team ? `You + ${m.teammate?.name}` : "You"}</Text>
                <Text style={s.score} testID="match-my-score">
                  {fmt(m.my_score ?? 0)} / {fmt(ct.target)}
                </Text>
              </View>
              <ProgressBar value={m.my_score ?? 0} max={ct.target} height={12} />
              {ct.team && <Text style={s.small}>Includes sample teammate: {fmt(m.teammate_score ?? 0)} steps</Text>}
              <View style={[s.rowBetween, { marginTop: S.sm }]}>
                <Text style={s.label}>{m.opponent.name}</Text>
                <Text style={s.score} testID="match-opp-score">
                  {fmt(m.opp_score ?? 0)} / {fmt(ct.target)}
                </Text>
              </View>
              <ProgressBar value={m.opp_score ?? 0} max={ct.target} height={12} color={colors.error} />
            </View>
          )}
        </Card>

        {m.status === "invited" && (
          <View style={s.btnRow}>
            <Button testID="match-accept-button" label="Accept" icon="checkmark" loading={accept.isPending} onPress={() => accept.mutate()} style={{ flex: 1 }} />
            <Button testID="match-decline-button" label="Decline" variant="ghost" loading={decline.isPending} onPress={() => decline.mutate()} style={{ flex: 1 }} />
          </View>
        )}
        {m.status === "pending" && (
          <Card style={{ gap: S.sm }}>
            <Text style={s.body}>Challenge sent. The sample opponent accepts automatically in a few seconds…</Text>
            <Button testID="match-cancel-button" label="Cancel challenge" variant="ghost" loading={decline.isPending} onPress={() => decline.mutate()} />
          </Card>
        )}
        {m.status === "active" && (
          <Card style={{ gap: S.md }} testID="match-controls">
            <Text style={s.body}>
              {ct.metric === "steps" ? "Walk to score. In demo mode, add simulated steps:" : "Claim collectibles on the Explore map to score."}
            </Text>
            {ct.metric === "steps" ? (
              <View style={s.btnRow}>
                <Button testID="match-add-500" label="+500 steps" icon="footsteps" loading={addSteps.isPending && addSteps.variables === 500} onPress={() => addSteps.mutate(500)} style={{ flex: 1 }} />
                <Button testID="match-add-1000" label="+1000" variant="secondary" loading={addSteps.isPending && addSteps.variables === 1000} onPress={() => addSteps.mutate(1000)} style={{ flex: 1 }} />
              </View>
            ) : (
              <Button testID="match-open-map" label="Open Explore map" icon="map" onPress={() => router.push("/explore")} />
            )}
            <Button testID="match-finish-button" label="Fast-forward to end (demo)" icon="play-forward" variant="ghost" loading={finish.isPending} onPress={() => finish.mutate()} />
            <Text style={s.small}>Opponent progress is simulated on the server. Demo steps are capped daily.</Text>
          </Card>
        )}

        {done && (
          <Animated.View entering={ZoomIn.springify()}>
            <Card style={{ alignItems: "center", gap: S.sm, borderColor: outcomeColor }} testID="match-results">
              <Ionicons name={m.outcome === "win" ? "trophy" : m.outcome === "tie" ? "remove-circle" : "shield-half"} size={48} color={outcomeColor} />
              <Text style={[s.resultTitle, { color: outcomeColor }]} testID="match-outcome">
                {m.outcome === "win" ? "Victory!" : m.outcome === "tie" ? "Draw" : "Defeat"}
              </Text>
              <Text style={s.body}>
                Final: {fmt(m.my_score)} – {fmt(m.opp_score)} {unit}
              </Text>
              <Text style={s.small}>Winner: {m.outcome === "win" ? "You" : m.outcome === "tie" ? "Nobody (tie)" : m.opponent.name}</Text>
              <View style={s.rewardRow}>
                <Text style={[s.reward, { color: colors.coin }]} testID="match-reward-coins">
                  +{m.rewards.coins} coins
                </Text>
                <Text style={[s.reward, { color: colors.xp }]} testID="match-reward-xp">
                  +{m.rewards.xp} XP
                </Text>
              </View>
              {m.practice && <Text style={[s.small, { color: colors.warning }]}>Daily rewarded-match limit reached — practice match, no rewards.</Text>}
              {m.rewards_claimed ? (
                <Text style={[s.body, { color: colors.brandSecondary }]} testID="match-rewards-collected">
                  Rewards collected
                </Text>
              ) : m.rewards.coins > 0 ? (
                <Button testID="match-claim-button" label="Collect rewards" icon="gift" loading={claim.isPending} onPress={() => claim.mutate()} style={{ alignSelf: "stretch" }} />
              ) : null}
            </Card>
          </Animated.View>
        )}

        {done && (
          <Card style={{ gap: S.sm }} testID="match-recap-card">
            <View style={s.rowBetween}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: S.sm }}>
                <Ionicons name="sparkles" size={18} color={colors.brandSecondary} />
                <Text style={s.recapTitle}>Match recap</Text>
              </View>
              <DemoTag label="AI-GENERATED" />
            </View>
            {m.recap || recap.data?.recap ? (
              <Text style={s.recapText} testID="match-recap-text">
                {m.recap ?? recap.data?.recap}
              </Text>
            ) : (
              <>
                <Text style={s.recapHint}>Get a short commentator-style story about this match, written by ChatGPT from the final scores.</Text>
                <Button
                  testID="match-recap-button"
                  label={recap.isPending ? "Writing recap…" : recap.isError ? "Try again" : "Write my recap"}
                  icon="create"
                  variant="secondary"
                  loading={recap.isPending}
                  onPress={() => recap.mutate()}
                />
              </>
            )}
          </Card>
        )}

        {done && adVisible && !isSubscribed && (
          <Card style={s.ad} testID="ad-placeholder">
            <View style={s.rowBetween}>
              <Text style={s.adLabel}>AD PLACEHOLDER · DEMO</Text>
              <Button testID="ad-dismiss-button" small label="Dismiss" variant="ghost" onPress={() => setAdVisible(false)} />
            </View>
            <Text style={s.small}>No real ad is served. Free accounts may see one ad after a completed match (max once per 15 min). Premium removes ads.</Text>
            <Button testID="ad-go-premium-button" small label="Remove ads with Premium" icon="diamond" variant="secondary" onPress={() => router.push("/premium")} />
          </Card>
        )}

        {done && (
          <View style={s.btnRow}>
            <Button testID="match-leaderboard-button" label="Leaderboard" icon="trophy" variant="secondary" onPress={() => router.push("/leaderboard")} style={{ flex: 1 }} />
            <Button testID="match-rematch-button" label="New match" icon="refresh" variant="secondary" onPress={() => router.replace("/challenge/new")} style={{ flex: 1 }} />
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: S.lg, gap: S.md },
  vsRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  side: { alignItems: "center", gap: S.sm, width: "36%" },
  sideName: { color: c.onSurface, fontFamily: F.semi, fontSize: 14 },
  vs: { color: c.muted, fontFamily: F.display, fontSize: 28 },
  status: { fontFamily: F.display, fontSize: 16, marginTop: 4 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  label: { color: c.onSurfaceTertiary, fontFamily: F.semi, fontSize: 13 },
  score: { color: c.onSurface, fontFamily: F.display, fontSize: 15 },
  body: { color: c.onSurface, fontFamily: F.semi, fontSize: 14, textAlign: "center" },
  small: { color: c.muted, fontFamily: F.body, fontSize: 12, textAlign: "center" },
  btnRow: { flexDirection: "row", gap: S.sm },
  resultTitle: { fontFamily: F.display, fontSize: 32 },
  rewardRow: { flexDirection: "row", gap: S.lg, marginVertical: S.sm },
  reward: { fontFamily: F.display, fontSize: 20 },
  ad: { borderStyle: "dashed", borderColor: c.borderStrong, gap: S.sm, borderRadius: R.md },
  adLabel: { color: c.muted, fontFamily: F.bold, fontSize: 11, letterSpacing: 1 },
  recapTitle: { color: c.onSurface, fontFamily: F.display, fontSize: 16 },
  recapText: { color: c.onSurfaceTertiary, fontFamily: F.body, fontSize: 14, lineHeight: 21 },
  recapHint: { color: c.muted, fontFamily: F.body, fontSize: 12 },
}));
