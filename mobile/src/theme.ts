import { Platform, useColorScheme } from "react-native";
import { useThemeChoice } from "~/lib/theme-choice";

/** The website's colors (src/app/globals.css). */
const light = {
  bg: "#eceae3",
  surface: "#fbfaf6",
  surface2: "#f2efe8",
  ink: "#211f1b",
  muted: "#726e64",
  line: "#e2ded3",
  accent: "#1f4b6e",
  accentFg: "#ffffff",
  accentSoft: "#e7edf2",
  hot: "#8a2f2a",
};

const dark: typeof light = {
  bg: "#1a1917",
  surface: "#232120",
  surface2: "#2b2926",
  ink: "#ece8df",
  muted: "#a49e90",
  line: "#35322c",
  accent: "#86adcf",
  accentFg: "#10161c",
  accentSoft: "#26333e",
  hot: "#db7d72",
};

export type Colors = typeof light;

export function useColors(): Colors {
  const system = useColorScheme();
  const choice = useThemeChoice();
  return (choice === "system" ? system : choice) === "dark" ? dark : light;
}

export const serif = "Georgia";
export const mono = Platform.select({ ios: "Menlo", default: "monospace" });
