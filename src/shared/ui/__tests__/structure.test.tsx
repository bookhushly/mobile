import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Dimensions, RefreshControl, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Button } from '@/shared/ui/Button';
import { Divider } from '@/shared/ui/Divider';
import { Header } from '@/shared/ui/Header';
import { ListRow, SectionHeader } from '@/shared/ui/ListRow';
import { Screen } from '@/shared/ui/Screen';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { Sheet } from '@/shared/ui/Sheet';
import { Inline } from '@/shared/ui/Stack';
import { color } from '@/shared/theme';

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

it('sheet has a header with a working Close and its title', async () => {
  const onClose = jest.fn();
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <Sheet visible title="Activity" onClose={onClose} testID="sheet">
        <Text>Body</Text>
      </Sheet>
    </SafeAreaProvider>,
  );
  expect(screen.getByRole('header', { name: 'Activity' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('sheet close can be disabled while work is in flight', async () => {
  const onClose = jest.fn();
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <Sheet visible title="Find guest" onClose={onClose} closeDisabled>
        <Text>Body</Text>
      </Sheet>
    </SafeAreaProvider>,
  );
  expect(screen.getByRole('button', { name: 'Close' })).toBeDisabled();
});

it('sheet renders without a SafeAreaProvider and shows its footer', async () => {
  await render(
    <Sheet visible title="Enter code" onClose={jest.fn()} footer={<Text>Footer action</Text>}>
      <Text>Body</Text>
    </Sheet>,
  );
  expect(screen.getByText('Footer action')).toBeTruthy();
});

it('sheet keeps its body and sticky footer inside a keyboard-avoiding view', async () => {
  await render(
    <Sheet visible title="PIN" onClose={jest.fn()} scroll footer={<Text>Confirm</Text>}>
      <Text>Body</Text>
    </Sheet>,
  );
  // RNTL 14 exposes host elements only, so the KeyboardAvoidingView is found by its testID.
  const avoiding = within(screen.getByTestId('sheet-keyboard'));
  expect(avoiding.getByText('Body')).toBeTruthy();
  expect(avoiding.getByText('Confirm')).toBeTruthy();
});

it('segmented control exposes tabs with counts and selection', async () => {
  const onChange = jest.fn();
  await render(
    <SegmentedControl
      value="toSync"
      onChange={onChange}
      testID="segments"
      options={[
        { value: 'toSync', label: 'To sync', count: 3 },
        { value: 'synced', label: 'Synced' },
      ]}
    />,
  );
  expect(screen.getByRole('tab', { name: 'To sync (3)' })).toBeSelected();
  expect(screen.getByRole('tab', { name: 'Synced' })).not.toBeSelected();
  // The container is not `accessible` (that would merge the tabs into one node), so query by testID.
  expect(screen.getByTestId('segments').props.accessibilityRole).toBe('tablist');
  await fireEvent.press(screen.getByRole('tab', { name: 'Synced' }));
  expect(onChange).toHaveBeenCalledWith('synced');
});

it('list row is a button only when pressable', async () => {
  const onPress = jest.fn();
  await render(
    <>
      <ListRow title="VIP · ticket 3" subtitle="14:02" onPress={onPress} />
      <ListRow title="Regular" />
    </>,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'VIP · ticket 3, 14:02' }));
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('button', { name: /Regular/ })).toBeNull();
  expect(screen.getByLabelText('Regular')).toBeTruthy();
});

const accessibleAncestor = (el: { parent: unknown }) => {
  let node = el.parent as { props: { accessible?: boolean }; parent: unknown } | null;
  while (node !== null) {
    if (node.props.accessible === true) return true;
    node = node.parent as typeof node;
  }
  return false;
};

it('list row exposes selection as accessibility state, only when told', async () => {
  await render(
    <>
      <ListRow title="Open" onPress={jest.fn()} selected />
      <ListRow title="Other" onPress={jest.fn()} selected={false} />
      <ListRow title="Plain" onPress={jest.fn()} />
    </>,
  );
  expect(screen.getByRole('button', { name: 'Open', selected: true })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Other', selected: false })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Plain' })).not.toBeSelected();
});

it('an ungrouped static row keeps its label and leaves a trailing control reachable', async () => {
  const onPress = jest.fn();
  await render(
    <ListRow
      title="Ada Obi"
      subtitle="VIP · ticket 2"
      groupAccessibility={false}
      trailing={<Button label="Admit" onPress={onPress} />}
    />,
  );
  expect(screen.getByLabelText('Ada Obi, VIP · ticket 2')).toBeTruthy();
  const admit = screen.getByRole('button', { name: 'Admit' });
  expect(accessibleAncestor(admit)).toBe(false);
  await fireEvent.press(admit);
  expect(onPress).toHaveBeenCalledTimes(1);
});

it('a grouped static row puts its trailing content inside the group', async () => {
  await render(<ListRow title="Regular" trailing={<Text>In</Text>} />);
  expect(accessibleAncestor(screen.getByText('In'))).toBe(true);
});

it('collapsible section header reports expanded', async () => {
  await render(<SectionHeader label="Earlier" count={2} expanded={false} onToggle={jest.fn()} />);
  expect(screen.getByRole('button', { name: 'Earlier (2)' })).not.toBeExpanded();
});

it('static section header is a header', async () => {
  await render(<SectionHeader label="Today" />);
  expect(screen.getByRole('header', { name: 'Today' })).toBeTruthy();
});

it('header exposes its title as a header with a subtitle', async () => {
  await render(<Header title="Scan" subtitle="Lagos launch" />);
  expect(screen.getByRole('header', { name: 'Scan' })).toBeTruthy();
  expect(screen.getByText('Lagos launch')).toBeTruthy();
});

it('screen renders header, body and a sticky footer', async () => {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <Screen header={<Header title="Events" />} footer={<Text>Primary</Text>}>
        <Text>Body</Text>
        <Divider />
      </Screen>
    </SafeAreaProvider>,
  );
  expect(screen.getByRole('header', { name: 'Events' })).toBeTruthy();
  expect(screen.getByText('Body')).toBeTruthy();
  expect(screen.getByText('Primary')).toBeTruthy();
});

it('screen widens its body for a tablet panel and keeps the form width otherwise', async () => {
  const { toJSON: formJson } = await render(
    <Screen>
      <Text>Form</Text>
    </Screen>,
  );
  const form = JSON.stringify(formJson());
  expect(form).toContain('"maxWidth":640');
  expect(form).not.toContain('"maxWidth":960');
  const { toJSON: panelJson } = await render(
    <Screen width="panel">
      <Text>Panel</Text>
    </Screen>,
  );
  const panel = JSON.stringify(panelJson());
  expect(panel).toContain('"maxWidth":960');
  expect(panel).not.toContain('"maxWidth":640');
});

it('screen uses 16 pt side gutters on phones and 24 on tablets', async () => {
  const spy = jest
    .spyOn(Dimensions, 'get')
    .mockReturnValue({ width: 390, height: 844, scale: 2, fontScale: 1 });
  const phone = await render(
    <Screen header={<Text>Head</Text>} footer={<Text>Foot</Text>}>
      <Text>Phone</Text>
    </Screen>,
  );
  const phoneJson = JSON.stringify(phone.toJSON());
  expect(phoneJson).toContain('"paddingHorizontal":16');
  expect(phoneJson).not.toContain('"paddingHorizontal":24');
  await phone.unmount();

  spy.mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 });
  const tablet = await render(
    <Screen header={<Text>Head</Text>} footer={<Text>Foot</Text>}>
      <Text>Tablet</Text>
    </Screen>,
  );
  const tabletJson = JSON.stringify(tablet.toJSON());
  expect(tabletJson).toContain('"paddingHorizontal":24');
  expect(tabletJson).not.toContain('"paddingHorizontal":16');
  spy.mockRestore();
});

it('screen colours a pull-to-refresh control from the theme, keeping caller overrides', async () => {
  const { toJSON } = await render(
    <Screen scroll refreshControl={<RefreshControl refreshing={false} onRefresh={jest.fn()} />}>
      <Text>Body</Text>
    </Screen>,
  );
  const json = JSON.stringify(toJSON());
  expect(json).toContain(`"tintColor":"${color.textSecondary}"`);
  expect(json).toContain(`"colors":["${color.actionFill}"]`);
  const { toJSON: overridden } = await render(
    <Screen
      scroll
      refreshControl={
        <RefreshControl refreshing={false} onRefresh={jest.fn()} tintColor={color.onInverse} />
      }
    >
      <Text>Body</Text>
    </Screen>,
  );
  expect(JSON.stringify(overridden())).toContain(`"tintColor":"${color.onInverse}"`);
});

it('screen keeps working for existing callers (children + scroll)', async () => {
  await render(
    <Screen scroll>
      <Text>Only body</Text>
    </Screen>,
  );
  expect(screen.getByText('Only body')).toBeTruthy();
});

it('Inline can centre its children along the row', async () => {
  await render(
    <Inline justify="center" testID="row">
      <Text>Send a new code</Text>
    </Inline>,
  );
  expect(screen.getByTestId('row')).toHaveStyle({
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  });
});

it('a sheet title may take two lines', async () => {
  await render(
    <Sheet visible title="A title long enough to wrap" onClose={jest.fn()}>
      <Text>Body</Text>
    </Sheet>,
  );
  expect(screen.getByRole('header').props.numberOfLines).toBe(2);
});

it('screen keeps its body and sticky footer inside a keyboard-avoiding view', async () => {
  await render(
    <Screen scroll footer={<Text>Continue</Text>}>
      <Text>Guest details</Text>
    </Screen>,
  );
  const avoiding = within(screen.getByTestId('screen-keyboard'));
  expect(avoiding.getByText('Guest details')).toBeTruthy();
  expect(avoiding.getByText('Continue')).toBeTruthy();
});

it('screen lifts a footer page once, not twice: no scroll-inset adjustment with a footer', async () => {
  const withFooter = await render(
    <Screen scroll footer={<Text>Continue</Text>}>
      <Text>Form</Text>
    </Screen>,
  );
  expect(JSON.stringify(withFooter.toJSON())).toContain('"automaticallyAdjustKeyboardInsets":false');
  const plain = await render(
    <Screen scroll>
      <Text>List</Text>
    </Screen>,
  );
  expect(JSON.stringify(plain.toJSON())).toContain('"automaticallyAdjustKeyboardInsets":true');
});

it('screen spaces form sections 32 apart when asked, 16 by default', async () => {
  const sections = await render(
    <Screen gap="section">
      <Text>Dates</Text>
    </Screen>,
  );
  expect(JSON.stringify(sections.toJSON())).toContain('"gap":32');
  const items = await render(
    <Screen>
      <Text>Rows</Text>
    </Screen>,
  );
  expect(JSON.stringify(items.toJSON())).not.toContain('"gap":32');
});

it('sheet follows a swipe down unless it cannot close right now', async () => {
  const open = await render(
    <Sheet visible title="Filters" onClose={jest.fn()} testID="sheet">
      <Text>Body</Text>
    </Sheet>,
  );
  expect(JSON.stringify(open.toJSON())).toContain('"allowSwipeDismissal":true');
  const busy = await render(
    <Sheet visible title="Paying" onClose={jest.fn()} closeDisabled testID="sheet">
      <Text>Body</Text>
    </Sheet>,
  );
  expect(JSON.stringify(busy.toJSON())).toContain('"allowSwipeDismissal":false');
});
