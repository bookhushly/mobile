import { useState } from 'react';
import { View } from 'react-native';

import type { CreateState } from '@/features/customer/hooks/useCreateBooking';
import type { ChargeNote } from '@/features/customer/hooks/useSelectTotal';
import { RateLimitWait } from '@/features/customer/ui/RateLimitWait';
import { useStacked } from '@/features/customer/ui/useStacked';
import { space } from '@/shared/theme';
import { Button, Text, useAnnounce } from '@/shared/ui';

const GETTING_DETAILS = 'Getting your details…';
// The same words as Price details on Pay.
const CHARGE_WORDS = {
  checking: { words: 'Checking the service charge…', testID: 'charge-checking' },
  unknown: { words: 'plus any service charge shown on Paystack', testID: 'charge-unknown' },
} as const;

type Props = {
  /** "3 nights · ₦90,000", "2 tickets · Free", or what is still missing. */
  estimate: string;
  /** The money on its own line, large, with `estimate` small above it (events). */
  amount?: string | null;
  /** Why Continue is off ("No rooms left for these dates"); read in place of the estimate. */
  blocked: string | null;
  /** A problem with no field of its own (tickets), shown after Continue. */
  problem: string | null;
  create: CreateState;
  /** The words beside a field already show this refusal. */
  refusalShownAtField: boolean;
  /** Just signed in and something is still loading: read in place of the estimate. */
  gettingDetails: boolean;
  /** The estimate has no service charge in it yet, and why. */
  chargeNote: ChargeNote;
  disabled: boolean;
  onContinue: () => void;
  onCheckAgain: () => void;
};

type StateProps = {
  title: string;
  line?: string;
  action?: { label: string; onPress: () => void };
  testID: string;
};

// The states rule (DESIGN_SYSTEM §6): what happened in plain words, what is known, what to do.
function FooterState({ title, line, action, testID }: StateProps) {
  useAnnounce(line === undefined ? title : `${title}. ${line}`, true);
  return (
    <View testID={testID} style={{ gap: space.s3 }}>
      <View accessibilityLiveRegion="polite">
        <Text variant="bodyStrong">{title}</Text>
        {line === undefined ? null : (
          <Text variant="bodySm" tone="textSecondary">
            {line}
          </Text>
        )}
      </View>
      {action === undefined ? null : (
        <View style={{ alignSelf: 'flex-start' }}>
          <Button variant="tonal" label={action.label} onPress={action.onPress} />
        </View>
      )}
    </View>
  );
}

// Spec §5: the sticky footer reads the choice back and holds the one primary action. Create
// answers that belong to no field sit above it (P13; a lost answer is never a refusal, P14).
export function SelectFooter({
  estimate,
  amount = null,
  blocked,
  problem,
  create,
  refusalShownAtField,
  gettingDetails,
  chargeNote,
  disabled,
  onContinue,
  onCheckAgain,
}: Props) {
  const sending =
    create.phase === 'sending' || (create.phase === 'busy' && create.words === undefined);
  const stacked = useStacked() && amount !== null;
  const unsure = create.phase === 'unsure';
  const fetching = gettingDetails && blocked === null;
  const charge =
    chargeNote !== null && blocked === null && !gettingDetails ? CHARGE_WORDS[chargeNote] : null;
  // A 429 keeps Continue off until its countdown ends; a new answer starts a new wait.
  const [waitedOut, setWaitedOut] = useState<CreateState | null>(null);
  const waiting = create.phase === 'busy' && create.words !== undefined && waitedOut !== create;
  return (
    <View style={{ gap: space.s3 }} testID="select-footer">
      {unsure ? (
        <FooterState
          title="Couldn’t confirm your booking"
          line="It may have gone through. Check before booking again."
          action={{ label: 'Check again', onPress: onCheckAgain }}
          testID="create-unsure"
        />
      ) : null}
      {create.phase === 'busy' && create.words !== undefined ? (
        <View style={{ gap: space.s2 }}>
          <FooterState title={create.words} testID="create-wait" />
          <RateLimitWait
            retryAfterSec={create.waitSeconds ?? null}
            onDone={() => {
              setWaitedOut(create);
            }}
          />
        </View>
      ) : null}
      {create.phase === 'failed' && create.words !== undefined ? (
        <FooterState title={create.words} testID="create-failed" />
      ) : null}
      {create.phase === 'refused' && create.words !== undefined && !refusalShownAtField ? (
        <FooterState title={create.words} testID="create-refused" />
      ) : null}
      {problem !== null ? (
        <Text
          variant="bodySm"
          tone="dangerFg"
          accessibilityLiveRegion="polite"
          testID="select-problem"
        >
          {problem}
        </Text>
      ) : null}
      {/* Beside the button, large money would break mid-number (as in ListingFooter). */}
      <View
        style={
          stacked
            ? { gap: space.s5 }
            : { flexDirection: 'row', alignItems: 'center', gap: space.s5 }
        }
      >
        <View style={stacked ? { gap: space.s2 } : { flex: 1, gap: space.s2 }}>
          <View testID="select-estimate" accessible>
            {blocked !== null ? (
              <Text variant="bodySm" tone="dangerFg">
                {blocked}
              </Text>
            ) : gettingDetails ? (
              <Text variant="bodyStrong">{GETTING_DETAILS}</Text>
            ) : amount === null ? (
              <Text variant="bodyStrong" tabular>
                {estimate}
              </Text>
            ) : (
              <>
                <Text variant="bodySm" tone="textSecondary" tabular>
                  {estimate}
                </Text>
                <Text variant="title" tabular>
                  {amount}
                </Text>
              </>
            )}
          </View>
          {charge !== null ? (
            <Text variant="bodySm" tone="textSecondary" testID={charge.testID}>
              {charge.words}
            </Text>
          ) : null}
        </View>
        <View style={stacked ? undefined : { flexShrink: 0, maxWidth: '60%' }}>
          <Button
            label="Continue"
            loading={sending || fetching}
            disabled={disabled || gettingDetails || unsure || waiting || blocked !== null}
            onPress={onContinue}
            testID="select-continue"
          />
        </View>
      </View>
    </View>
  );
}
