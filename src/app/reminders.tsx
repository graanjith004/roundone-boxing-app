import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { Button, Header, Screen, goBack } from '@/components/kit';
import { formatTime } from '@/lib/dates';
import { cancelReminder, remindersSupported, scheduleDaily } from '@/lib/notifications';
import { useStore } from '@/store/AppStore';
import { S } from '@/strings';
import { colors, radius, space, type } from '@/theme';

export default function RemindersScreen() {
  const params = useLocalSearchParams<{ kind?: string }>();
  const kind = params.kind === 'water' ? 'water' : 'workout';
  const { state, update } = useStore();
  const current = state.reminders[kind];

  const [enabled, setEnabled] = useState(current.enabled);
  const [hour, setHour] = useState(current.hour);
  const [minute, setMinute] = useState(current.minute);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    await cancelReminder(current.notificationId);
    let notificationId: string | null = null;
    if (enabled) {
      const result = await scheduleDaily(
        hour,
        minute,
        kind === 'water' ? S.reminders.waterNotifTitle : S.reminders.workoutNotifTitle,
        kind === 'water' ? S.reminders.waterNotifBody : S.reminders.workoutNotifBody,
      );
      if (!result.ok) {
        update((s) => ({ ...s, reminders: { ...s.reminders, [kind]: { enabled: false, hour, minute, notificationId: null } } }));
        setEnabled(false);
        setError(result.reason === 'denied' ? S.reminders.denied : S.reminders.failed);
        setBusy(false);
        return;
      }
      notificationId = result.id;
    }
    update((s) => ({ ...s, reminders: { ...s.reminders, [kind]: { enabled, hour, minute, notificationId } } }));
    setBusy(false);
    goBack();
  };

  return (
    <Screen footer={remindersSupported ? <Button label={S.common.save} onPress={save} disabled={busy} /> : undefined}>
      <Header title={kind === 'water' ? S.reminders.waterTitle : S.reminders.workoutTitle} />

      {!remindersSupported ? (
        <View style={styles.note}>
          <Ionicons name="phone-portrait-outline" size={22} color={colors.gold} />
          <Text style={[type.body, { flex: 1 }]}>{S.reminders.webNote}</Text>
        </View>
      ) : (
        <>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={type.h3}>{S.reminders.enable}</Text>
              <Text style={type.dim}>{enabled ? S.reminders.onAt(formatTime(hour, minute)) : S.reminders.off}</Text>
            </View>
            <Switch
              value={enabled}
              onValueChange={setEnabled}
              trackColor={{ true: colors.red, false: colors.border }}
              thumbColor={colors.text}
              accessibilityLabel={S.reminders.enable}
            />
          </View>

          <Text style={[type.h3, { marginTop: space.xl, marginBottom: space.md }]}>{S.reminders.time}</Text>
          <View style={[styles.time, !enabled && { opacity: 0.4 }]} pointerEvents={enabled ? 'auto' : 'none'}>
            <Stepper label={S.reminders.hour} value={hour} onChange={(delta) => setHour((v) => (v + delta + 24) % 24)} />
            <Text style={styles.colon}>:</Text>
            <Stepper label={S.reminders.minute} value={minute} onChange={(delta) => setMinute((v) => (v + delta * 5 + 60) % 60)} />
          </View>
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </>
      )}
    </Screen>
  );
}

function Stepper({ label, value, onChange }: { label: string; value: number; onChange: (delta: number) => void }) {
  return (
    <View style={styles.stepper}>
      <Pressable onPress={() => onChange(1)} style={styles.stepButton} accessibilityRole="button" accessibilityLabel={`${label} +`}>
        <Ionicons name="chevron-up" size={24} color={colors.text} />
      </Pressable>
      <Text style={styles.stepValue}>{String(value).padStart(2, '0')}</Text>
      <Pressable onPress={() => onChange(-1)} style={styles.stepButton} accessibilityRole="button" accessibilityLabel={`${label} -`}>
        <Ionicons name="chevron-down" size={24} color={colors.text} />
      </Pressable>
      <Text style={type.small}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  note: { flexDirection: 'row', gap: space.md, alignItems: 'center', backgroundColor: colors.goldSoft, borderRadius: radius.md, padding: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.card, borderRadius: radius.md, padding: space.lg },
  time: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.lg },
  colon: { color: colors.text, fontSize: 44, fontWeight: '900', marginBottom: 24 },
  stepper: { alignItems: 'center', gap: space.sm },
  stepButton: { width: 64, height: 44, borderRadius: radius.md, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  stepValue: { color: colors.text, fontSize: 48, fontWeight: '900', fontVariant: ['tabular-nums'] },
  error: { color: colors.red, marginTop: space.lg, textAlign: 'center' },
});
