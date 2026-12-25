import { View } from 'react-native';

import type { LegalBlock } from '@/features/customer/schemas/content';
import { openExternal } from '@/features/customer/ui/links';
import { color, radius, space } from '@/shared/theme';
import { Stack, Text, TextLink } from '@/shared/ui';

const DOT = 4;

function Bullets({ items }: { items: readonly string[] }) {
  return (
    <Stack gap="s2">
      {items.map((text) => (
        <View key={text} style={{ flexDirection: 'row', gap: space.s5 }}>
          <View
            style={{
              width: DOT,
              height: DOT,
              borderRadius: radius.rFull,
              backgroundColor: color.textSecondary,
              // Level with the middle of the first line.
              marginTop: space.s3 + space.s2 / 2,
            }}
          />
          <Text variant="body" tone="textSecondary" style={{ flex: 1 }}>
            {text}
          </Text>
        </View>
      ))}
    </Stack>
  );
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[\d\s()-]{7,}$/;

/** `mailto:` or `tel:` for a contact line, null for one that is only words (an address). */
export function contactUrl(value: string): string | null {
  if (EMAIL.test(value)) return `mailto:${value}`;
  if (PHONE.test(value)) return `tel:${value.replace(/[^\d+]/g, '')}`;
  return null;
}

function Contact({ label, value }: { label: string; value: string }) {
  const url = contactUrl(value);
  return (
    <View>
      <Text variant="bodySm" tone="textSecondary">
        {label}
      </Text>
      {url === null ? (
        <Text variant="body">{value}</Text>
      ) : (
        <View style={{ alignSelf: 'flex-start' }}>
          <TextLink
            label={value}
            size="lg"
            inline
            accessibilityLabel={`${label}, ${value}`}
            onPress={() => {
              openExternal(url);
            }}
          />
        </View>
      )}
    </View>
  );
}

function Block({ block: b }: { block: LegalBlock }) {
  switch (b.type) {
    case 'p':
      return (
        <Text variant="body" tone="textSecondary">
          {b.text}
        </Text>
      );
    case 'h':
      return (
        <Text variant="headline" accessibilityRole="header">
          {b.text}
        </Text>
      );
    case 'note':
      return (
        <View
          style={{
            gap: space.s2,
            padding: space.s5,
            borderRadius: radius.r4,
            backgroundColor: color.wash,
          }}
        >
          <Text variant="bodyStrong" accessibilityRole="header">
            {b.title}
          </Text>
          <Text variant="bodySm" tone="textSecondary">
            {b.text}
          </Text>
        </View>
      );
    case 'list':
      return <Bullets items={b.items} />;
    case 'groups':
      return (
        <Stack gap="s5">
          {b.items.map((g) => (
            <Stack key={g.title} gap="s2">
              <Text variant="bodyStrong" accessibilityRole="header">
                {g.title}
              </Text>
              {g.text === undefined ? null : (
                <Text variant="body" tone="textSecondary">
                  {g.text}
                </Text>
              )}
              {g.items === undefined ? null : <Bullets items={g.items} />}
            </Stack>
          ))}
        </Stack>
      );
    case 'contact':
      return (
        <Stack gap="s5">
          {b.items.map((c) => (
            <Contact key={c.label} label={c.label} value={c.value} />
          ))}
        </Stack>
      );
  }
}

/** The body of one section of Terms or Privacy. */
export function LegalBlocks({ blocks }: { blocks: readonly LegalBlock[] }) {
  return (
    <Stack gap="s5">
      {/* The order never changes within a document. */}
      {blocks.map((b, i) => (
        <Block key={`${b.type}:${String(i)}`} block={b} />
      ))}
    </Stack>
  );
}
