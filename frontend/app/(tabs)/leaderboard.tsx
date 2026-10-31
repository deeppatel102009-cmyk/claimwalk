import { useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar, DemoTag, EmptyView, ErrorView, LoadingView } from "@/src/components/ui";
import { fmt, useApi } from "@/src/hooks";
import { usesNativeTabs } from "@/src/navigation";
import { F, makeStyles, R, S, useTheme } from "@/src/theme";

const SCOPES = [
  { id: "global", label: "Global" },
  { id: "friends", label: "Friends" },
  { id: "weekly", label: "Weekly" },
];

export default function Leaderboard() {
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [scope, setScope] = useState("global");
  const q = useApi<any>(["leaderboard", scope], `/leaderboard?scope=${scope}`);
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;

  return (
    <View style={s.root}>
      <View style={[s.header, { paddingTop: insets.top + S.sm }]}>
        <View style={s.titleRow}>
          <Text style={s.title}>Leaderboard</Text>
          <DemoTag label="SAMPLE PLAYERS" />
        </View>
        <View style={s.seg}>
          {SCOPES.map((sc) => (
            <Pressable key={sc.id} testID={`leaderboard-scope-${sc.id}`} onPress={() => setScope(sc.id)} style={[s.segBtn, scope === sc.id && s.segOn]}>
              <Text style={[s.segText, scope === sc.id && { color: colors.onBrandPrimary }]}>{sc.label}</Text>
            </Pressable>
          ))}
        </View>
        {q.data && (
          <View style={s.me} testID="leaderboard-my-position">
            <Text style={s.meRank}>#{q.data.me.rank}</Text>
            <Text style={s.meText}>
              Your position · {fmt(q.data.me.score)} {scope === "weekly" ? "steps (demo)" : "XP"}
            </Text>
          </View>
        )}
      </View>
      {q.isLoading ? (
        <LoadingView label="Loading ranks…" />
      ) : q.isError || !q.data ? (
        <ErrorView message={(q.error as Error)?.message} onRetry={q.refetch} />
      ) : (
        <FlatList
          data={q.data.rows}
          keyExtractor={(r: any) => r.id}
          contentContainerStyle={[s.list, { paddingBottom: bottomChrome + S.xl }]}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={q.refetch} tintColor={colors.brandPrimary} />}
          ListEmptyComponent={<EmptyView icon="people-outline" text="No ranked players found" />}
          ListFooterComponent={<Text style={s.note}>{q.data.note} Leaderboards show only usernames, levels and scores — never emails or locations.</Text>}
          renderItem={({ item: r }) => (
            <View testID={r.is_me ? "leaderboard-row-me" : `leaderboard-row-${r.id}`} style={[s.row, r.is_me && s.rowMe]}>
              <Text style={[s.rank, r.rank <= 3 && { color: colors.coin }]}>{r.rank}</Text>
              <Avatar avatar={r.is_me ? r.avatar : undefined} frame={r.frame} name={r.name} color={r.color} size={40} />
              <View style={{ flex: 1 }}>
                <Text style={s.name} numberOfLines={1}>
                  {r.name}
                  {r.is_me ? " (you)" : ""}
                </Text>
                <Text style={s.small}>
                  Lv {r.level} · {r.wins} wins
                </Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={s.score}>{fmt(r.score)}</Text>
                <Text style={s.small}>{scope === "weekly" ? "steps" : "XP"}</Text>
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  header: { paddingHorizontal: S.lg, paddingBottom: S.md, gap: S.md, borderBottomWidth: 1, borderBottomColor: c.border },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { color: c.onSurface, fontFamily: F.display, fontSize: 24 },
  seg: { flexDirection: "row", backgroundColor: c.surfaceSecondary, borderRadius: R.md, padding: 4 },
  segBtn: { flex: 1, minHeight: 40, alignItems: "center", justifyContent: "center", borderRadius: R.sm },
  segOn: { backgroundColor: c.brandPrimary },
  segText: { color: c.muted, fontFamily: F.semi, fontSize: 14 },
  me: { flexDirection: "row", alignItems: "center", gap: S.md, padding: S.md, borderRadius: R.md, backgroundColor: c.brandTertiary },
  meRank: { color: c.onBrandTertiary, fontFamily: F.display, fontSize: 22 },
  meText: { color: c.onBrandTertiary, fontFamily: F.semi, fontSize: 13 },
  list: { padding: S.lg, gap: S.sm },
  row: { flexDirection: "row", alignItems: "center", gap: S.md, backgroundColor: c.card, borderRadius: R.md, padding: S.md, borderWidth: 1, borderColor: c.border },
  rowMe: { backgroundColor: c.brandTertiary, borderColor: c.brandPrimary },
  rank: { width: 26, color: c.muted, fontFamily: F.display, fontSize: 16, textAlign: "center" },
  name: { color: c.onSurface, fontFamily: F.semi, fontSize: 15 },
  small: { color: c.muted, fontFamily: F.body, fontSize: 12 },
  score: { color: c.onSurface, fontFamily: F.display, fontSize: 16 },
  note: { color: c.muted, fontFamily: F.body, fontSize: 11, marginTop: S.md },
}));
