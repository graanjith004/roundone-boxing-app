import { S } from '@/strings';

function inRange(text: string, min: number, max: number): number | null {
  const n = Number(text.replace(',', '.').trim());
  return text.trim() !== '' && Number.isFinite(n) && n >= min && n <= max ? n : null;
}

export const parseAge = (t: string) => {
  const n = inRange(t, 10, 100);
  return n !== null && Number.isInteger(n) ? n : null;
};
export const parseHeight = (t: string) => inRange(t, 100, 250);
export const parseWeight = (t: string) => inRange(t, 30, 250);
export const parseName = (t: string) => (t.trim().length >= 1 && t.trim().length <= 40 ? t.trim() : null);

export interface ProfileInput {
  name: string;
  age: string;
  height: string;
  weight: string;
}

export type ProfileErrors = Partial<Record<keyof ProfileInput, string>>;

export function validateProfile(input: ProfileInput, fields: (keyof ProfileInput)[]): ProfileErrors {
  const errors: ProfileErrors = {};
  if (fields.includes('name') && parseName(input.name) === null) errors.name = S.errors.name;
  if (fields.includes('age') && parseAge(input.age) === null) errors.age = S.errors.age;
  if (fields.includes('height') && parseHeight(input.height) === null) errors.height = S.errors.height;
  if (fields.includes('weight') && parseWeight(input.weight) === null) errors.weight = S.errors.weight;
  return errors;
}

export function bmi(heightCm: number, weightKg: number): number | null {
  if (!heightCm || !weightKg) return null;
  const m = heightCm / 100;
  return weightKg / (m * m);
}
