import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Switch, Text, TextInput, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { Button, Card, DemoTag, ErrorView, LoadingView, SectionHeader, ScreenHeader, Sheet } from "@/src/components/ui";
import { useAct, useGame } from "@/src/hooks";
import { isTestStore, useSubscription } from "@/src/revenuecat";
import { F, makeStyles, R, S, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";

const NOTIF = [
  { key: "notif_invites", label: "Challenge invites" },
  { key: "notif_quests", label: "Daily quest reminders" },
  { key: "notif_results", label: "Match results" },
];
const PRIVACY = [
  { key: "profile_public", label: "Public profile", hint: "Others can see your username, level and badges" },
  { key: "show_on_leaderboard", label: "Appear on leaderboards", hint: "Only username, level and score are ever shown" },
  { key: "share_area", label: "Share approximate area", hint: "Neighbourhood-level only; exact location is never shared" },
];
const REPORT_CATS = ["Bug", "Cheating", "Offensive name", "Privacy", "Other"];

export default function Settings() {
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { clearLocal } = useAuth();
  const q = useGame();
  const [cat, setCat] = useState("Bug");
  const [msg, setMsg] = useState("");
  const [delOpen, setDelOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [confirm, setConfirm] = useState("");

  const setSetting = useAct((body: any) => api("/settings", { method: "PATCH", body }));
  const router = useRouter();
  const subscription = useSubscription();
  const report = useAct(() => api("/reports", { method: "POST", body: { category: cat, message: msg } }), (r) => {
    setMsg("");
    toast.show(`Report sent (ref ${r.report_id})`, "success");
  });
  const reset = useAct(() => api("/demo/reset", { method: "POST" }), () => {
    setResetOpen(false);
    toast.show("Demo progress reset", "success");
  });
  const del = useAct(() => api("/account/delete", { method: "POST", body: { confirm } }), async () => {
    setDelOpen(false);
    await clearLocal();
  });

  if (q.isLoading) return <LoadingView />;
  if (q.isError || !q.data) return <ErrorView message={(q.error as Error)?.message} onRetry={q.refetch} />;
  const st = q.data.player.settings;
  const premium = subscription.isSubscribed;

  return (
    <View style={s.root}>
      <ScreenHeader title="Settings" subtitle="Notifications, privacy & account" />
      <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={[s.content, { paddingBottom: insets.bottom + S.xl }]} keyboardShouldPersistTaps="handled">
        <SectionHeader title="Notifications" />
        <Card style={s.group}>
          {NOTIF.map((n) => (
            <View key={n.key} style={s.row}>
              <Text style={[s.body, { flex: 1 }]}>{n.label}</Text>
              <Switch
                testID={`setting-${n.key}`}
                value={st[n.key]}
                onValueChange={(v) => setSetting.mutate({ [n.key]: v })}
                trackColor={{ true: colors.brandPrimary, false: colors.surfaceTertiary }}
                thumbColor={colors.onSurface}
              />
            </View>
          ))}
          <Text style={s.small}>Preferences are saved. Push delivery is not enabled in this demo build.</Text>
        </Card>

        <SectionHeader title="Privacy" />
        <Card style={s.group}>
          {PRIVACY.map((n) => (
            <View key={n.key} style={s.row}>
              <View style={{ flex: 1 }}>
                <Text style={s.body}>{n.label}</Text>
                <Text style={s.small}>{n.hint}</Text>
              </View>
              <Switch
                testID={`setting-${n.key}`}
                value={st[n.key]}
                onValueChange={(v) => setSetting.mutate({ [n.key]: v })}
                trackColor={{ true: colors.brandPrimary, false: colors.surfaceTertiary }}
                thumbColor={colors.onSurface}
              />
            </View>
          ))}
          <View style={s.row}>
            <Ionicons name="lock-closed" size={18} color={colors.brandSecondary} />
            <Text style={[s.small, { flex: 1 }]}>Ads are never targeted using location or children&apos;s activity. Exact and home locations are never shown to other players.</Text>
          </View>
        </Card>

        <SectionHeader title="Subscription" />
        <Card style={s.group} testID="subscription-card">
          <View style={s.row}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", gap: S.sm, alignItems: "center" }}>
                <Text style={s.body}>StrideQuest Premium</Text>
                {isTestStore && <DemoTag label="TEST STORE" />}
              </View>
              <Text style={s.small} testID="settings-premium-status">
                {premium ? "Active — ads are off." : "Removes all ads. Billed through Apple / Google via RevenueCat."}
              </Text>
            </View>
          </View>
          <Button
            testID="settings-premium-button"
            label={premium ? "Manage Premium" : "View Premium plans"}
            icon="diamond"
            variant={premium ? "secondary" : "primary"}
            onPress={() => router.push("/premium")}
          />
          <Text style={s.small} testID="ads-policy">
            Ad policy: never on Home, never during walking, exploring or an active match. At most one placeholder after a finished match, every 15 minutes, never for Premium.
          </Text>
        </Card>

        <SectionHeader title="Help & reporting" />
        <Card style={s.group}>
          <View style={s.chips}>
            {REPORT_CATS.map((c) => (
              <Pressable key={c} testID={`report-cat-${c}`} onPress={() => setCat(c)} style={[s.chip, cat === c && s.chipOn]}>
                <Text style={s.chipText}>{c}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            testID="report-message-input"
            value={msg}
            onChangeText={setMsg}
            placeholder="Describe the problem (5+ characters)"
            placeholderTextColor={colors.muted}
            multiline
            style={s.textarea}
            maxLength={1000}
          />
          <Button testID="report-submit-button" label="Send report" icon="send" disabled={msg.trim().length < 5} loading={report.isPending} onPress={() => report.mutate()} />
        </Card>

        <SectionHeader title="Account" />
        <Card style={s.group}>
          <Button testID="settings-reset-demo-button" label="Reset demo progress" icon="refresh" variant="secondary" onPress={() => setResetOpen(true)} />
          <Button testID="settings-delete-account-button" label="Delete account" icon="trash" variant="danger" onPress={() => setDelOpen(true)} />
          <Text style={s.small}>Deleting removes your profile, activity, matches and sessions from our servers.</Text>
          <View style={{ flexDirection: "row", gap: S.sm }}>
            <Button testID="settings-privacy-link" small label="Privacy Policy" variant="ghost" onPress={() => router.push({ pathname: "/policy", params: { doc: "privacy" } })} style={{ flex: 1 }} />
            <Button testID="settings-terms-link" small label="Terms of Use" variant="ghost" onPress={() => router.push({ pathname: "/policy", params: { doc: "terms" } })} style={{ flex: 1 }} />
          </View>
        </Card>
      </KeyboardAwareScrollView>

      <Sheet visible={resetOpen} onClose={() => setResetOpen(false)} testID="reset-sheet">
        <Text style={s.sheetTitle}>Reset demo progress?</Text>
        <Text style={s.small}>Coins, XP, map, territories, matches and inventory go back to the starting state. Your login stays.</Text>
        <Button testID="reset-confirm-button" label="Reset progress" variant="danger" loading={reset.isPending} onPress={() => reset.mutate()} />
        <Button testID="reset-cancel-button" label="Cancel" variant="secondary" onPress={() => setResetOpen(false)} />
      </Sheet>

      <Sheet visible={delOpen} onClose={() => setDelOpen(false)} testID="delete-sheet">
        <Text style={s.sheetTitle}>Delete account permanently?</Text>
        <Text style={s.small}>This cannot be undone. Type DELETE to confirm.</Text>
        <TextInput testID="delete-confirm-input" value={confirm} onChangeText={setConfirm} autoCapitalize="characters" style={s.input} placeholder="DELETE" placeholderTextColor={colors.muted} />
        <Button testID="delete-confirm-button" label="Delete my account" variant="danger" disabled={confirm !== "DELETE"} loading={del.isPending} onPress={() => del.mutate()} />
        <Button testID="delete-cancel-button" label="Cancel" variant="secondary" onPress={() => setDelOpen(false)} />
      </Sheet>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: S.lg, gap: S.sm },
  group: { gap: S.md },
  row: { flexDirection: "row", alignItems: "center", gap: S.md, minHeight: 44 },
  body: { color: c.onSurface, fontFamily: F.semi, fontSize: 15 },
  small: { color: c.muted, fontFamily: F.body, fontSize: 12 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: S.sm },
  chip: { height: 36, paddingHorizontal: S.md, borderRadius: R.pill, borderWidth: 1, borderColor: c.borderStrong, justifyContent: "center" },
  chipOn: { borderColor: c.brandPrimary, backgroundColor: c.brandTertiary },
  chipText: { color: c.onSurface, fontFamily: F.semi, fontSize: 13 },
  textarea: { minHeight: 96, backgroundColor: c.surfaceSecondary, borderRadius: R.md, padding: S.md, color: c.onSurface, fontFamily: F.body, textAlignVertical: "top", borderWidth: 1, borderColor: c.borderStrong },
  input: { minHeight: 48, backgroundColor: c.surface, borderRadius: R.md, paddingHorizontal: S.md, color: c.onSurface, fontFamily: F.body, borderWidth: 1, borderColor: c.borderStrong },
  sheetTitle: { color: c.onSurface, fontFamily: F.display, fontSize: 20 },
}));
