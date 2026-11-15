import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Screen, SettingsRow } from '@/components/kit';
import { formatTime } from '@/lib/dates';
import { useStore, type Reminder } from '@/store/AppStore';
import { PAID_PLANS } from '@/config';
import { S } from '@/strings';
import { colors, radius, space, type } from '@/theme';

export default function ProfileScreen() {
  const { state, update } = useStore();
  const [dialog, setDialog] = useState<'instructor' | 'rate' | null>(null);

  const reminderValue = (r: Reminder) => (r.enabled ? formatTime(r.hour, r.minute) : S.reminders.off);

  return (
    <Screen edges={['top']}>
      <View style={styles.head}>
        <View style={styles.avatar}>
          <Text style={styles.initial}>{(state.profile.name || S.appName).charAt(0).toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={type.h1} numberOfLines={1}>
            {state.profile.name || S.profile.title}
          </Text>
          <Text style={type.dim}>
            {state.profile.level} · {S.goal.summary(state.weeklyGoal)}
          </Text>
          <Text style={{ color: colors.gold, fontWeight: '800', marginTop: 2 }}>⚡ {S.spark.count(state.sparks)}</Text>
        </View>
      </View>

      {PAID_PLANS ? (
        <Pressable style={styles.plus} onPress={() => router.push('/premium')} accessibilityRole="button">
          <Ionicons name="flash" size={24} color={colors.bg} />
          <View style={{ flex: 1 }}>
            <Text style={styles.plusTitle}>{S.premium.row}</Text>
            <Text style={styles.plusSub}>{state.premium ? S.premium.rowOn : S.premium.rowOff}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.bg} />
        </Pressable>
      ) : null}

      <Text style={styles.section}>{S.profile.general}</Text>
      <Group>
        <SettingsRow icon="person-circle" tint="#2ECC71" label={S.profile.account} onPress={() => router.push('/account')} />
        <SettingsRow
          icon="water"
          tint={colors.water}
          label={S.profile.waterIntake}
          value={`${state.waterTarget}`}
          onPress={() => router.push('/water-target')}
        />
        <SettingsRow icon="globe-outline" tint="#2ECC71" label={S.profile.language} value="English" onPress={() => router.push('/language')} />
        <SettingsRow icon="musical-note" tint="#B57BFF" label={S.profile.audio} onPress={() => router.push('/audio')} />
      </Group>

      <Text style={styles.section}>{S.profile.features}</Text>
      <Group>
        <SettingsRow
          icon="calendar"
          tint={colors.red}
          label={S.profile.weeklyGoal}
          value={S.goal.summary(state.weeklyGoal)}
          onPress={() => router.push('/weekly-goal')}
        />
        <SettingsRow
          icon="alarm"
          tint="#F26B1D"
          label={S.profile.workoutReminder}
          value={reminderValue(state.reminders.workout)}
          onPress={() => router.push('/reminders?kind=workout')}
        />
        <SettingsRow
          icon="notifications"
          tint={colors.water}
          label={S.profile.waterReminder}
          value={reminderValue(state.reminders.water)}
          onPress={() => router.push('/reminders?kind=water')}
        />
        <SettingsRow
          icon="heart"
          tint={colors.red}
          label={S.profile.favourites}
          value={`${state.favourites.length}`}
          onPress={() => router.push('/favourites')}
        />
        <SettingsRow
          icon="people"
          tint="#4DA3FF"
          label={S.profile.instructor}
          value={state.instructor === 'male' ? S.profile.male : S.profile.female}
          onPress={() => setDialog('instructor')}
        />
        <SettingsRow icon="barbell" tint="#F26B1D" label={S.equipment.setting} onPress={() => router.push('/equipment')} />
        <SettingsRow icon="chatbubble-ellipses" tint="#B57BFF" label={S.mindset.title} onPress={() => router.push('/mindset')} />
        <SettingsRow icon="gift" tint="#2ECC71" label={S.invite.title} onPress={() => router.push('/invite')} />
        <SettingsRow icon="trophy" tint={colors.gold} label={S.profile.achievements} onPress={() => router.push('/badges')} />
        <SettingsRow icon="star" tint={colors.gold} label={S.profile.rate} onPress={() => setDialog('rate')} />
      </Group>

      <Text style={[type.small, { textAlign: 'center', marginTop: space.lg }]}>
        {S.profile.version(Constants.expoConfig?.version ?? '1.0.0')}
      </Text>

      <Dialog visible={dialog === 'instructor'} title={S.profile.instructor} onClose={() => setDialog(null)}>
        {(['male', 'female'] as const).map((option) => (
          <Pressable
            key={option}
            style={[styles.option, state.instructor === option && styles.optionOn]}
            accessibilityRole="radio"
            accessibilityState={{ selected: state.instructor === option }}
            onPress={() => {
              update((s) => ({ ...s, instructor: option }));
              setDialog(null);
            }}>
            <Ionicons name={option === 'male' ? 'male' : 'female'} size={22} color={colors.text} />
            <Text style={[type.body, { flex: 1, fontWeight: '600' }]}>{option === 'male' ? S.profile.male : S.profile.female}</Text>
            {state.instructor === option ? <Ionicons name="checkmark" size={22} color={colors.red} /> : null}
          </Pressable>
        ))}
      </Dialog>

      <Dialog visible={dialog === 'rate'} title={S.profile.rateTitle} onClose={() => setDialog(null)}>
        <Text style={[type.dim, { marginBottom: space.lg }]}>{state.rating > 0 ? S.profile.rateThanks : S.profile.rateBody}</Text>
        <View style={styles.stars}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} onPress={() => update((s) => ({ ...s, rating: n }))} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${n}`}>
              <Ionicons name={n <= state.rating ? 'star' : 'star-outline'} size={38} color={colors.gold} />
            </Pressable>
          ))}
        </View>
        <Button label={S.common.close} variant="secondary" onPress={() => setDialog(null)} />
      </Dialog>
    </Screen>
  );
}

function Group({ children }: { children: ReactNode }) {
  return <View style={styles.group}>{children}</View>;
}

function Dialog({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.backdropTap} onPress={onClose} accessibilityLabel={S.common.close} />
        <View style={styles.dialog}>
          <Text style={[type.h2, { marginBottom: space.lg }]}>{title}</Text>
          {children}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.lg, marginBottom: space.xl },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.red, alignItems: 'center', justifyContent: 'center' },
  initial: { color: colors.text, fontSize: 28, fontWeight: '900' },
  plus: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.gold, borderRadius: radius.lg, padding: space.lg, marginBottom: space.xl },
  plusTitle: { color: colors.bg, fontSize: 17, fontWeight: '900' },
  plusSub: { color: colors.bg, fontSize: 13, fontWeight: '600' },
  section: { color: colors.dim, fontWeight: '800', fontSize: 13, textTransform: 'uppercase', letterSpacing: 1, marginBottom: space.sm },
  group: { backgroundColor: colors.card, borderRadius: radius.lg, marginBottom: space.xl, overflow: 'hidden' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center', padding: space.xl },
  backdropTap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  dialog: { width: '100%', maxWidth: 420, backgroundColor: colors.card, borderRadius: radius.lg, padding: space.xl },
  option: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderRadius: radius.md },
  optionOn: { backgroundColor: colors.cardAlt },
  stars: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: space.xl },
});
