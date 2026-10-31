import { Ionicons } from "@react-native-vector-icons/ionicons";
import { createContext, PropsWithChildren, useCallback, useContext, useRef, useState } from "react";
import { Text, View } from "react-native";
import Animated, { FadeInUp, FadeOutUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { F, makeStyles, useTheme } from "@/src/theme";

type Kind = "success" | "error" | "info";
type ToastCtx = { show: (msg: string, kind?: Kind) => void };
const Ctx = createContext<ToastCtx>({ show: () => {} });

export function ToastProvider({ children }: PropsWithChildren) {
  const [toast, setToast] = useState<{ msg: string; kind: Kind; id: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const s = useStyles();

  const show = useCallback((msg: string, kind: Kind = "info") => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ msg, kind, id: Date.now() });
    timer.current = setTimeout(() => setToast(null), 2800);
  }, []);

  const tone = toast?.kind === "error" ? colors.error : toast?.kind === "success" ? colors.brandPrimary : colors.info;
  return (
    <Ctx.Provider value={{ show }}>
      {children}
      {toast && (
        <Animated.View
          key={toast.id}
          entering={FadeInUp}
          exiting={FadeOutUp}
          pointerEvents="none"
          style={[s.wrap, { bottom: insets.bottom + 88 }]}
        >
          <View testID="toast-message" style={[s.toast, { borderColor: tone }]}>
            <Ionicons
              name={toast.kind === "error" ? "alert-circle" : toast.kind === "success" ? "checkmark-circle" : "information-circle"}
              size={20}
              color={tone}
            />
            <Text style={s.text}>{toast.msg}</Text>
          </View>
        </Animated.View>
      )}
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);

const useStyles = makeStyles((c) => ({
  wrap: { position: "absolute", left: 16, right: 16, alignItems: "center" },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: c.surfaceSecondary,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    maxWidth: 480,
    width: "100%",
  },
  text: { color: c.onSurface, fontFamily: F.semi, fontSize: 14, flex: 1 },
}));
