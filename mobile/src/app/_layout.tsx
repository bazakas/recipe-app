import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { AccountButton, headerRight, homeLink } from "~/components/header";
import { SessionProvider, useSession } from "~/lib/session";
import { loadThemeChoice, useThemeChoice } from "~/lib/theme-choice";
import { useColors } from "~/theme";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <SessionProvider>
      <Screens />
    </SessionProvider>
  );
}

function Screens() {
  const c = useColors();
  const { session } = useSession();
  const themeChoice = useThemeChoice();
  const [themeLoaded, setThemeLoaded] = useState(false);
  const ready = session !== undefined && themeLoaded;

  useEffect(() => {
    loadThemeChoice().finally(() => setThemeLoaded(true));
  }, []);

  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  if (!ready) return null; // the splash screen is still up
  return (
    <>
      <StatusBar
        style={themeChoice === "system" ? "auto" : themeChoice === "dark" ? "light" : "dark"}
      />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.bg },
          headerTintColor: c.accent,
          title: "", // the screens show their own headings
          ...homeLink,
          ...headerRight(<AccountButton />),
          headerShadowVisible: false,
          headerBackButtonDisplayMode: "minimal",
          contentStyle: { backgroundColor: c.bg },
        }}
      >
        <Stack.Protected guard={session !== null}>
          <Stack.Screen name="index" />
          <Stack.Screen name="books/[bookId]" />
          <Stack.Screen name="recipes/[recipeId]" />
          <Stack.Screen name="add" />
          <Stack.Screen name="account" options={headerRight(null)} />
          <Stack.Screen name="weights" options={headerRight(null)} />
        </Stack.Protected>
        <Stack.Protected guard={session === null}>
          <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}
