// Design tokens for StrideQuest. Dark-only theme (values from /app/design_guidelines.json).
// Components import `useTheme()` / `makeStyles` from here. Never add another colors file.

import { useMemo } from "react";
import { Appearance, StyleSheet } from "react-native";

export type ColorScheme = "light" | "dark";

const dark = {
  surface: "#0B1120",
  onSurface: "#F8FAFC",
  surfaceSecondary: "#1E293B",
  onSurfaceSecondary: "#F1F5F9",
  surfaceTertiary: "#334155",
  onSurfaceTertiary: "#E2E8F0",
  surfaceInverse: "#F8FAFC",
  onSurfaceInverse: "#0B1121",
  muted: "#94A3B8",

  brand: "#10B981",
  onBrand: "#022C22",
  brandPrimary: "#10B981",
  onBrandPrimary: "#022C22",
  brandSecondary: "#34D399",
  onBrandSecondary: "#022C22",
  brandTertiary: "#064E3B",
  onBrandTertiary: "#A7F3D0",

  success: "#10B981",
  onSuccess: "#022C22",
  warning: "#F59E0B",
  onWarning: "#451A03",
  error: "#EF4444",
  onError: "#450A0A",
  info: "#3B82F6",
  onInfo: "#1E3A8A",

  border: "#1E293B",
  borderStrong: "#334155",
  divider: "#1E293B",

  // game extras
  coin: "#FBBF24",
  xp: "#60A5FA",
  card: "#111A2E",
  mapBase: "#0A1628",
  fog: "#070D1A",
  river: "#1D4ED8",
  scrim: "rgba(2,6,23,0.72)",
  frameNeon: "#34D399",
  frameGold: "#FBBF24",
  frameIon: "#60A5FA",
};

export type ThemeColors = typeof dark;

export const defaultScheme = "dark" satisfies ColorScheme;

export const themes: { light: ThemeColors; dark: ThemeColors } = { light: dark, dark };

export function setColorScheme(scheme: ColorScheme | null) {
  Appearance.setColorScheme?.(scheme ?? "unspecified");
}

setColorScheme?.("dark");

export function useTheme(): { scheme: ColorScheme; colors: ThemeColors } {
  return { scheme: "dark", colors: dark };
}

export function makeStyles<T extends StyleSheet.NamedStyles<T> | StyleSheet.NamedStyles<any>>(
  factory: (colors: ThemeColors) => T & StyleSheet.NamedStyles<any>,
): () => T {
  return function useStyles(): T {
    const { colors } = useTheme();
    return useMemo(() => StyleSheet.create(factory(colors)), [colors]);
  };
}

export const F = {
  display: "SpaceGrotesk-Bold",
  displayMed: "SpaceGrotesk-Medium",
  body: "Inter-Regular",
  semi: "Inter-SemiBold",
  bold: "Inter-Bold",
};

export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const R = { sm: 6, md: 12, lg: 20, pill: 999 };
