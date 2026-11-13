import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';

import type { IonName } from '@/components/kit';
import { useStore } from '@/store/AppStore';
import { S } from '@/strings';
import { colors } from '@/theme';

function icon(name: IonName) {
  return function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} size={size} color={color as string} />;
  };
}

export default function TabsLayout() {
  const { state } = useStore();
  if (!state.onboarded) return <Redirect href="/onboarding" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.red,
        tabBarInactiveTintColor: colors.faint,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border, height: 64, paddingTop: 6, paddingBottom: 8 },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '700' },
      }}>
      <Tabs.Screen name="plan" options={{ title: S.tabs.plan, tabBarIcon: icon('clipboard-outline') }} />
      <Tabs.Screen name="discover" options={{ title: S.tabs.discover, tabBarIcon: icon('compass-outline') }} />
      <Tabs.Screen name="activity" options={{ title: S.tabs.activity, tabBarIcon: icon('stats-chart-outline') }} />
      <Tabs.Screen name="profile" options={{ title: S.tabs.profile, tabBarIcon: icon('person-outline') }} />
    </Tabs>
  );
}
