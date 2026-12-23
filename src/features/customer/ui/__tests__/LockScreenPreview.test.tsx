import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { LockScreenPreview } from '@/features/customer/ui/LockScreenPreview';
import { space } from '@/shared/theme';

// "Check-in tomorrow" ran into "2h ago" (primer screenshot, 2026-12-23): the title takes what is
// left after the time and wraps (two lines at most); the time keeps its width and a gap.
it('keeps each notification title clear of its time', async () => {
  await render(<LockScreenPreview />);
  for (const [title, when] of [
    ['Check-in tomorrow', '2h ago'],
    ['Your ticket is ready', 'now'],
  ] as const) {
    const t = screen.getByText(title, { includeHiddenElements: true });
    expect(t.props.numberOfLines).toBe(2);
    expect(StyleSheet.flatten(t.props.style)).toMatchObject({ flexShrink: 1 });
    const w = screen.getByText(when, { includeHiddenElements: true });
    expect(StyleSheet.flatten(w.props.style)).toMatchObject({ flexShrink: 0 });
    const row = screen.getByTestId(`notification-head-${when}`, { includeHiddenElements: true });
    expect(StyleSheet.flatten(row.props.style)).toMatchObject({
      flexDirection: 'row',
      gap: space.s3,
    });
  }
});
