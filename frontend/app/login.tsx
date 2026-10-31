import { Ionicons } from "@react-native-vector-icons/ionicons";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth";
import { Button } from "@/src/components/ui";
import { F, makeStyles, R, S, useTheme } from "@/src/theme";

const BG = "https://images.unsplash.com/photo-1672872476232-da16b45c9001?w=1200&q=70";

export default function Login() {
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { signInEmail, register, signInGoogle } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"email" | "google" | null>(null);

  const submit = async () => {
    setError(null);
    if (!email.includes("@")) return setError("Enter a valid email");
    if (password.length < 8) return setError("Password must be at least 8 characters");
    if (mode === "signup" && name.trim().length < 2) return setError("Choose a player name (2+ characters)");
    setBusy("email");
    try {
      if (mode === "signin") await signInEmail(email.trim(), password);
      else await register(name.trim(), email.trim(), password);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };

  const google = async () => {
    setError(null);
    setBusy("google");
    try {
      await signInGoogle();
    } catch (e: any) {
      setError(e.message ?? "Google sign-in failed");
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={s.root}>
      <Image source={{ uri: BG }} style={s.bg} contentFit="cover" />
      <LinearGradient colors={["transparent", colors.surface]} locations={[0, 0.55]} style={s.bg} />
      <KeyboardAwareScrollView
        bottomOffset={24}
        contentContainerStyle={[s.content, { paddingTop: insets.top + 80, paddingBottom: insets.bottom + S.xl }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={s.logoRow}>
          <View style={s.logo}>
            <Ionicons name="footsteps" size={26} color={colors.onBrandPrimary} />
          </View>
          <Text style={s.brand}>StrideQuest</Text>
        </View>
        <Text style={s.tagline}>Walk. Explore. Conquer your city.</Text>

        <View style={s.panel}>
          <View style={s.seg}>
            {(["signin", "signup"] as const).map((m) => (
              <Pressable
                key={m}
                testID={`auth-mode-${m}`}
                onPress={() => {
                  setMode(m);
                  setError(null);
                }}
                style={[s.segBtn, mode === m && s.segOn]}
              >
                <Text style={[s.segText, mode === m && { color: colors.onBrandPrimary }]}>{m === "signin" ? "Sign in" : "Create account"}</Text>
              </Pressable>
            ))}
          </View>

          {mode === "signup" && (
            <TextInput
              testID="auth-name-input"
              placeholder="Player name"
              placeholderTextColor={colors.muted}
              value={name}
              onChangeText={setName}
              style={s.input}
              maxLength={24}
            />
          )}
          <TextInput
            testID="auth-email-input"
            placeholder="Email"
            placeholderTextColor={colors.muted}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            style={s.input}
          />
          <TextInput
            testID="auth-password-input"
            placeholder="Password (8+ characters)"
            placeholderTextColor={colors.muted}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            style={s.input}
            onSubmitEditing={submit}
          />
          {error && (
            <Text testID="auth-error-text" style={s.error}>
              {error}
            </Text>
          )}
          <Button
            testID="auth-submit-button"
            label={mode === "signin" ? "Sign in" : "Create account"}
            onPress={submit}
            loading={busy === "email"}
            disabled={!!busy}
          />
          <View style={s.orRow}>
            <View style={s.line} />
            <Text style={s.or}>or</Text>
            <View style={s.line} />
          </View>
          <Button
            testID="auth-google-button"
            label="Continue with Google"
            icon="logo-google"
            variant="secondary"
            onPress={google}
            loading={busy === "google"}
            disabled={!!busy}
          />
          <Pressable
            testID="auth-fill-demo-button"
            onPress={() => {
              setMode("signin");
              setEmail("demo@stridequest.app");
              setPassword("StrideDemo2026");
            }}
            style={s.demoBox}
          >
            <Ionicons name="game-controller" size={18} color={colors.warning} />
            <Text style={s.demoText}>Use the shared demo account (sample progress, not for private data)</Text>
          </Pressable>
        </View>
      </KeyboardAwareScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  bg: { position: "absolute", top: 0, left: 0, right: 0, height: "70%" },
  content: { paddingHorizontal: S.lg, flexGrow: 1, justifyContent: "flex-end" },
  logoRow: { flexDirection: "row", alignItems: "center", gap: S.md },
  logo: { width: 48, height: 48, borderRadius: R.md, backgroundColor: c.brandPrimary, alignItems: "center", justifyContent: "center" },
  brand: { color: c.onSurface, fontFamily: F.display, fontSize: 34 },
  tagline: { color: c.onSurfaceTertiary, fontFamily: F.semi, fontSize: 16, marginTop: S.sm, marginBottom: S.xl },
  panel: { gap: S.md, backgroundColor: c.card, borderRadius: R.lg, padding: S.lg, borderWidth: 1, borderColor: c.border, maxWidth: 520, width: "100%", alignSelf: "center" },
  seg: { flexDirection: "row", backgroundColor: c.surfaceSecondary, borderRadius: R.md, padding: 4 },
  segBtn: { flex: 1, minHeight: 40, alignItems: "center", justifyContent: "center", borderRadius: R.sm },
  segOn: { backgroundColor: c.brandPrimary },
  segText: { color: c.muted, fontFamily: F.semi, fontSize: 14 },
  input: { minHeight: 50, backgroundColor: c.surfaceSecondary, borderRadius: R.md, paddingHorizontal: S.lg, color: c.onSurface, fontFamily: F.body, fontSize: 15, borderWidth: 1, borderColor: c.borderStrong },
  error: { color: c.error, fontFamily: F.semi, fontSize: 13 },
  orRow: { flexDirection: "row", alignItems: "center", gap: S.sm },
  line: { flex: 1, height: 1, backgroundColor: c.border },
  or: { color: c.muted, fontFamily: F.body, fontSize: 12 },
  demoBox: { flexDirection: "row", gap: S.sm, alignItems: "center", padding: S.md, borderRadius: R.md, borderWidth: 1, borderColor: c.warning, borderStyle: "dashed" },
  demoText: { color: c.onSurfaceTertiary, fontFamily: F.body, fontSize: 12, flex: 1 },
}));
