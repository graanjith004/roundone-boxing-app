import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Chip, Field, Header, Screen } from '@/components/kit';
import { LEVELS } from '@/data/types';
import { bmi, parseAge, parseHeight, parseName, parseWeight, validateProfile, type ProfileErrors } from '@/lib/validate';
import { useStore } from '@/store/AppStore';
import { S } from '@/strings';
import { colors, radius, space, type } from '@/theme';

const text = (n: number) => (n > 0 ? String(n) : '');

export default function AccountScreen() {
  const { state, update } = useStore();
  const [name, setName] = useState(state.profile.name);
  const [age, setAge] = useState(text(state.profile.age));
  const [height, setHeight] = useState(text(state.profile.heightCm));
  const [weight, setWeight] = useState(text(state.profile.weightKg));
  const [level, setLevel] = useState(state.profile.level);
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [saved, setSaved] = useState(false);

  const h = parseHeight(height);
  const w = parseWeight(weight);
  const index = h && w ? bmi(h, w) : null;

  const edit = (setter: (v: string) => void) => (value: string) => {
    setter(value);
    setSaved(false);
  };

  const save = () => {
    const found = validateProfile({ name, age, height, weight }, ['name', 'age', 'height', 'weight']);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    update((s) => ({
      ...s,
      profile: { name: parseName(name)!, age: parseAge(age)!, heightCm: parseHeight(height)!, weightKg: parseWeight(weight)!, level },
    }));
    setSaved(true);
  };

  return (
    <Screen footer={<Button label={saved ? S.common.saved : S.common.save} icon={saved ? 'checkmark' : undefined} onPress={save} />}>
      <Header title={S.account.title} />
      <Field label={S.account.name} value={name} onChangeText={edit(setName)} error={errors.name} maxLength={40} autoCapitalize="words" />
      <Field label={S.account.age} value={age} onChangeText={edit(setAge)} error={errors.age} keyboardType="number-pad" maxLength={3} />
      <Field label={S.account.height} value={height} onChangeText={edit(setHeight)} error={errors.height} keyboardType="decimal-pad" maxLength={5} />
      <Field label={S.account.weight} value={weight} onChangeText={edit(setWeight)} error={errors.weight} keyboardType="decimal-pad" maxLength={5} />

      <Text style={[type.dim, { marginBottom: space.sm }]}>{S.account.level}</Text>
      <View style={styles.levels}>
        {LEVELS.map((l) => (
          <Chip
            key={l}
            label={l}
            active={level === l}
            onPress={() => {
              setLevel(l);
              setSaved(false);
            }}
          />
        ))}
      </View>

      <View style={styles.bmi}>
        <View style={{ flex: 1 }}>
          <Text style={type.h3}>{S.account.bmi}</Text>
          <Text style={type.small}>{S.account.bmiNote}</Text>
        </View>
        <Text style={styles.bmiValue}>{index ? index.toFixed(1) : '--'}</Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  levels: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.xl },
  bmi: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.card, borderRadius: radius.md, padding: space.lg },
  bmiValue: { color: colors.text, fontSize: 28, fontWeight: '900' },
});
