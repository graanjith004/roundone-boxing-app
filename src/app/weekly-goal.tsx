import { useState } from 'react';
import { Text } from 'react-native';

import { GoalPicker } from '@/components/GoalPicker';
import { Button, Header, Screen, goBack } from '@/components/kit';
import { useStore } from '@/store/AppStore';
import { S } from '@/strings';
import { space, type } from '@/theme';

export default function WeeklyGoalScreen() {
  const { state, update } = useStore();
  const [goal, setGoal] = useState(state.weeklyGoal);

  const save = () => {
    update((s) => ({ ...s, weeklyGoal: goal }));
    goBack();
  };

  return (
    <Screen footer={<Button label={S.common.save} onPress={save} />}>
      <Header title={S.goal.title} />
      <Text style={[type.dim, { marginBottom: space.lg }]}>{S.goal.sub}</Text>
      <GoalPicker value={goal} onChange={setGoal} />
    </Screen>
  );
}
