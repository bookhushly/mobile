import { render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { space, typeVariants } from '@/shared/theme';
import { CodeField } from '@/shared/ui/CodeField';
import { FieldError } from '@/shared/ui/FieldError';
import { Input } from '@/shared/ui/Input';
import { PasswordField } from '@/shared/ui/PasswordField';
import { PinField } from '@/shared/ui/PinField';

// Outcome rule: colour + icon + text. The icon is decoration for the words beside it, so screen
// readers skip it and read the message once.
it('leads the message with an icon hidden from screen readers', async () => {
  await render(<FieldError message="Enter a name" />);
  const row = screen.getByTestId('field-error');
  expect(StyleSheet.flatten(row.props.style)).toMatchObject({
    flexDirection: 'row',
    gap: space.s2,
  });
  expect(screen.queryByTestId('field-error-icon')).toBeNull();
  const icon = screen.getByTestId('field-error-icon', { includeHiddenElements: true });
  expect(icon.props.accessibilityElementsHidden).toBe(true);
  expect(icon.props.importantForAccessibility).toBe('no-hide-descendants');
  expect(screen.getByText('Enter a name').props.accessibilityLiveRegion).toBe('polite');
});

const mockDims = { width: 390, height: 844, scale: 3, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockDims,
}));
afterEach(() => {
  mockDims.fontScale = 1;
});

it.each([
  [1, typeVariants.bodySm.lineHeight],
  [1.3, typeVariants.bodySm.lineHeight * 1.3],
  // Capped where the text stops growing.
  [3, typeVariants.bodySm.lineHeight * typeVariants.bodySm.maxScale],
])(
  'at text scale %d sits the icon in a box one text line tall (%d), centred on the first line',
  async (scale, height) => {
    mockDims.fontScale = scale;
    await render(<FieldError message="A long message that may wrap onto a second line" />);
    const icon = screen.getByTestId('field-error-icon', { includeHiddenElements: true });
    expect(StyleSheet.flatten(icon.props.style)).toMatchObject({
      height,
      justifyContent: 'center',
    });
  },
);

it.each([
  ['Input', <Input key="i" label="Name" value="" onChangeText={jest.fn()} error="Enter a name" />],
  [
    'PasswordField',
    <PasswordField key="p" label="Password" value="" onChangeText={jest.fn()} error="Too short" />,
  ],
  ['CodeField', <CodeField key="c" label="Code" value="" onChangeText={jest.fn()} error="Wrong" />],
  ['PinField', <PinField key="n" label="PIN" value="" onChangeText={jest.fn()} error="Wrong" />],
])('%s shows its error with the icon', async (_name, field) => {
  await render(field);
  const row = screen.getByTestId('field-error');
  expect(within(row).getByTestId('field-error-icon', { includeHiddenElements: true })).toBeTruthy();
});

it('shows no error row without an error', async () => {
  await render(<Input label="Name" value="" onChangeText={jest.fn()} hint="Optional" />);
  expect(screen.queryByTestId('field-error')).toBeNull();
});
