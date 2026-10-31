import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { Avatar, Button, Card, DemoTag, ErrorView, IconName, LoadingView, ProgressBar, SectionHeader, Sheet } from "@/src/components/ui";
import { fmt, useAct, useGame } from "@/src/hooks";
import { usesNativeTabs } from "@/src/navigation";
import { F, makeStyles, R, S, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";

const FRAMES = [
  { id: "v_frame_neon", name: "Neon" },
  { id: "v_frame_ion", name: "Ion Pulse" },
  { id: "v_frame_gold", name: "Gold Crest" },
];

export default function Profile() {
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const { signOut } = useAuth();
  const q = useGame();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [signOutOpen, setSignOutOpen] = useState(false);
  const update = useAct((body: any) => api("/profile", { method: "PATCH", body }), () => {
    toast.show("Profile updated", "success");
    setEditing(false);
  });
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;

  if (q.isLoading) return <LoadingView label="Loading profile…" />;
  if (q.isError || !q.data) return <ErrorView message={(q.error as Error)?.message} onRetry={q.refetch} />;
  const g = q.data;
  const p = g.player;
  const ownedFrames = FRAMES.filter((f) => p.inventory.includes(f.id));
  const ownedBadges = p.inventory.filter((i: string) => i.startsWith("v_badge"));

  const links: { icon: IconName; label: string; to: string; id: string }[] = [
    { icon: "footsteps", label: "Activity & steps", to: "/activity", id: "activity" },
    { icon: "business", label: "Headquarters & territories", to: "/hq", id: "hq" },
    { icon: "bag-handle", label: "Rewards shop", to: "/shop", id: "shop" },
    { icon: "people", label: "Family accounts", to: "/family", id: "family" },
    { icon: "settings", label: "Settings, privacy & help", to: "/settings", id: "settings" },
    { icon: "briefcase", label: "Partner dashboard (concept)", to: "/partner", id: "partner" },
  ];

  return (
    <View style={s.root}>
      <View style={[s.header, { paddingTop: insets.top + S.sm }]}>
        <Text style={s.title}>Profile</Text>
      </View>
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: bottomChrome + S.xl }]}>
        <Card style={{ alignItems: "center", gap: S.sm }}>
          <Avatar avatar={p.avatar} frame={p.frame} name={p.username} size={88} testID="profile-avatar" />
          {editing ? (
            <View style={s.editRow}>
              <TextInput
                testID="profile-username-input"
                value={name}
                onChangeText={setName}
                style={s.input}
                maxLength={16}
                autoCapitalize="none"
                placeholder="Username"
                placeholderTextColor={colors.muted}
              />
              <Button testID="profile-username-save" small label="Save" loading={update.isPending} onPress={() => update.mutate({ username: name })} />
            </View>
          ) : (
            <Pressable
              testID="profile-edit-username"
              onPress={() => {
                setName(p.username);
                setEditing(true);
              }}
              style={s.nameRow}
            >
              <Text style={s.username} testID="profile-username">
                {p.username}
              </Text>
              <Ionicons name="pencil" size={16} color={colors.muted} />
            </Pressable>
          )}
          <Text style={s.small}>
            {g.user.email} · {g.user.auth_provider === "google" ? "Google sign-in" : "Email sign-in"}
          </Text>
          {g.user.is_demo_account && <DemoTag label="SHARED DEMO ACCOUNT" />}
          <View style={{ alignSelf: "stretch", gap: 6, marginTop: S.sm }}>
            <View style={s.rowBetween}>
              <Text style={s.lvl}>Level {g.level.level}</Text>
              <Text style={s.small}>
                {fmt(g.level.xp_into_level)}/{fmt(g.level.xp_for_next)} XP
              </Text>
            </View>
            <ProgressBar value={g.level.xp_into_level} max={g.level.xp_for_next} color={colors.xp} />
          </View>
          <View style={s.stats}>
            {[
              ["Coins", fmt(p.coins), colors.coin, "profile-coins"],
              ["Wins", String(p.wins), colors.brandSecondary, "profile-wins"],
              ["Areas", `${g.territories_owned}`, colors.onSurface, "profile-territories"],
              ["Found", `${g.collected}`, colors.onSurface, "profile-collected"],
            ].map(([l, v, c, id]) => (
              <View key={l} style={{ flex: 1, alignItems: "center" }}>
                <Text style={[s.statVal, { color: c }]} testID={id}>
                  {v}
                </Text>
                <Text style={s.small}>{l}</Text>
              </View>
            ))}
          </View>
        </Card>

        <SectionHeader title="Avatar" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: S.md }}>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Pressable key={i} testID={`profile-avatar-option-${i}`} onPress={() => update.mutate({ avatar: i })} style={[s.avOpt, p.avatar === i && { borderColor: colors.brandPrimary }]}>
              <Avatar avatar={i} name={p.username} size={52} />
            </Pressable>
          ))}
        </ScrollView>

        <SectionHeader title="Cosmetic frames" action="Get more" onAction={() => router.push("/shop")} testID="profile-shop-link" />
        <View style={s.chips}>
          <Pressable testID="profile-frame-none" onPress={() => update.mutate({ frame: "none" })} style={[s.chip, !p.frame && s.chipOn]}>
            <Text style={s.chipText}>None</Text>
          </Pressable>
          {ownedFrames.map((f) => (
            <Pressable key={f.id} testID={`profile-frame-${f.id}`} onPress={() => update.mutate({ frame: f.id })} style={[s.chip, p.frame === f.id && s.chipOn]}>
              <Text style={s.chipText}>{f.name}</Text>
            </Pressable>
          ))}
          {ownedFrames.length === 0 && <Text style={s.small}>Buy frames in the shop with coins.</Text>}
        </View>

        <SectionHeader title="Badges" />
        <View style={s.badges}>
          {g.badges.map((b: any) => (
            <View key={b.id} style={[s.badge, !b.earned && { opacity: 0.35 }]} testID={`profile-badge-${b.id}`}>
              <Ionicons name={b.earned ? b.icon : "lock-closed"} size={22} color={b.earned ? colors.coin : colors.muted} />
              <Text style={s.badgeName}>{b.name}</Text>
              <Text style={s.badgeDesc}>{b.desc}</Text>
            </View>
          ))}
          {ownedBadges.map((id: string) => (
            <View key={id} style={s.badge}>
              <Ionicons name="ribbon" size={22} color={colors.brandSecondary} />
              <Text style={s.badgeName}>{id === "v_badge_vanguard" ? "Vanguard" : "Pathfinder"}</Text>
              <Text style={s.badgeDesc}>Shop badge</Text>
            </View>
          ))}
        </View>

        <SectionHeader title="More" />
        {links.map((l) => (
          <Pressable key={l.id} testID={`profile-link-${l.id}`} onPress={() => router.push(l.to as any)} style={s.link}>
            <Ionicons name={l.icon} size={20} color={colors.brandSecondary} />
            <Text style={[s.body, { flex: 1 }]}>{l.label}</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
        ))}
        <Button testID="profile-signout-button" label="Sign out" icon="log-out" variant="ghost" onPress={() => setSignOutOpen(true)} style={{ marginTop: S.md }} />
      </ScrollView>

      <Sheet visible={signOutOpen} onClose={() => setSignOutOpen(false)} testID="signout-sheet">
        <Text style={s.sheetTitle}>Sign out?</Text>
        <Text style={s.small}>Your progress is saved on the server and will be here when you return.</Text>
        <Button testID="signout-confirm-button" label="Sign out" variant="danger" onPress={() => signOut()} />
        <Button testID="signout-cancel-button" label="Cancel" variant="secondary" onPress={() => setSignOutOpen(false)} />
      </Sheet>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  header: { paddingHorizontal: S.lg, paddingBottom: S.md, borderBottomWidth: 1, borderBottomColor: c.border },
  title: { color: c.onSurface, fontFamily: F.display, fontSize: 24 },
  content: { padding: S.lg, gap: S.sm },
  username: { color: c.onSurface, fontFamily: F.display, fontSize: 24 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: S.sm, minHeight: 44 },
  editRow: { flexDirection: "row", gap: S.sm, alignSelf: "stretch" },
  input: { flex: 1, minHeight: 44, backgroundColor: c.surfaceSecondary, borderRadius: R.md, paddingHorizontal: S.md, color: c.onSurface, fontFamily: F.body, borderWidth: 1, borderColor: c.borderStrong },
  small: { color: c.muted, fontFamily: F.body, fontSize: 12 },
  body: { color: c.onSurface, fontFamily: F.semi, fontSize: 15 },
  lvl: { color: c.xp, fontFamily: F.display, fontSize: 15 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between" },
  stats: { flexDirection: "row", alignSelf: "stretch", marginTop: S.md },
  statVal: { fontFamily: F.display, fontSize: 18 },
  avOpt: { borderWidth: 2, borderColor: "transparent", borderRadius: 32, padding: 2, flexShrink: 0 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: S.sm, alignItems: "center" },
  chip: { height: 36, paddingHorizontal: S.lg, borderRadius: R.pill, borderWidth: 1, borderColor: c.borderStrong, justifyContent: "center", backgroundColor: c.card },
  chipOn: { borderColor: c.brandPrimary, backgroundColor: c.brandTertiary },
  chipText: { color: c.onSurface, fontFamily: F.semi, fontSize: 13 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: S.sm },
  badge: { width: "31.5%", backgroundColor: c.card, borderRadius: R.md, padding: S.md, alignItems: "center", gap: 4, borderWidth: 1, borderColor: c.border },
  badgeName: { color: c.onSurface, fontFamily: F.semi, fontSize: 12, textAlign: "center" },
  badgeDesc: { color: c.muted, fontFamily: F.body, fontSize: 10, textAlign: "center" },
  link: { flexDirection: "row", alignItems: "center", gap: S.md, backgroundColor: c.card, borderRadius: R.md, padding: S.md, minHeight: 52, borderWidth: 1, borderColor: c.border },
  sheetTitle: { color: c.onSurface, fontFamily: F.display, fontSize: 20 },
}));
