import { router } from 'expo-router';
import { Text } from 'react-native';

import { Header, HeartButton, Screen, WorkoutRow } from '@/components/kit';
import { WORKOUTS } from '@/data/workouts';
import { useStore } from '@/store/AppStore';
import { S } from '@/strings';
import { type } from '@/theme';

export default function FavouritesScreen() {
  const { state, toggleFavourite } = useStore();
  const list = WORKOUTS.filter((w) => state.favourites.includes(w.id));

  return (
    <Screen>
      <Header title={S.favourites.title} />
      {list.length === 0 ? <Text style={type.dim}>{S.favourites.empty}</Text> : null}
      {list.map((workout) => (
        <WorkoutRow
          key={workout.id}
          workout={workout}
          onPress={() => router.push(`/workout/${workout.id}`)}
          right={<HeartButton active onPress={() => toggleFavourite(workout.id)} />}
        />
      ))}
    </Screen>
  );
}
