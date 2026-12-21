import { useTheme } from "@/contexts/theme-context";

const light = {
  background: "#F3F6FC",
  raised: "#FFFFFF",
  sunken: "#E4EAF5",
  line: "#D3DBEA",
  text: "#0B1437",
  textMuted: "#4C587B",
  accent: "#0B1437",
  onAccent: "#FFFFFF",
  link: "#066B50",
  danger: "#A81E3A",
  // The moon, and the character colours in passwords
  moonLit: "#12A880",
  moonDark: "#CFD8E8",
  disc: "#0B1437",
  digit: "#066B50",
  symbol: "#A63F0C",
  scrim: "rgba(11, 20, 55, 0.45)",
};

const dark: typeof light = {
  background: "#0B1437",
  raised: "#152050",
  sunken: "#18245A",
  line: "#2B386E",
  text: "#F1F5FF",
  textMuted: "#A9B5DA",
  accent: "#6FF0C6",
  onAccent: "#0B1437",
  link: "#6FF0C6",
  danger: "#FF9DAB",
  moonLit: "#6FF0C6",
  moonDark: "#2E3C78",
  disc: "#EFFFF9",
  digit: "#6FF0C6",
  symbol: "#FFB48C",
  scrim: "rgba(4, 8, 26, 0.7)",
};

export type Colors = typeof light;

export const useColors = (): Colors =>
  useTheme().actualTheme === "dark" ? dark : light;

/**
 * Atkinson Hyperlegible is drawn so similar characters (0 and O, 1, l and I)
 * can't be confused, which matters when reading a password or typing it.
 */
export const Fonts = {
  regular: "AtkinsonHyperlegibleNext_400Regular",
  semibold: "AtkinsonHyperlegibleNext_600SemiBold",
  bold: "AtkinsonHyperlegibleNext_800ExtraBold",
  mono: "AtkinsonHyperlegibleMono_500Medium",
};

/** Space between the screen edge and content */
export const GUTTER = 24;
