import { render, screen } from '@testing-library/react-native';

import { EMPTY_LOGISTICS } from '@/features/customer/domain/logistics/logisticsRequest';
import { PlaceStep } from '@/features/customer/ui/logistics/PlaceStep';

const withAddress = (address: string) => ({
  ...EMPTY_LOGISTICS,
  pickup: { ...EMPTY_LOGISTICS.pickup, address },
});

describe('PlaceStep address hint', () => {
  it('tells a person why Continue is off while the address is too short', async () => {
    await render(<PlaceStep draft={withAddress('12')} end="pickup" onChange={jest.fn()} />);
    expect(screen.getByText('Type at least 3 characters to continue (1 more).')).toBeTruthy();
  });

  it('stays quiet once the address is long enough', async () => {
    await render(<PlaceStep draft={withAddress('12 Allen')} end="pickup" onChange={jest.fn()} />);
    expect(screen.queryByText(/Type at least/)).toBeNull();
  });
});
