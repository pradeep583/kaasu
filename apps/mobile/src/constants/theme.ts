import { useColorScheme } from "react-native";

/** Same palette as the web app, so the two feel like one product. */
const light = {
  dark: false,
  bg: "#edf0f6",
  ink: "#101b3a",
  ink2: "#4a5677",
  rule: "rgba(16, 27, 58, 0.10)",
  glassFill: "rgba(255, 255, 255, 0.58)",
  edge: "rgba(255, 255, 255, 0.85)",
  bank: "#1f43c4",
  bank2: "#4a6dff",
  onBank: "#ffffff",
  credit: "#17795a",
  stamp: "#c0332a",
  amber: "#a8640c",
  aurora: ["rgba(82,120,255,0.55)", "rgba(176,112,255,0.42)", "rgba(40,214,184,0.42)"],
  cats: ["#1f43c4", "#17795a", "#c0332a", "#a8640c", "#7a3fb0", "#0e7490", "#b0307a", "#5b6b8c"],
} as const;

const dark = {
  dark: true,
  bg: "#0b1020",
  ink: "#e8ecf8",
  ink2: "#9aa6c4",
  rule: "rgba(255, 255, 255, 0.10)",
  glassFill: "rgba(28, 38, 72, 0.52)",
  edge: "rgba(255, 255, 255, 0.20)",
  bank: "#7c9bff",
  bank2: "#93adff",
  onBank: "#0b1020",
  credit: "#4fd1a1",
  stamp: "#ff7a70",
  amber: "#f2b24a",
  aurora: ["rgba(70,105,255,0.42)", "rgba(150,80,255,0.32)", "rgba(20,190,165,0.22)"],
  cats: ["#7c9bff", "#4fd1a1", "#ff7a70", "#f2b24a", "#c39bff", "#5ccbe0", "#ff8fc8", "#a3b0d1"],
} as const;

export type Theme = { [K in keyof typeof light]: (typeof light)[K] extends string ? string : (typeof light)[K] extends boolean ? boolean : readonly string[] };

export function useTheme(): Theme {
  return useColorScheme() === "dark" ? (dark as unknown as Theme) : (light as unknown as Theme);
}

export const Spacing = { one: 4, two: 8, three: 16, four: 24, five: 32 } as const;
/** Room to keep content clear of the floating tab bar. */
export const TabBarInset = 96;
