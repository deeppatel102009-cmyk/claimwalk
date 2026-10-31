import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { Avatar, Button, Card, DemoTag, ErrorView, LoadingView, ScreenHeader } from "@/src/components/ui";
import { fmt, fmtDuration, useAct, useApi } from "@/src/hooks";
import { F, makeStyles, R, S, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";

export default function NewChallenge() {
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const params = useLocalSearchParams<{ type?: string }>();
  const q = useApi<any>(["challenges"], "/challenges");
  const [type, setType] = useState<string | null>(params.type ?? null);
  const [opp, setOpp] = useState<string | null>(null);
  useEffect(() => {
    if (params.type) setType(params.type);
  }, [params.type]);
  const send = useAct(() => api("/challenges", { method: "POST", body: { type_id: type, opponent_id: opp } }), (r) => {
    toast.show("Challenge sent to sample opponent", "success");
    router.replace(`/challenge/${r.match_id}`);
  });

  if (q.isLoading) return <LoadingView label="Finding opponents…" />;
  if (q.isError || !q.data) return <ErrorView message={(q.error as Error)?.message} onRetry={q.refetch} />;
  const t = q.data.types.find((x: any) => x.id === type);

  return (
    <View style={s.root}>
      <ScreenHeader title="New challenge" subtitle="1. Choose mode  2. Pick rival  3. Send" />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + 96 }]}>
        <Text style={s.step}>1 · Challenge mode</Text>
        {q.data.types.map((x: any) => (
          <Pressable key={x.id} testID={`new-type-${x.id}`} onPress={() => setType(x.id)} style={[s.opt, type === x.id && s.optOn]}>
            <Ionicons name={x.icon} size={22} color={type === x.id ? colors.brandSecondary : colors.muted} />
            <View style={{ flex: 1 }}>
              <Text style={s.body}>{x.name}</Text>
              <Text style={s.small}>
                Target {fmt(x.target)} {x.metric} · {fmtDuration(x.duration)} demo
              </Text>
            </View>
            {type === x.id && <Ionicons name="checkmark-circle" size={22} color={colors.brandPrimary} />}
          </Pressable>
        ))}
        {t && (
          <Card style={{ gap: 4 }}>
            <Text style={s.small}>{t.description}</Text>
            <Text style={s.small}>
              Rewards: win +{q.data.rewards.win.coins} coins/+{q.data.rewards.win.xp} XP · loss +{q.data.rewards.loss.coins}/+{q.data.rewards.loss.xp}
            </Text>
          </Card>
        )}

        <View style={s.stepRow}>
          <Text style={s.step}>2 · Opponent</Text>
          <DemoTag label="SAMPLE PLAYERS" />
        </View>
        {q.data.opponents.map((o: any) => (
          <Pressable key={o.id} testID={`new-opponent-${o.id}`} onPress={() => setOpp(o.id)} style={[s.opt, opp === o.id && s.optOn]}>
            <Avatar name={o.name} color={o.color} size={40} />
            <View style={{ flex: 1 }}>
              <Text style={s.body}>
                {o.name} {o.friend ? "· Friend" : ""}
              </Text>
              <Text style={s.small}>
                Level {o.level} · {o.wins} wins
              </Text>
            </View>
            {opp === o.id && <Ionicons name="checkmark-circle" size={22} color={colors.brandPrimary} />}
          </Pressable>
        ))}
      </ScrollView>
      <View style={[s.footer, { paddingBottom: insets.bottom + S.md }]}>
        <Button
          testID="new-send-button"
          label={type && opp ? "Send challenge" : "Select mode & opponent"}
          icon="paper-plane"
          disabled={!type || !opp}
          loading={send.isPending}
          onPress={() => send.mutate()}
        />
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: S.lg, gap: S.sm },
  step: { color: c.onSurface, fontFamily: F.display, fontSize: 16, marginTop: S.md },
  stepRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
  opt: { flexDirection: "row", alignItems: "center", gap: S.md, backgroundColor: c.card, borderRadius: R.md, padding: S.md, borderWidth: 1, borderColor: c.border, minHeight: 56 },
  optOn: { borderColor: c.brandPrimary, backgroundColor: c.brandTertiary },
  body: { color: c.onSurface, fontFamily: F.semi, fontSize: 15 },
  small: { color: c.muted, fontFamily: F.body, fontSize: 12 },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, padding: S.lg, backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.border },
}));
