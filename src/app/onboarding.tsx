import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { GoalPicker } from '@/components/GoalPicker';
import { Button, Field, RadioCard, Screen } from '@/components/kit';
import { LEVELS, type Level } from '@/data/types';
import { parseAge, parseHeight, parseName, parseWeight, validateProfile, type ProfileErrors } from '@/lib/validate';
import { useStore } from '@/store/AppStore';
import { S } from '@/strings';
import { colors, radius, space, type } from '@/theme';

const STEPS = 5;

export default function OnboardingScreen() {
  const { update } = useStore();
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [level, setLevel] = useState<Level>('Beginner');
  const [goal, setGoal] = useState(3);
  const [errors, setErrors] = useState<ProfileErrors>({});

  const input = { name, age, height, weight };

  const next = () => {
    if (step === 1 || step === 2) {
      const found = validateProfile(input, step === 1 ? ['name', 'age'] : ['height', 'weight']);
      setErrors(found);
      if (Object.keys(found).length > 0) return;
    }
    if (step < STEPS - 1) {
      setStep(step + 1);
      return;
    }
    update((s) => ({
      ...s,
      onboarded: true,
      weeklyGoal: goal,
      profile: { name: parseName(name)!, age: parseAge(age)!, heightCm: parseHeight(height)!, weightKg: parseWeight(weight)!, level },
    }));
    router.replace('/plan');
  };

  const label = step === 0 ? S.onboarding.agree : step === STEPS - 1 ? S.onboarding.finish : S.common.continue;

  return (
    <Screen
      footer={
        <View style={styles.footer}>
          {step > 0 ? <Button label={S.common.back} variant="ghost" onPress={() => setStep(step - 1)} style={{ flex: 1 }} /> : null}
          <Button label={label} onPress={next} style={{ flex: 2 }} />
        </View>
      }>
      <View style={styles.progress}>
        {Array.from({ length: STEPS }, (_, i) => (
          <View key={i} style={[styles.segment, i <= step && { backgroundColor: colors.red }]} />
        ))}
      </View>
      <Text style={[type.small, { marginBottom: space.lg }]}>{S.onboarding.step(step + 1, STEPS)}</Text>

      {step === 0 ? (
        <>
          <View style={styles.logo}>
            <MaterialCommunityIcons name="boxing-glove" size={56} color={colors.text} />
          </View>
          <Text style={type.h1}>{S.onboarding.welcome}</Text>
          <Text style={[type.dim, { marginBottom: space.xl }]}>{S.onboarding.welcomeSub}</Text>
          <View style={styles.safety}>
            <View style={styles.safetyHead}>
              <Ionicons name="warning" size={20} color={colors.gold} />
              <Text style={type.h3}>{S.onboarding.safetyTitle}</Text>
            </View>
            {S.onboarding.safety.map((line) => (
              <Text key={line} style={[type.body, { marginTop: space.sm }]}>
                • {line}
              </Text>
            ))}
          </View>
        </>
      ) : null}

      {step === 1 ? (
        <>
          <Text style={type.h1}>{S.onboarding.aboutTitle}</Text>
          <Text style={[type.dim, { marginBottom: space.xl }]}>{S.onboarding.aboutSub}</Text>
          <Field label={S.account.name} value={name} onChangeText={setName} error={errors.name} maxLength={40} autoCapitalize="words" />
          <Field label={S.account.age} value={age} onChangeText={setAge} error={errors.age} keyboardType="number-pad" maxLength={3} />
        </>
      ) : null}

      {step === 2 ? (
        <>
          <Text style={type.h1}>{S.onboarding.bodyTitle}</Text>
          <Text style={[type.dim, { marginBottom: space.xl }]}>{S.onboarding.aboutSub}</Text>
          <Field label={S.account.height} value={height} onChangeText={setHeight} error={errors.height} keyboardType="decimal-pad" maxLength={5} />
          <Field label={S.account.weight} value={weight} onChangeText={setWeight} error={errors.weight} keyboardType="decimal-pad" maxLength={5} />
        </>
      ) : null}

      {step === 3 ? (
        <>
          <Text style={type.h1}>{S.onboarding.levelTitle}</Text>
          <Text style={[type.dim, { marginBottom: space.xl }]}>{S.onboarding.levelSub}</Text>
          <View accessibilityRole="radiogroup">
            {LEVELS.map((l) => (
              <RadioCard key={l} title={l} subtitle={S.onboarding.levelDesc[l]} selected={level === l} onPress={() => setLevel(l)} />
            ))}
          </View>
        </>
      ) : null}

      {step === 4 ? (
        <>
          <Text style={type.h1}>{S.goal.title}</Text>
          <Text style={[type.dim, { marginBottom: space.xl }]}>{S.goal.sub}</Text>
          <GoalPicker value={goal} onChange={setGoal} />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: { flexDirection: 'row', gap: space.md },
  progress: { flexDirection: 'row', gap: 6, marginBottom: space.sm },
  segment: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.border },
  logo: {
    width: 96, height: 96, borderRadius: 28, backgroundColor: colors.red,
    alignItems: 'center', justifyContent: 'center', marginBottom: space.lg, marginTop: space.md,
  },
  safety: { backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: 'rgba(245,185,33,0.4)' },
  safetyHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
