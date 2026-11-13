import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, ExerciseMedia, Header, Screen } from '@/components/kit';
import { COACHING, FREE_TECHNIQUES } from '@/data/coaching';
import { EXERCISES } from '@/data/exercises';
import { speak, stopSpeaking } from '@/lib/sound';
import { useStore } from '@/store/AppStore';
import { S } from '@/strings';
import { colors, radius, space, type } from '@/theme';

export default function TechniqueScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state } = useStore();
  const [talking, setTalking] = useState(false);
  const exercise = EXERCISES.find((e) => e.id === id);
  const coaching = id ? COACHING[id] : undefined;

  useEffect(() => stopSpeaking, []);

  if (!exercise) {
    return (
      <Screen>
        <Header title={S.appName} />
        <Text style={type.dim}>{S.common.notFound}</Text>
      </Screen>
    );
  }

  const locked = !state.premium && !FREE_TECHNIQUES.has(exercise.id);

  const listen = () => {
    if (talking) {
      stopSpeaking();
      setTalking(false);
      return;
    }
    const parts = [exercise.name, ...exercise.cues];
    if (coaching) parts.push(S.library.trick, coaching.trick);
    speak(parts.join('. '));
    setTalking(true);
  };

  return (
    <Screen>
      <Header title={exercise.name} />
      <View style={styles.media}>
        <ExerciseMedia exerciseId={exercise.id} media={exercise.media} icon={exercise.icon} label={exercise.name} />
      </View>
      <Text style={[type.dim, { marginBottom: space.lg }]}>
        {exercise.level}
        {coaching ? ` · ${S.library.muscles}: ${coaching.muscles}` : ''}
      </Text>

      <Text style={styles.heading}>{S.library.how}</Text>
      {exercise.cues.map((cue, index) => (
        <View key={cue} style={styles.stepRow}>
          <View style={styles.number}>
            <Text style={styles.numberLabel}>{index + 1}</Text>
          </View>
          <Text style={[type.body, styles.flex]}>{cue}</Text>
        </View>
      ))}

      {coaching && locked ? (
        <View style={styles.locked}>
          <Ionicons name="lock-closed" size={20} color={colors.gold} />
          <View style={styles.flex}>
            <Text style={type.h3}>{S.library.trick}</Text>
            <Text style={type.dim}>{S.premium.lockedBody}</Text>
          </View>
        </View>
      ) : null}

      {coaching && !locked ? (
        <>
          <View style={styles.trick}>
            <View style={styles.trickHead}>
              <Ionicons name="bulb" size={20} color={colors.gold} />
              <Text style={type.h3}>{S.library.trick}</Text>
            </View>
            <Text style={type.body}>{coaching.trick}</Text>
          </View>

          <Text style={styles.heading}>{S.library.mistakes}</Text>
          {coaching.mistakes.map((mistake) => (
            <View key={mistake} style={styles.stepRow}>
              <Ionicons name="close-circle" size={20} color={colors.red} />
              <Text style={[type.body, styles.flex]}>{mistake}</Text>
            </View>
          ))}
        </>
      ) : null}

      <View style={{ height: space.lg }} />
      {locked ? (
        <Button label={S.premium.see} icon="lock-open" onPress={() => router.push('/premium')} />
      ) : (
        <>
          <Button label={S.form.button} icon="videocam" onPress={() => router.push(`/form-check/${exercise.id}`)} />
          <View style={{ height: space.sm }} />
          <Button label={talking ? S.library.stop : S.library.listen} icon={talking ? 'stop' : 'volume-high'} variant="secondary" onPress={listen} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  media: { height: 280, borderRadius: radius.lg, overflow: 'hidden', marginBottom: space.md },
  heading: { ...type.h3, marginTop: space.lg, marginBottom: space.sm },
  stepRow: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start', marginBottom: space.sm },
  number: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.redSoft, alignItems: 'center', justifyContent: 'center' },
  numberLabel: { color: colors.red, fontWeight: '900', fontSize: 13 },
  trick: { backgroundColor: colors.goldSoft, borderRadius: radius.md, padding: space.lg, marginTop: space.lg, gap: space.sm },
  trickHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  locked: {
    flexDirection: 'row', gap: space.md, alignItems: 'center', backgroundColor: colors.goldSoft,
    borderRadius: radius.md, padding: space.lg, marginTop: space.lg,
  },
});
