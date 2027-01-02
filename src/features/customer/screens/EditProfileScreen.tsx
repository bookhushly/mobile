import { ArrowLeft } from 'lucide-react-native';
import { useNavigation } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert } from 'react-native';

import type { ProfileInput } from '@/features/customer/api/customerDb';
import type { WriteOutcome } from '@/features/customer/hooks/sessionWrite';
import { useProfile, useSaveProfile } from '@/features/customer/hooks/useProfile';
import type { ProfileRow } from '@/features/customer/schemas/profile';
import { StateSheet } from '@/features/customer/ui/car/StateSheet';
import { StateField } from '@/features/customer/ui/car/WhereStep';
import { formatNigerianPhone, parseNigerianPhone } from '@/shared/lib/phone';
import { space } from '@/shared/theme';
import {
  Banner,
  Button,
  ErrorState,
  Header,
  IconButton,
  Input,
  Screen,
  SkeletonRows,
  Stack,
} from '@/shared/ui';

export const NAME_MIN = 2;
export const NAME_MAX = 80;
export const ADDRESS_MAX = 200;

const NAME_ERROR = `Enter your name (${String(NAME_MIN)} to ${String(NAME_MAX)} characters)`;
const PHONE_ERROR = 'Enter a Nigerian number, like 0803 123 4567';
const TRANSIENT = 'Couldn’t save. Check your connection and try again.';
const STALE = 'Couldn’t save: your session has expired.';

type Props = {
  userId: string;
  /** Saved, or left without changes (or with them discarded): back to Account. */
  onDone: () => void;
  /** A stale session: sign out so the user can sign in again. */
  onSignIn: () => void;
};

type Draft = { name: string; phone: string; state: string | null; address: string };

function draftOf(p: ProfileRow): Draft {
  return {
    name: p.name,
    phone: p.phone === null ? '' : formatNigerianPhone(p.phone),
    state: p.state,
    address: p.address ?? '',
  };
}

function nameError(v: string): string | undefined {
  const n = v.trim().length;
  return n < NAME_MIN || n > NAME_MAX ? NAME_ERROR : undefined;
}

function phoneError(v: string): string | undefined {
  return v.trim() === '' || parseNigerianPhone(v).ok ? undefined : PHONE_ERROR;
}

function askDiscard(discard: () => void) {
  Alert.alert('Discard your changes?', 'What you’ve typed here won’t be saved.', [
    { text: 'Keep editing', style: 'cancel' },
    { text: 'Discard', style: 'destructive', onPress: discard },
  ]);
}

/**
 * C14, Account › Edit profile (owner, 2026-12-24, direction D): every detail in one form with one
 * Save, so changing one detail or several is the same single flow. Account itself only shows them.
 */
export function EditProfileScreen({ userId, onDone, onSignIn }: Props) {
  const { profile, loading, refetch } = useProfile(userId);
  // Back only leaves; with changes typed, the form's leave guard asks first (any way out).
  const back = <IconButton icon={ArrowLeft} accessibilityLabel="Back" onPress={onDone} />;
  if (profile === null) {
    return (
      <Screen header={<Header title="Edit profile" left={back} />}>
        {loading ? (
          <SkeletonRows count={4} />
        ) : (
          <ErrorState
            title="Couldn’t load your details"
            message="Check your connection and try again."
            onRetry={() => {
              void refetch();
            }}
          />
        )}
      </Screen>
    );
  }
  return (
    <ProfileForm
      userId={userId}
      profile={profile}
      back={back}
      onDone={onDone}
      onSignIn={onSignIn}
    />
  );
}

function ProfileForm({
  userId,
  profile,
  back,
  onDone,
  onSignIn,
}: {
  userId: string;
  profile: ProfileRow;
  back: ReactNode;
  onDone: () => void;
  onSignIn: () => void;
}) {
  const navigation = useNavigation();
  // Set once leaving is meant (saved, or Discard chosen), so the guard below lets it through.
  const leaving = useRef(false);
  const leave = () => {
    leaving.current = true;
    onDone();
  };
  const { save, saving } = useSaveProfile(userId);
  const [start] = useState(() => draftOf(profile));
  const [draft, setDraft] = useState(start);
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});
  const [outcome, setOutcome] = useState<WriteOutcome | null>(null);
  const [picking, setPicking] = useState(false);
  const dirty =
    draft.name !== start.name ||
    draft.phone !== start.phone ||
    draft.state !== start.state ||
    draft.address !== start.address;

  // Every way out (Back, a swipe, Android's back button) asks first when something was typed.
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e) => {
        if (!dirty || leaving.current) return;
        e.preventDefault();
        askDiscard(() => {
          leaving.current = true;
          navigation.dispatch(e.data.action);
        });
      }),
    [navigation, dirty],
  );

  // A number saved elsewhere (one from abroad, say) that they haven't touched is kept as it is, and
  // never stops them saving something else.
  const phoneNow = (v: string) => (v === start.phone ? undefined : phoneError(v));

  const set = (p: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...p }));
  };

  const submit = async () => {
    const next = { name: nameError(draft.name), phone: phoneNow(draft.phone) };
    setErrors(next);
    if (next.name !== undefined || next.phone !== undefined) return;
    if (!dirty) {
      leave();
      return;
    }
    const phone = draft.phone.trim() === '' ? null : parseNigerianPhone(draft.phone);
    const address = draft.address.trim();
    const input: ProfileInput = {
      name: draft.name.trim(),
      phone: draft.phone === start.phone ? profile.phone : phone?.ok === true ? phone.e164 : null,
      state: draft.state,
      address: address === '' ? null : address.slice(0, ADDRESS_MAX),
    };
    setOutcome(null);
    const r = await save(input);
    if (r === 'ok') leave();
    else setOutcome(r);
  };

  return (
    <Screen
      scroll
      header={<Header title="Edit profile" left={back} />}
      footer={
        <Button
          label="Save"
          loading={saving}
          disabled={saving}
          onPress={() => {
            void submit();
          }}
        />
      }
    >
      {outcome === null ? null : outcome === 'stale' ? (
        <Banner
          tone="neutral"
          message={STALE}
          action={{ label: 'Sign in again', onPress: onSignIn }}
        />
      ) : (
        <Banner tone="neutral" message={TRANSIENT} />
      )}
      <Stack gap="s7">
        <Input
          label="Full name"
          value={draft.name}
          onChangeText={(t) => {
            set({ name: t });
            setErrors((e) => ({ ...e, name: undefined }));
          }}
          onBlur={() => {
            setErrors((e) => ({ ...e, name: nameError(draft.name) }));
          }}
          error={errors.name}
          maxLength={NAME_MAX}
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
        />
        <Input
          label="Phone number"
          value={draft.phone}
          onChangeText={(t) => {
            set({ phone: t });
            setErrors((e) => ({ ...e, phone: undefined }));
          }}
          onBlur={() => {
            const e = phoneNow(draft.phone);
            setErrors((prev) => ({ ...prev, phone: e }));
            const p = parseNigerianPhone(draft.phone);
            if (e === undefined && p.ok) set({ phone: formatNigerianPhone(p.e164) });
          }}
          error={errors.phone}
          hint="Leave it empty to remove your number"
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
        />
        <StateField
          label="State"
          value={draft.state}
          onPress={() => {
            setPicking(true);
          }}
          testID="edit-profile-state"
        />
        <Input
          label="Address"
          value={draft.address}
          onChangeText={(t) => {
            set({ address: t });
          }}
          multiline
          maxLength={ADDRESS_MAX}
          hint={`${String(draft.address.length)} of ${String(ADDRESS_MAX)} characters`}
          autoComplete="street-address"
          autoCorrect={false}
          spellCheck={false}
          style={{ textAlignVertical: 'top', paddingVertical: space.s3 }}
        />
      </Stack>
      <StateSheet
        visible={picking}
        title="State"
        value={draft.state}
        onPick={(s) => {
          set({ state: s });
          setPicking(false);
        }}
        onClose={() => {
          setPicking(false);
        }}
      />
    </Screen>
  );
}
