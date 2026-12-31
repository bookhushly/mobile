import { Check, ChevronDown } from 'lucide-react-native';
import { useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';

import { matchBanks } from '@/features/customer/domain/balance/bank';
import { useBanks } from '@/features/customer/hooks/useBankAccount';
import type { Bank } from '@/features/customer/schemas/balance';
import { borderWidth, color, radius, space } from '@/shared/theme';
import { ErrorState, Icon, SearchField, Sheet, SkeletonRows, Text, useDensity } from '@/shared/ui';

type Props = {
  userId: string;
  bank: Bank | null;
  onChange: (bank: Bank) => void;
  disabled: boolean;
};

/** Looks like the field under it; opens the list of banks, which is long enough to search. */
export function BankPicker({ userId, bank, onChange, disabled }: Props) {
  const d = useDensity();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  // Read as the page opens, so the list is usually there by the time they tap.
  const banks = useBanks(userId, true);
  const close = () => {
    setOpen(false);
    setQuery('');
  };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Bank, ${bank?.name ?? 'Choose your bank'}`}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => {
          setOpen(true);
        }}
        style={({ pressed }) => ({
          minHeight: d.fieldHeight,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.s3,
          paddingHorizontal: space.s5,
          paddingVertical: space.s3,
          borderRadius: radius.r3,
          borderCurve: 'continuous',
          borderWidth: borderWidth.hairline,
          borderColor: color.borderStrong,
          backgroundColor: pressed ? color.wash : color.surface,
        })}
      >
        <View style={{ flex: 1 }}>
          {bank === null ? null : (
            <Text variant="caption" tone="textSecondary">
              Bank
            </Text>
          )}
          <Text variant="body" tone={bank === null ? 'textMuted' : 'textPrimary'} numberOfLines={2}>
            {bank?.name ?? 'Choose your bank'}
          </Text>
        </View>
        <Icon as={ChevronDown} size="sm" tone="textSecondary" />
      </Pressable>
      <Sheet visible={open} title="Choose your bank" onClose={close}>
        {banks.data === undefined ? (
          banks.isError ? (
            <ErrorState
              title="We couldn’t load the banks"
              message="Check your connection, then try again."
              onRetry={() => {
                void banks.refetch();
              }}
            />
          ) : (
            <SkeletonRows count={6} />
          )
        ) : (
          <>
            <SearchField label="Search banks" value={query} onChangeText={setQuery} />
            <FlatList
              data={matchBanks(banks.data, query)}
              keyExtractor={(b) => `${b.code} ${b.name}`}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              style={{ flex: 1 }}
              renderItem={({ item }) => {
                const chosen = bank?.code === item.code && bank.name === item.name;
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={item.name}
                    accessibilityState={{ selected: chosen }}
                    onPress={() => {
                      onChange(item);
                      close();
                    }}
                    style={({ pressed }) => ({
                      minHeight: d.rowMin,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: space.s5,
                      paddingVertical: space.s3,
                      borderBottomWidth: borderWidth.hairline,
                      borderBottomColor: color.border,
                      backgroundColor: pressed ? color.wash : undefined,
                    })}
                  >
                    <Text variant="body" style={{ flex: 1 }}>
                      {item.name}
                    </Text>
                    {chosen ? <Icon as={Check} size="sm" tone="selectedText" /> : null}
                  </Pressable>
                );
              }}
              ListEmptyComponent={
                <Text variant="body" tone="textSecondary" align="center">
                  No bank by that name
                </Text>
              }
            />
          </>
        )}
      </Sheet>
    </>
  );
}
