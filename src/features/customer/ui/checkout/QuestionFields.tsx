import { View, type TextInput } from 'react-native';

import type { CustomQuestion } from '@/features/customer/schemas/checkout';
import { ChoiceChips } from '@/features/customer/ui/car/ChoiceChips';
import { QUESTION_WORDS } from '@/features/customer/ui/checkout/selectWords';
import { space } from '@/shared/theme';
import { FieldError, Input, ListRow, Stack, Text } from '@/shared/ui';

type Props = {
  questions: CustomQuestion[];
  /** Who is asking. */
  organiser: string | null;
  answers: Record<string, string>;
  /** Question ids still needing an answer (shown after Continue). */
  missing: ReadonlySet<string>;
  onAnswer: (id: string, text: string) => void;
  /** Text answers register here so Continue can focus the first one missing. */
  inputRef: (id: string, input: TextInput | null) => void;
};

const ANSWER_MAX = 500;
// Short choices are chips; a long list, or long answers, reads better as rows.
const CHIPS_MAX = 6;
const CHIP_LENGTH = 24;
const asChips = (options: readonly string[]) =>
  options.length <= CHIPS_MAX && options.every((o) => o.length <= CHIP_LENGTH);

// Spec P17: the organiser's questions; `required` is enforced here (the server doesn't).
export function QuestionFields({
  questions,
  organiser,
  answers,
  missing,
  onAnswer,
  inputRef,
}: Props) {
  const [first] = questions;
  if (first === undefined) return null;
  const named = (q: CustomQuestion) => (q.required ? q.label : `${q.label} (optional)`);
  // One question to choose from is its own heading; anything else keeps its label with it.
  const single = questions.length === 1 && first.type === 'select';
  return (
    <Stack gap="s5" testID="questions">
      <View style={{ gap: space.s2 }}>
        <Text variant="title" accessibilityRole="header">
          {single ? named(first) : 'Before you go'}
        </Text>
        <Text variant="bodySm" tone="textSecondary">
          {`${organiser ?? 'The organiser'} would like to know`}
        </Text>
      </View>
      {questions.map((q) => {
        const label = named(q);
        const error = missing.has(q.id) ? QUESTION_WORDS : undefined;
        if (q.type === 'select') {
          return (
            <Stack key={q.id} gap="s2" testID={`question-${q.id}`}>
              {single ? null : <Text variant="label">{label}</Text>}
              {asChips(q.options) ? (
                <ChoiceChips
                  label={label}
                  value={answers[q.id] ?? null}
                  clearable={!q.required}
                  options={q.options.map((o) => ({ value: o, label: o }))}
                  onChange={(o) => {
                    onAnswer(q.id, o ?? '');
                  }}
                />
              ) : (
                q.options.map((o) => (
                  <ListRow
                    key={o}
                    title={o}
                    numberOfLines={4}
                    checked={answers[q.id] === o}
                    onPress={() => {
                      onAnswer(q.id, o);
                    }}
                  />
                ))
              )}
              {error !== undefined ? <FieldError message={error} /> : null}
            </Stack>
          );
        }
        return (
          <Input
            key={q.id}
            ref={(input) => {
              inputRef(q.id, input);
            }}
            label={label}
            value={answers[q.id] ?? ''}
            onChangeText={(t) => {
              onAnswer(q.id, t);
            }}
            multiline={q.type === 'textarea'}
            maxLength={ANSWER_MAX}
            error={error}
            testID={`question-${q.id}`}
          />
        );
      })}
    </Stack>
  );
}
