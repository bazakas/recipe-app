import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { SessionProvider, useSession } from "~/lib/session";
import { serif, useColors } from "~/theme";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <SessionProvider>
      <StatusBar style="auto" />
      <Screens />
    </SessionProvider>
  );
}

function Screens() {
  const c = useColors();
  const { session } = useSession();
  const ready = session !== undefined;

  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  if (!ready) return null; // the splash screen is still up
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: c.bg },
        headerTintColor: c.accent,
        headerTitleStyle: { color: c.ink, fontFamily: serif },
        headerShadowVisible: false,
        headerBackButtonDisplayMode: "minimal",
        contentStyle: { backgroundColor: c.bg },
      }}
    >
      <Stack.Protected guard={session !== null}>
        <Stack.Screen name="index" options={{ title: "My books" }} />
        <Stack.Screen name="books/[bookId]" options={{ title: "" }} />
        <Stack.Screen name="recipes/[recipeId]" options={{ title: "" }} />
        <Stack.Screen name="add" options={{ title: "Add a recipe", presentation: "modal" }} />
        <Stack.Screen name="account" options={{ title: "Account", presentation: "modal" }} />
      </Stack.Protected>
      <Stack.Protected guard={session === null}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}
