import { View } from 'react-native';

import { RadioCard } from '@/components/kit';
import { S } from '@/strings';

export function GoalPicker({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <View accessibilityRole="radiogroup">
      {S.goal.options.map((option) => (
        <RadioCard
          key={option.value}
          title={option.label}
          subtitle={option.days}
          tag={option.tag}
          selected={value === option.value}
          onPress={() => onChange(option.value)}
        />
      ))}
    </View>
  );
}
