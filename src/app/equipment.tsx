import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button, Header, RadioCard, Screen, goBack } from '@/components/kit';
import type { Equipment } from '@/data/types';
import { useStore } from '@/store/AppStore';
import { S } from '@/strings';
import { space, type } from '@/theme';

const OPTIONS: { value: Equipment; title: string; sub: string }[] = [
  { value: 'none', title: S.equipment.none, sub: S.equipment.noneSub },
  { value: 'bag', title: S.equipment.bag, sub: S.equipment.bagSub },
  { value: 'weights', title: S.equipment.weights, sub: S.equipment.weightsSub },
];

export default function EquipmentScreen() {
  const { state, update } = useStore();
  const [value, setValue] = useState(state.equipment);

  const save = () => {
    update((s) => ({ ...s, equipment: value }));
    goBack();
  };

  return (
    <Screen footer={<Button label={S.common.save} onPress={save} />}>
      <Header title={S.equipment.setting} />
      <Text style={[type.dim, { marginBottom: space.lg }]}>{S.onboarding.equipSub}</Text>
      <View accessibilityRole="radiogroup">
        {OPTIONS.map((option) => (
          <RadioCard
            key={option.value}
            title={option.title}
            subtitle={option.sub}
            selected={value === option.value}
            onPress={() => setValue(option.value)}
          />
        ))}
      </View>
    </Screen>
  );
}
