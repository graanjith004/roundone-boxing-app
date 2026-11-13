import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { StoreProvider, useStore } from '@/store/AppStore';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

const navTheme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.bg, card: colors.bg, primary: colors.red, border: colors.border },
};

function Routes() {
  const { loaded } = useStore();

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync().catch(() => {});
  }, [loaded]);

  if (!loaded) return <View style={styles.outer} />;

  return (
    <View style={styles.outer}>
      {/* On wide screens (Chrome) the app is shown as a phone-width column. */}
      <View style={styles.column}>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
      </View>
    </View>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider value={navTheme}>
      <StoreProvider>
        <StatusBar style="light" />
        <Routes />
      </StoreProvider>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  outer: { flex: 1, backgroundColor: '#000' },
  column: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center', backgroundColor: colors.bg },
});
