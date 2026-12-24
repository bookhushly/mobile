import { render, screen } from '@testing-library/react-native';
import { Users, type LucideIcon } from 'lucide-react-native';

import { DeskTabIcon } from '@/features/receptionist/ui/DeskTabIcon';
import { color, iconStroke } from '@/shared/theme';

it('shows the bar only on the active tab, in the 7:1 violet', async () => {
  const view = await render(<DeskTabIcon icon={Users} focused tint="#000" size={24} />);
  expect(screen.getByTestId('tab-indicator')).toHaveStyle({ backgroundColor: color.actionPressed });
  await view.rerender(<DeskTabIcon icon={Users} focused={false} tint="#000" size={24} />);
  expect(screen.queryByTestId('tab-indicator')).toBeNull();
});

it('draws the icon at the kit stroke whether or not the tab is active', async () => {
  const Glyph = jest.fn((_props: { strokeWidth?: number }) => null);
  const icon = Glyph as unknown as LucideIcon;
  const view = await render(<DeskTabIcon icon={icon} focused tint="#000" size={24} />);
  expect(Glyph.mock.lastCall?.[0].strokeWidth).toBe(iconStroke);
  await view.rerender(<DeskTabIcon icon={icon} focused={false} tint="#000" size={24} />);
  expect(Glyph.mock.lastCall?.[0].strokeWidth).toBe(iconStroke);
});
