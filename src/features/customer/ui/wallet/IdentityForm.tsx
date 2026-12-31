import { ChevronDown, ShieldCheck } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View, type ScrollView } from 'react-native';

import {
  EMPTY_IDENTITY,
  readIdentity,
  tidyDate,
  type IdentityField,
} from '@/features/customer/domain/balance/identity';
import { useIdentityCheck } from '@/features/customer/hooks/useIdentityCheck';
import { stateName, StateSheet } from '@/features/customer/ui/car/StateSheet';
import { HelpRow } from '@/features/customer/ui/HelpRow';
import { useStacked } from '@/features/customer/ui/useStacked';
import { BackButton } from '@/features/customer/ui/wallet/BackButton';
import { StateCard } from '@/features/customer/ui/wallet/StateCard';
import { clock } from '@/shared/api/instance';
import { borderWidth, color, radius, space } from '@/shared/theme';
import {
  announce,
  Button,
  Header,
  Icon,
  Input,
  PageTitle,
  Screen,
  Text,
  useAnnounce,
  useDensity,
} from '@/shared/ui';
import { usePreventCapture } from '@/shared/platform/usePreventCapture';
import { FieldError } from '@/shared/ui/FieldError';

const NIN_DIGITS = 11;

type Props = {
  /** What the check is for, in one line. */
  why?: string;
  /** The page behind it is being read again. */
  checking: boolean;
  onVerified: () => void;
  onBack: () => void;
  onHelp: () => void;
  onSignIn: () => void;
};

function StatePick({
  value,
  error,
  disabled,
  onPress,
}: {
  value: string;
  error: string | undefined;
  disabled: boolean;
  onPress: () => void;
}) {
  const d = useDensity();
  const shown = value === '' ? null : stateName(value);
  const wrong = error !== undefined;
  return (
    <View style={{ gap: space.s3 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`State, ${shown ?? 'Choose'}`}
        accessibilityHint={error}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => ({
          minHeight: d.fieldHeight,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.s3,
          paddingHorizontal: space.s5,
          borderRadius: radius.r3,
          borderCurve: 'continuous',
          borderWidth: wrong ? borderWidth.thick : borderWidth.hairline,
          borderColor: wrong ? color.status.danger.solid : color.borderStrong,
          backgroundColor: pressed ? color.wash : color.surface,
        })}
      >
        <View style={{ flex: 1 }}>
          {shown === null ? null : (
            <Text variant="caption" tone="textSecondary">
              State
            </Text>
          )}
          <Text variant="body" tone={shown === null ? 'textMuted' : 'textPrimary'}>
            {shown ?? 'State'}
          </Text>
        </View>
        <Icon as={ChevronDown} size="sm" tone="textSecondary" />
      </Pressable>
      {error === undefined ? null : <FieldError message={error} />}
    </View>
  );
}

const MISSED = 'Some details are missing or need another look';

/** One check of who they are, against their NIN. The NIN is forgotten as it is sent. */
export function IdentityForm({
  why = 'We check it once, so only you can use the money in your wallet.',
  checking,
  onVerified,
  onBack,
  onHelp,
  onSignIn,
}: Props) {
  const [form, setForm] = useState(EMPTY_IDENTITY);
  const [wrong, setWrong] = useState<Partial<Record<IdentityField, string>>>({});
  const [picking, setPicking] = useState(false);
  const { busy, said, verified, send, clear } = useIdentityCheck(onVerified);
  // Their NIN, birthday and address stay out of screenshots and the app switcher's picture.
  usePreventCapture('identity');
  useAnnounce(verified ? 'Your NIN is confirmed' : null);
  const stacked = useStacked();
  useAnnounce(said === null ? '' : `${said.heading}. ${said.line}`);
  const page = useRef<ScrollView>(null);
  const toTop = () => page.current?.scrollTo({ y: 0 });
  // The answer and the NIN to type again are at the top; the button is under a long form.
  useEffect(() => {
    if (said !== null) toTop();
  }, [said]);
  const header = <Header title="Confirm it’s you" left={<BackButton onPress={onBack} />} />;

  if (verified)
    return (
      <Screen scroll header={header}>
        <StateCard
          heading="Your NIN is confirmed"
          line={
            checking
              ? 'Getting the next step.'
              : 'We couldn’t load the next step. Check your connection, then continue.'
          }
        >
          <Button label="Continue" loading={checking} onPress={onVerified} />
        </StateCard>
      </Screen>
    );

  const set = (field: IdentityField, text: string) => {
    setForm((f) => ({ ...f, [field]: text }));
    setWrong(({ [field]: _fixed, ...rest }) => rest);
    clear();
  };
  const field = (name: IdentityField) => ({
    value: form[name],
    error: wrong[name],
    editable: !busy,
    onChangeText: (t: string) => {
      set(name, t);
    },
  });
  const submit = () => {
    const r = readIdentity(form, clock.serverNow());
    if (!r.ok) {
      setWrong(r.wrong);
      toTop();
      announce(MISSED);
      return;
    }
    // Sent, so this page forgets it. A second try types it again.
    setForm((f) => ({ ...f, nin: '' }));
    void send(r.value);
  };
  const pair = stacked
    ? ({ gap: space.s5 } as const)
    : ({ flexDirection: 'row', gap: space.s5 } as const);
  const half = stacked ? undefined : ({ flex: 1 } as const);
  return (
    <>
      <Screen
        scroll
        scrollRef={page}
        gap="section"
        header={header}
        footer={
          <>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'center',
                alignItems: 'center',
                gap: space.s3,
              }}
            >
              <Icon as={ShieldCheck} size="sm" tone="textSecondary" />
              <Text variant="bodySm" tone="textSecondary" style={{ flexShrink: 1 }}>
                Use the names on your NIN
              </Text>
            </View>
            <Button
              label={busy ? 'Checking…' : 'Confirm it’s me'}
              loading={busy}
              onPress={submit}
            />
          </>
        }
      >
        <PageTitle title="First, your NIN" subtitle={why} />
        {said === null ? null : (
          <View style={{ gap: space.s3 }}>
            <StateCard heading={said.heading} line={said.line}>
              {said.kind === 'signed_out' ? (
                <Button variant="tonal" label="Sign in" onPress={onSignIn} />
              ) : null}
            </StateCard>
            {said.kind === 'stop' ? (
              <HelpRow
                sub="A person can look at it with you"
                onChat={onHelp}
                testID="identity-help"
              />
            ) : null}
          </View>
        )}
        <View style={{ gap: space.s5 }}>
          {/* Said here too: the one that is wrong may be further down, out of sight. */}
          {Object.keys(wrong).length === 0 ? null : <FieldError message={MISSED} />}
          <View style={pair}>
            <View style={half}>
              <Input
                label="First name"
                autoComplete="given-name"
                textContentType="givenName"
                autoCapitalize="words"
                autoCorrect={false}
                maxLength={100}
                {...field('first_name')}
              />
            </View>
            <View style={half}>
              <Input
                label="Last name"
                autoComplete="family-name"
                textContentType="familyName"
                autoCapitalize="words"
                autoCorrect={false}
                maxLength={100}
                {...field('last_name')}
              />
            </View>
          </View>
          <Input
            label="NIN (11 digits)"
            keyboardType="number-pad"
            // Not offered to the phone's autofill, nor learned by its keyboard.
            autoComplete="off"
            textContentType="none"
            importantForAutofill="no"
            autoCorrect={false}
            {...field('nin')}
            onChangeText={(t) => {
              set('nin', t.replace(/\D/g, '').slice(0, NIN_DIGITS));
            }}
          />
          <Input
            label="Date of birth"
            placeholder="DD/MM/YYYY"
            keyboardType="number-pad"
            autoComplete="off"
            {...field('date_of_birth')}
            onChangeText={(t) => {
              set('date_of_birth', tidyDate(t));
            }}
          />
          <Input
            label="Phone number"
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            maxLength={20}
            {...field('phone')}
          />
          <Input
            label="Home address"
            autoComplete="street-address"
            textContentType="fullStreetAddress"
            autoCapitalize="words"
            autoCorrect={false}
            maxLength={300}
            {...field('address')}
          />
          <View style={pair}>
            <View style={half}>
              <Input
                label="City"
                textContentType="addressCity"
                autoCapitalize="words"
                autoCorrect={false}
                maxLength={100}
                {...field('city')}
              />
            </View>
            <View style={half}>
              <StatePick
                value={form.state}
                error={wrong.state}
                disabled={busy}
                onPress={() => {
                  setPicking(true);
                }}
              />
            </View>
          </View>
        </View>
        <Text variant="bodySm" tone="textSecondary">
          We send your name and NIN to our identity-checking partner, and we never sell your data.
        </Text>
      </Screen>
      <StateSheet
        visible={picking}
        title="Your state"
        value={form.state === '' ? null : form.state}
        onPick={(s) => {
          set('state', s);
          setPicking(false);
        }}
        onClose={() => {
          setPicking(false);
        }}
      />
    </>
  );
}
