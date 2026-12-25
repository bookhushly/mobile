import { fireEvent, render, screen } from '@testing-library/react-native';
import { ArrowLeft } from 'lucide-react-native';
import { StyleSheet, Text as RNText, type TextStyle } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { typeVariants } from '@/shared/theme';
import { DensityProvider } from '@/shared/ui/DensityProvider';
import { Header } from '@/shared/ui/Header';
import { IconButton } from '@/shared/ui/IconButton';
import { Screen } from '@/shared/ui/Screen';

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const back = <IconButton icon={ArrowLeft} accessibilityLabel="Back" onPress={jest.fn()} />;

function fontSize(name: string): number | undefined {
  const node = screen.getByRole('header', { name });
  return (StyleSheet.flatten(node.props.style) as TextStyle).fontSize;
}

it('puts an inner page title on the Back line, at the headline size', async () => {
  await render(<Header title="Privacy and data" left={back} />);
  expect(screen.getAllByRole('header')).toHaveLength(1);
  expect(fontSize('Privacy and data')).toBe(typeVariants.headline.size);
  expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
});

it('gives a top-level customer page a display-size page title', async () => {
  await render(<Header title="Account" />);
  expect(fontSize('Account')).toBe(typeVariants.display.size);
});

it('keeps an inner page title in the bar on a scrolling page', async () => {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <Screen scroll header={<Header title="Notifications" left={back} />}>
        <RNText>Body</RNText>
      </Screen>
    </SafeAreaProvider>,
  );
  // One heading, in the bar (the other copy is the hidden width measure), none in the content.
  expect(screen.getAllByRole('header')).toHaveLength(1);
  expect(fontSize('Notifications')).toBe(typeVariants.headline.size);
});

it('draws only the buttons when the page has no title of its own', async () => {
  await render(<Header title="" left={back} />);
  expect(screen.queryAllByRole('header')).toHaveLength(0);
  expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
});

it('keeps the compact title beside the buttons for staff', async () => {
  await render(
    <DensityProvider density="work">
      <Header title="Booking" left={back} />
    </DensityProvider>,
  );
  expect(fontSize('Booking')).toBe(typeVariants.headline.size);
});

it('scrolls a top-level page title with the content and shows it small in the bar once past', async () => {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <Screen scroll header={<Header title="Account" />}>
        <RNText>Body</RNText>
      </Screen>
    </SafeAreaProvider>,
  );
  // One heading, in the scrolling content, and no copy in the bar yet.
  expect(screen.getAllByRole('header')).toHaveLength(1);
  expect(screen.getAllByText('Account')).toHaveLength(1);
  await fireEvent.scroll(screen.getByTestId('screen-scroll'), {
    nativeEvent: { contentOffset: { y: 400 } },
  });
  // Past the title: a small copy in the bar, hidden from readers, so still one heading.
  expect(screen.getAllByText('Account', { includeHiddenElements: true })).toHaveLength(2);
  expect(screen.getAllByText('Account')).toHaveLength(1);
  expect(screen.getAllByRole('header')).toHaveLength(1);
});

async function lay(testID: string, width: number) {
  await fireEvent(screen.getByTestId(testID, { includeHiddenElements: true }), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width, height: 48 } },
  });
}
function align(name: string): TextStyle['textAlign'] {
  const node = screen.getByRole('header', { name });
  return (StyleSheet.flatten(node.props.style) as TextStyle).textAlign;
}

it('centres an inner page title that fits on one line between equal margins', async () => {
  await render(<Header title="Notifications" left={back} />);
  await lay('header-bar', 358);
  await lay('header-left', 48);
  await lay('header-measure', 130);
  expect(align('Notifications')).toBe('center');
  expect(screen.getAllByRole('header')).toHaveLength(1);
});

it('moves a long inner page title beside Back, on up to two lines', async () => {
  await render(<Header title="Executive Suite with Lagoon Views" left={back} />);
  await lay('header-bar', 358);
  await lay('header-left', 48);
  await lay('header-measure', 330);
  const node = screen.getByRole('header', { name: 'Executive Suite with Lagoon Views' });
  expect(align('Executive Suite with Lagoon Views')).toBeUndefined();
  expect(node.props.numberOfLines).toBe(2);
});

it('puts a pinned top-level title and its button on one line', async () => {
  const bell = (
    <IconButton icon={ArrowLeft} accessibilityLabel="Notifications" onPress={jest.fn()} />
  );
  await render(<Header title="Bookings" right={bell} />);
  expect(fontSize('Bookings')).toBe(typeVariants.display.size);
  expect(screen.toJSON()).toMatchObject({ props: { style: { flexDirection: 'row' } } });
});
