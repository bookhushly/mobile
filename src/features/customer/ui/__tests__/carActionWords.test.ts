import { carRefusedWords } from '@/features/customer/ui/car/carActionWords';

it('says why it can’t be confirmed yet, for each service', () => {
  expect(carRefusedWords('not_completable', 'car')).toMatch(/trip done/);
  expect(carRefusedWords('not_completable', 'logistics')).toMatch(/delivered/);
  expect(carRefusedWords('not_completable', 'security')).toMatch(/job done/);
  expect(carRefusedWords('too_early', 'security')).toBe(
    'You can confirm this from the day it’s booked for.',
  );
});
