import { useLocalSearchParams } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ScreenHeader } from "@/src/components/ui";
import { F, makeStyles, S } from "@/src/theme";

const DOCS: Record<string, { title: string; sections: [string, string][] }> = {
  privacy: {
    title: "Privacy Policy",
    sections: [
      ["What we collect", "Your email, player name and sign-in method; game progress (steps you log, coins, XP, matches, items); settings and any reports you send. In the default Real world mode your location is read only while the Explore screen is open. Each position is sent with a single request to place and verify collectibles; it is not stored as a history. Only the collectibles placed near you, plus your last claim position for anti-cheat checks, are kept. Collectible spots older than 2 days are cleared the next time you open Explore, and everything is removed if you delete your account. Demo mode uses a simulated map and simulated steps."],
      ["What we never do", "We never show your exact or home location to other players, never sell your data, and never use location or children's activity to target ads. Leaderboards show only username, level and score."],
      ["Payments", "Subscriptions are processed by Apple or Google through RevenueCat. We do not see or store your card details."],
      ["AI features", "Match recaps send only game facts (usernames, mode, scores) to an AI provider to write the text. No email, location or account details are sent."],
      ["Children", "Child profiles are parent-managed, have location sharing and messaging switched off, and require parental approval for selected actions."],
      ["Your choices", "You can change privacy settings, reset your progress, or permanently delete your account and data at any time in Settings."],
      ["Contact", "Use Settings → Help & reporting to reach us about privacy questions or data requests."],
    ],
  },
  terms: {
    title: "Terms of Use",
    sections: [
      ["Using StrideQuest", "StrideQuest is a game that encourages walking. Always stay aware of your surroundings, follow traffic rules and never trespass while playing."],
      ["Virtual items", "Coins, XP, badges and items are virtual, have no cash value and cannot be exchanged for money. Real-world rewards shown in the shop are demo items until a partner offer is announced."],
      ["Fair play", "Do not cheat, fake activity, use multiple accounts to abuse rewards or harass others. We may review suspicious activity before taking action."],
      ["Subscriptions", "Premium auto-renews until cancelled. Manage or cancel in your App Store or Google Play account settings. Prices are shown before purchase."],
      ["Health", "StrideQuest is not medical advice. Consult a professional before starting a new exercise routine."],
      ["Changes", "We may update the game and these terms. Continued use after changes means you accept them."],
    ],
  },
};

export default function Legal() {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { doc } = useLocalSearchParams<{ doc?: string }>();
  const d = DOCS[doc === "terms" ? "terms" : "privacy"];
  return (
    <View style={s.root}>
      <ScreenHeader title={d.title} subtitle="StrideQuest" />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + S.xl }]} testID={`legal-${doc ?? "privacy"}`}>
        {d.sections.map(([h, t]) => (
          <View key={h} style={{ gap: 4 }}>
            <Text style={s.h}>{h}</Text>
            <Text style={s.p}>{t}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: S.lg, gap: S.lg },
  h: { color: c.onSurface, fontFamily: F.display, fontSize: 16 },
  p: { color: c.onSurfaceTertiary, fontFamily: F.body, fontSize: 14, lineHeight: 21 },
}));
