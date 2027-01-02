import { fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions } from 'react-native';

import { Sheet, Text } from '@/shared/ui';

// A plain view, so the offset it was given can be read.
jest.mock('react-native/Libraries/Components/Keyboard/KeyboardAvoidingView', () => ({
  __esModule: true,
  default: 'KeyboardAvoidingView',
}));

it('tells the keyboard view how far below the top of the screen the sheet starts', async () => {
  await render(
    <Sheet visible title="Write a review" onClose={jest.fn()}>
      <Text>Body</Text>
    </Sheet>,
  );
  const offset = (): unknown => screen.getByTestId('sheet-keyboard').props.keyboardVerticalOffset;
  expect(offset()).toBe(0);
  const height = Dimensions.get('window').height - 72;
  await fireEvent(screen.getByTestId('sheet-page'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 390, height } },
  });
  expect(offset()).toBe(72);
});
