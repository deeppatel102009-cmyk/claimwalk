import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useState } from "react";
import { Pressable, Switch, Text, TextInput, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { Button, Card, DemoTag, EmptyView, ErrorView, LoadingView, ScreenHeader, Sheet } from "@/src/components/ui";
import { useAct, useApi } from "@/src/hooks";
import { F, makeStyles, R, S, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";

const MINUTES = [30, 60, 90, 120];

function ChildCard({ c, onUnlink }: { c: any; onUnlink: () => void }) {
  const s = useStyles();
  const { colors } = useTheme();
  const toast = useToast();
  const patch = useAct((body: any) => api(`/family/children/${c.id}`, { method: "PATCH", body }));
  const decide = useAct(
    ({ aid, approve }: { aid: string; approve: boolean }) => api(`/family/children/${c.id}/approvals/${aid}`, { method: "POST", body: { approve } }),
    (r) => toast.show(r.approved ? "Approved" : "Declined", "success"),
  );
  const toggles = [
    { key: "approve_challenges", label: "Approve challenges before they start" },
    { key: "approve_rewards", label: "Approve reward redemptions" },
    { key: "leaderboard_visible", label: "Visible on public leaderboards" },
  ];
  return (
    <Card style={{ gap: S.md }} testID={`child-${c.id}`}>
      <View style={s.rowBetween}>
        <View>
          <Text style={s.title}>{c.name}</Text>
          <Text style={s.small}>
            Age {c.age} · Link code {c.link_code}
          </Text>
        </View>
        <DemoTag label="MOCK" />
      </View>
      {toggles.map((t) => (
        <View key={t.key} style={s.row}>
          <Text style={[s.body, { flex: 1 }]}>{t.label}</Text>
          <Switch
            testID={`child-${c.id}-${t.key}`}
            value={c[t.key]}
            onValueChange={(v) => patch.mutate({ [t.key]: v })}
            trackColor={{ true: colors.brandPrimary, false: colors.surfaceTertiary }}
            thumbColor={colors.onSurface}
          />
        </View>
      ))}
      <Text style={s.body}>Daily screen-time limit</Text>
      <View style={s.chips}>
        {MINUTES.map((m) => (
          <Pressable key={m} testID={`child-${c.id}-minutes-${m}`} onPress={() => patch.mutate({ daily_minutes: m })} style={[s.chip, c.daily_minutes === m && s.chipOn]}>
            <Text style={s.chipText}>{m} min</Text>
          </Pressable>
        ))}
      </View>
      <View style={s.locked}>
        <Ionicons name="lock-closed" size={16} color={colors.brandSecondary} />
        <Text style={[s.small, { flex: 1 }]}>Location sharing and direct messaging are always off for child profiles.</Text>
      </View>
      {c.pending.length > 0 && <Text style={s.body}>Pending approvals</Text>}
      {c.pending.map((a: any) => (
        <View key={a.id} style={s.approval} testID={`approval-${a.id}`}>
          <Ionicons name={a.kind === "challenge" ? "flash" : "gift"} size={18} color={colors.warning} />
          <Text style={[s.small, { flex: 1, color: colors.onSurface }]}>{a.label}</Text>
          <Button small testID={`approval-approve-${a.id}`} label="Approve" onPress={() => decide.mutate({ aid: a.id, approve: true })} />
          <Button small testID={`approval-deny-${a.id}`} label="Deny" variant="ghost" onPress={() => decide.mutate({ aid: a.id, approve: false })} />
        </View>
      ))}
      <Button testID={`child-${c.id}-unlink`} label="Unlink profile" icon="unlink" variant="ghost" onPress={onUnlink} />
    </Card>
  );
}

export default function Family() {
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const q = useApi<any>(["family"], "/family");
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [unlinkId, setUnlinkId] = useState<string | null>(null);
  const add = useAct(() => api("/family/children", { method: "POST", body: { name: name.trim(), age: Number(age) } }), () => {
    setName("");
    setAge("");
    toast.show("Child profile added (mock)", "success");
  });
  const unlink = useAct((id: string) => api(`/family/children/${id}`, { method: "DELETE" }), () => {
    setUnlinkId(null);
    toast.show("Profile unlinked", "success");
  });
  const ageNum = Number(age);
  const valid = name.trim().length >= 2 && ageNum >= 6 && ageNum <= 17;

  if (q.isLoading) return <LoadingView />;
  if (q.isError || !q.data) return <ErrorView message={(q.error as Error)?.message} onRetry={q.refetch} />;

  return (
    <View style={s.root}>
      <ScreenHeader title="Family accounts" subtitle="Parent-managed child profiles" />
      <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={[s.content, { paddingBottom: insets.bottom + S.xl }]} keyboardShouldPersistTaps="handled">
        <View style={s.notice} testID="family-mock-notice">
          <Ionicons name="warning" size={18} color={colors.warning} />
          <Text style={s.noticeText}>{q.data.note} Before public release this needs a compliant parental-consent process (e.g. COPPA / GDPR-K) and data-deletion flows.</Text>
        </View>

        {q.data.children.length === 0 ? (
          <EmptyView testID="family-empty" icon="people-outline" text="No child profiles linked yet." />
        ) : (
          q.data.children.map((c: any) => <ChildCard key={c.id} c={c} onUnlink={() => setUnlinkId(c.id)} />)
        )}

        <Card style={{ gap: S.md }}>
          <Text style={s.title}>Add a child profile</Text>
          <TextInput testID="family-name-input" value={name} onChangeText={setName} placeholder="First name or nickname" placeholderTextColor={colors.muted} style={s.input} maxLength={16} />
          <TextInput testID="family-age-input" value={age} onChangeText={(t) => setAge(t.replace(/[^0-9]/g, ""))} placeholder="Age (6–17)" placeholderTextColor={colors.muted} keyboardType="number-pad" style={s.input} maxLength={2} />
          <Button testID="family-add-button" label="Add profile" icon="person-add" disabled={!valid} loading={add.isPending} onPress={() => add.mutate()} />
        </Card>
      </KeyboardAwareScrollView>

      <Sheet visible={!!unlinkId} onClose={() => setUnlinkId(null)} testID="unlink-sheet">
        <Text style={s.title}>Unlink this profile?</Text>
        <Text style={s.small}>The child profile and its parental settings will be removed from your family.</Text>
        <Button testID="unlink-confirm-button" label="Unlink" variant="danger" loading={unlink.isPending} onPress={() => unlinkId && unlink.mutate(unlinkId)} />
        <Button testID="unlink-cancel-button" label="Cancel" variant="secondary" onPress={() => setUnlinkId(null)} />
      </Sheet>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: S.lg, gap: S.md },
  notice: { flexDirection: "row", gap: S.sm, padding: S.md, borderRadius: R.md, backgroundColor: "rgba(245,158,11,0.08)", borderWidth: 1, borderColor: "rgba(245,158,11,0.4)" },
  noticeText: { color: c.onSurfaceTertiary, fontFamily: F.body, fontSize: 12, flex: 1 },
  title: { color: c.onSurface, fontFamily: F.display, fontSize: 18 },
  body: { color: c.onSurface, fontFamily: F.semi, fontSize: 14 },
  small: { color: c.muted, fontFamily: F.body, fontSize: 12 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: S.md, minHeight: 44 },
  chips: { flexDirection: "row", gap: S.sm, flexWrap: "wrap" },
  chip: { height: 36, paddingHorizontal: S.md, borderRadius: R.pill, borderWidth: 1, borderColor: c.borderStrong, justifyContent: "center" },
  chipOn: { borderColor: c.brandPrimary, backgroundColor: c.brandTertiary },
  chipText: { color: c.onSurface, fontFamily: F.semi, fontSize: 13 },
  locked: { flexDirection: "row", gap: S.sm, alignItems: "center", padding: S.sm, borderRadius: R.sm, backgroundColor: c.surfaceSecondary },
  approval: { flexDirection: "row", alignItems: "center", gap: S.sm, flexWrap: "wrap", padding: S.sm, borderRadius: R.md, backgroundColor: c.surfaceSecondary },
  input: { minHeight: 48, backgroundColor: c.surfaceSecondary, borderRadius: R.md, paddingHorizontal: S.md, color: c.onSurface, fontFamily: F.body, borderWidth: 1, borderColor: c.borderStrong },
}));
