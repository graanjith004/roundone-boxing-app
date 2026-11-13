import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { Figure } from '@/components/Figure';
import type { BadgeDef } from '@/data/badges';
import { DEMOS } from '@/data/demos';
import type { IconName, Media, Workout } from '@/data/types';
import { categoryIcon, categoryName, workoutMinutes } from '@/data/workouts';
import { S } from '@/strings';
import { colors, radius, space, type } from '@/theme';

export type IonName = keyof typeof Ionicons.glyphMap;

export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/plan');
}

export function Screen({
  children,
  scroll = true,
  edges = ['top', 'bottom'],
  footer,
}: {
  children: ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  footer?: ReactNode;
}) {
  return (
    <SafeAreaView style={styles.screen} edges={edges}>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={styles.flex}>{children}</View>
      )}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </SafeAreaView>
  );
}

export function Header({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={styles.header}>
      <Pressable onPress={goBack} style={styles.backButton} accessibilityRole="button" accessibilityLabel={S.common.back}>
        <Ionicons name="chevron-back" size={22} color={colors.text} />
      </Pressable>
      <Text style={[type.h2, styles.flex]} numberOfLines={1}>
        {title}
      </Text>
      {right}
    </View>
  );
}

export function Button({
  label,
  onPress,
  icon,
  variant = 'primary',
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  icon?: IonName;
  variant?: 'primary' | 'secondary' | 'water' | 'ghost';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const background =
    variant === 'primary' ? colors.red : variant === 'water' ? colors.water : variant === 'secondary' ? colors.cardAlt : 'transparent';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: background, opacity: disabled ? 0.4 : pressed ? 0.8 : 1 },
        variant === 'ghost' && styles.buttonGhost,
        style,
      ]}>
      {icon ? <Ionicons name={icon} size={20} color={colors.text} /> : null}
      <Text style={styles.buttonLabel}>{label}</Text>
    </Pressable>
  );
}

export function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipLabel, active && { color: colors.text }]}>{label}</Text>
    </Pressable>
  );
}

/** Simple illustrated tile used wherever real artwork or video will go later. */
export function ArtTile({ icon, size = 64, tint = colors.red }: { icon: IconName; size?: number; tint?: string }) {
  return (
    <View style={[styles.artTile, { width: size, height: size, borderRadius: size * 0.28 }]}>
      <View style={[styles.artGlow, { backgroundColor: tint, width: size * 0.9, height: size * 0.9, borderRadius: size }]} />
      <MaterialCommunityIcons name={icon} size={size * 0.52} color={colors.text} />
    </View>
  );
}

/** Media area for an exercise. Shows the placeholder until `media` is set in the data file. */
export function ExerciseMedia({
  exerciseId,
  media,
  icon,
  label,
  playing = true,
}: {
  exerciseId: string;
  media: Media;
  icon: IconName;
  label: string;
  playing?: boolean;
}) {
  if (media && media.type === 'image') {
    const source = typeof media.source === 'string' ? { uri: media.source } : media.source;
    return <Image source={source} style={styles.mediaFill} resizeMode="cover" accessibilityLabel={label} />;
  }
  // Video: add the expo-video package and render it here when footage is ready.
  // Until then each exercise plays its animated demo figure.
  const demo = DEMOS[exerciseId];
  return (
    <View style={[styles.mediaFill, styles.mediaPlaceholder]} accessibilityLabel={label}>
      <View style={styles.ring} />
      <View style={[styles.ring, styles.ringInner]} />
      {demo ? (
        <View style={styles.figure}>
          <Figure demo={demo} playing={playing} />
        </View>
      ) : (
        <MaterialCommunityIcons name={icon} size={120} color={colors.text} />
      )}
      <Text style={styles.mediaCaption}>{S.library.demo}</Text>
    </View>
  );
}

export function PlusTag() {
  return (
    <View style={styles.plusTag}>
      <Ionicons name="lock-closed" size={11} color={colors.bg} />
      <Text style={styles.plusTagLabel}>{S.premium.locked}</Text>
    </View>
  );
}

export function WorkoutRow({
  workout,
  onPress,
  right,
  locked,
}: {
  workout: Workout;
  onPress: () => void;
  right?: ReactNode;
  locked?: boolean;
}) {
  return (
    <View style={styles.workoutRow}>
      {/* The row and the optional right-hand control are siblings so buttons are never nested. */}
      <Pressable onPress={onPress} style={({ pressed }) => [styles.workoutMain, pressed && { opacity: 0.8 }]} accessibilityRole="button">
        <ArtTile icon={categoryIcon(workout.category)} />
        <View style={styles.flex}>
          <Text style={type.h3} numberOfLines={1}>
            {workout.title}
          </Text>
          <Text style={type.dim} numberOfLines={1}>
            {S.common.min(workoutMinutes(workout))} · {workout.level}
          </Text>
          {locked ? (
            <PlusTag />
          ) : (
            <Text style={type.small} numberOfLines={1}>
              {categoryName(workout.category)} · {S.common.rounds(workout.rounds.length)}
            </Text>
          )}
        </View>
        {right ? null : (
          <View style={styles.arrow}>
            <Ionicons name="arrow-forward" size={18} color={colors.text} />
          </View>
        )}
      </Pressable>
      {right}
    </View>
  );
}

export function HeartButton({ active, onPress }: { active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={active ? S.workout.removeFav : S.workout.addFav}
      style={styles.heart}>
      <Ionicons name={active ? 'heart' : 'heart-outline'} size={22} color={active ? colors.red : colors.dim} />
    </Pressable>
  );
}

export function SettingsRow({
  icon,
  tint,
  label,
  value,
  onPress,
}: {
  icon: IonName;
  tint: string;
  label: string;
  value?: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.settingsRow, pressed && { opacity: 0.7 }]} accessibilityRole="button">
      <Ionicons name={icon} size={22} color={tint} />
      <Text style={[type.body, styles.flex, { fontWeight: '600' }]}>{label}</Text>
      {value ? (
        <Text style={type.small} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      <Ionicons name="chevron-forward" size={18} color={colors.faint} />
    </Pressable>
  );
}

export function Field({ label, error, ...input }: { label: string; error?: string } & TextInputProps) {
  return (
    <View style={{ marginBottom: space.lg }}>
      <Text style={[type.dim, { marginBottom: space.xs }]}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.faint}
        accessibilityLabel={label}
        style={[styles.input, error ? { borderColor: colors.red } : null]}
        {...input}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

export function RadioCard({
  title,
  subtitle,
  tag,
  selected,
  disabled,
  onPress,
}: {
  title: string;
  subtitle?: string;
  tag?: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
      style={[styles.radioCard, selected && styles.radioCardSelected, disabled && { opacity: 0.5 }]}>
      <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={22} color={selected ? colors.red : colors.faint} />
      <View style={styles.flex}>
        <Text style={type.h3}>{title}</Text>
        {subtitle ? <Text style={[type.dim, { marginTop: 2 }]}>{subtitle}</Text> : null}
      </View>
      {tag ? (
        <View style={[styles.tag, selected && { backgroundColor: colors.red }]}>
          <Text style={styles.tagLabel}>{tag}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function BadgeIcon({ badge, earned, size = 84 }: { badge: BadgeDef; earned: boolean; size?: number }) {
  const edge = earned ? colors.gold : colors.faint;
  const icon: IconName = badge.group === 'days' ? 'calendar-check' : badge.group === 'workouts' ? 'boxing-glove' : 'bell-ring';
  return (
    <View
      style={[
        styles.badge,
        { width: size, height: size, borderRadius: size * 0.3, borderColor: edge, backgroundColor: earned ? colors.goldSoft : colors.card },
      ]}>
      <Text style={{ fontSize: size * 0.3, fontWeight: '900', color: edge }}>{badge.target}</Text>
      <MaterialCommunityIcons name={icon} size={size * 0.22} color={edge} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { padding: space.lg, paddingBottom: space.xxl },
  footer: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.xl },
  backButton: {
    width: 42, height: 42, borderRadius: 21, backgroundColor: colors.card,
    alignItems: 'center', justifyContent: 'center',
  },
  button: {
    minHeight: 54, borderRadius: radius.pill, flexDirection: 'row', gap: space.sm,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl,
  },
  buttonGhost: { borderWidth: 1, borderColor: colors.border },
  buttonLabel: { color: colors.text, fontSize: 16, fontWeight: '800' },
  chip: {
    paddingHorizontal: space.lg, paddingVertical: space.sm, borderRadius: radius.pill,
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.red, borderColor: colors.red },
  chipLabel: { color: colors.dim, fontWeight: '700', fontSize: 13 },
  artTile: { backgroundColor: colors.redDark, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  artGlow: { position: 'absolute', opacity: 0.55, right: '-30%', top: '-30%' },
  mediaFill: { width: '100%', height: '100%' },
  mediaPlaceholder: { backgroundColor: colors.redDark, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  ring: { position: 'absolute', width: 300, height: 300, borderRadius: 150, borderWidth: 2, borderColor: 'rgba(255,255,255,0.14)' },
  ringInner: { width: 210, height: 210, borderRadius: 105, backgroundColor: 'rgba(229,32,47,0.5)', borderWidth: 0 },
  figure: { width: '100%', height: '100%', maxWidth: 360, maxHeight: 400, padding: space.lg },
  plusTag: {
    flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: colors.gold,
    borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start',
  },
  plusTagLabel: { color: colors.bg, fontSize: 11, fontWeight: '900' },
  mediaCaption: { position: 'absolute', bottom: space.md, color: 'rgba(255,255,255,0.55)', fontSize: 11 },
  workoutRow: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.card,
    borderRadius: radius.lg, padding: space.md, marginBottom: space.md,
  },
  workoutMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
  arrow: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.red, alignItems: 'center', justifyContent: 'center' },
  heart: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.cardAlt, alignItems: 'center', justifyContent: 'center' },
  settingsRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.lg, paddingHorizontal: space.lg },
  input: {
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    color: colors.text, fontSize: 16, paddingHorizontal: space.lg, paddingVertical: space.md,
  },
  error: { color: colors.red, fontSize: 13, marginTop: space.xs },
  radioCard: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.card,
    borderRadius: radius.lg, borderWidth: 2, borderColor: colors.card, padding: space.lg, marginBottom: space.md,
  },
  radioCardSelected: { borderColor: colors.red, backgroundColor: colors.redSoft },
  tag: { backgroundColor: colors.cardAlt, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 6 },
  tagLabel: { color: colors.text, fontSize: 12, fontWeight: '800' },
  badge: { borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
});
