import { StatusBar } from 'expo-status-bar';
import {
  cloneElement,
  isValidElement,
  useContext,
  useState,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
  type RefreshControlProps,
} from 'react-native';
import { SafeAreaInsetsContext, SafeAreaView } from 'react-native-safe-area-context';

import { borderWidth, color, layout, space } from '@/shared/theme';

import { useDensityName } from './DensityProvider';
import { FocusStatusBar } from './FocusStatusBar';
import { Header } from './Header';
import { useInTabs } from './TabScreens';
import { refreshColors } from './refreshColors';
import { useWide } from './useWide';

type Props = {
  children: ReactNode;
  scroll?: boolean;
  header?: ReactNode;
  /** Sticky bottom area (primary action in the thumb zone). */
  footer?: ReactNode;
  bg?: 'canvas' | 'surface';
  refreshControl?: ReactElement<RefreshControlProps>;
  /** `panel`: the tablet two-pane width (960) instead of the form width (640). */
  width?: 'form' | 'panel';
  /** The scroll view, for scrolling to a section (with `scroll`). */
  scrollRef?: Ref<ScrollView>;
  /**
   * The header floats over the content, which starts under the status bar (Airbnb and Luma
   * listing pages: the photo runs to the top edge). The first child supplies its own top space.
   * Once the page has scrolled past `overlayUntil`, a white bar fades in behind the header.
   */
  overlayHeader?: boolean;
  overlayUntil?: number;
  /** Over a dark photo: white clock icons until the bar turns white, then dark ones. */
  overlayStatus?: 'light';
  /** Space between the page's children: `item` (16) or `section` (32, forms; DESIGN_SYSTEM §2). */
  gap?: 'item' | 'section';
};

// About a photo's height: past it the floating buttons would sit on the page's text.
const OVERLAY_UNTIL = 240;
// Where a page title ends before it has been measured: 16 above it plus one 36 pt line.
const TITLE_FOOT = 52;

export function Screen({
  children,
  scroll,
  header,
  footer,
  bg,
  refreshControl,
  width = 'form',
  scrollRef,
  overlayHeader = false,
  overlayUntil = OVERLAY_UNTIL,
  overlayStatus,
  gap = 'item',
}: Props) {
  const [solid, setSolid] = useState(false);
  // A pinned header (Explore's search bar) gets a hairline once content has scrolled under it, so
  // the page doesn't end in a hard cut mid-tile (2026-12-22 screenshots). Borders before shadows (§5).
  const [under, setUnder] = useState(false);
  const pinned = header !== undefined && !overlayHeader && scroll === true;
  const densityName = useDensityName();
  // Top-level customer pages with a `Header` (DESIGN_SYSTEM §3, heading roles): its actions stay
  // in the bar and its large page title scrolls with the content, as large titles do on iOS. Once
  // the title has scrolled away, the bar shows it small. Inner pages (a left button) keep their
  // title in the bar from the start, so they aren't split.
  const [pastTitle, setPastTitle] = useState(false);
  const [titleFoot, setTitleFoot] = useState(TITLE_FOOT);
  const split =
    pinned &&
    densityName === 'customer' &&
    isValidElement(header) &&
    header.type === Header &&
    (header.props as { left?: unknown }).left === undefined;
  const titled = split && (header.props as { title: string }).title !== '';
  const bar = split
    ? cloneElement(header as ReactElement<{ part?: string; compactTitle?: boolean }>, {
        part: 'bar',
        compactTitle: pastTitle,
      })
    : header;
  const title = titled ? (
    <View
      onLayout={(e) => {
        const { y, height } = e.nativeEvent.layout;
        setTitleFoot(y + height);
      }}
      // 24 under the title: the page's own 16 plus these 8.
      style={{ marginBottom: space.s3 }}
    >
      {cloneElement(header as ReactElement<{ part?: string }>, { part: 'title' })}
    </View>
  ) : null;
  // Context, not the hook: the hook throws without a provider, which bare unit renders lack.
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 0, bottom: 0 };
  // DESIGN_SYSTEM §2: 16 pt side gutters on phones, 24 on tablets.
  const gutter = useWide() ? layout.tabletGutter : layout.phoneGutter;
  // Customers get white pages (Expedia, Airbnb: cards sit on white with a hairline); staff tools
  // keep the grey canvas that separates dense panels.
  const page = bg ?? (densityName === 'customer' ? 'surface' : 'canvas');
  const refresh =
    refreshControl === undefined
      ? undefined
      : cloneElement(refreshControl, {
          tintColor: refreshControl.props.tintColor ?? refreshColors.tintColor,
          colors: refreshControl.props.colors ?? refreshColors.colors,
          progressBackgroundColor:
            refreshControl.props.progressBackgroundColor ?? refreshColors.progressBackgroundColor,
        });
  const body = {
    paddingHorizontal: gutter,
    paddingTop: overlayHeader ? 0 : space.s5,
    paddingBottom: space.s5,
    gap: gap === 'section' ? space.s8 : space.s5,
    width: '100%' as const,
    maxWidth: width === 'panel' ? layout.panelMaxWidth : layout.formMaxWidth,
    alignSelf: 'center' as const,
  };
  const top = overlayHeader ? [] : (['top'] as const);
  // On a tab the bar below already covers the bottom safe area.
  const inTabs = useInTabs();
  const bottom = footer !== undefined || inTabs ? [] : (['bottom'] as const);
  return (
    <SafeAreaView edges={[...top, ...bottom]} style={{ flex: 1, backgroundColor: color[page] }}>
      {header !== undefined && !overlayHeader ? (
        <View
          style={{
            paddingHorizontal: gutter,
            borderBottomWidth: borderWidth.hairline,
            borderBottomColor: pinned && under ? color.border : 'transparent',
          }}
        >
          {bar}
        </View>
      ) : null}
      {/* The footer (the page's primary action) must stay above the keyboard, as in Sheet: iOS
          pads. Android is left to the window (as before); whether it still resizes under SDK 57's
          edge-to-edge is unchecked on a device. */}
      <KeyboardAvoidingView
        testID="screen-keyboard"
        behavior={Platform.OS === 'ios' && footer !== undefined ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        {scroll ? (
          <ScrollView
            testID="screen-scroll"
            ref={scrollRef}
            contentContainerStyle={body}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            // With a footer the keyboard view below lifts the page; adjusting the insets as well
            // would lift it twice.
            automaticallyAdjustKeyboardInsets={footer === undefined}
            refreshControl={refresh}
            {...(overlayHeader
              ? {
                  scrollEventThrottle: 32,
                  onScroll: (e: { nativeEvent: { contentOffset: { y: number } } }) => {
                    const past = e.nativeEvent.contentOffset.y > overlayUntil;
                    if (past !== solid) setSolid(past);
                  },
                }
              : pinned
                ? {
                    scrollEventThrottle: 32,
                    onScroll: (e: { nativeEvent: { contentOffset: { y: number } } }) => {
                      const y = e.nativeEvent.contentOffset.y;
                      const scrolled = y > 0;
                      if (scrolled !== under) setUnder(scrolled);
                      const past = titled && y > titleFoot;
                      if (past !== pastTitle) setPastTitle(past);
                    },
                  }
                : {})}
          >
            {title}
            {children}
          </ScrollView>
        ) : (
          <View style={[{ flex: 1 }, body]}>{children}</View>
        )}
        {footer !== undefined ? (
          <View
            style={{
              paddingHorizontal: gutter,
              paddingTop: space.s3,
              paddingBottom: Math.max(insets.bottom, space.s5),
              gap: space.s3,
            }}
          >
            {footer}
          </View>
        ) : null}
      </KeyboardAvoidingView>
      {/* A photo page with no floating header: past the photo, the clock gets a white strip and dark
          icons, or it would be white on white with the page's text running under it. */}
      {header === undefined && overlayHeader && solid ? (
        <View
          testID="screen-status-strip"
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: insets.top,
            backgroundColor: color.surface,
          }}
        >
          <FocusStatusBar style="dark" />
        </View>
      ) : null}
      {header !== undefined && overlayHeader ? (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            paddingTop: insets.top + space.s2,
            paddingBottom: space.s2,
            paddingHorizontal: gutter,
            backgroundColor: solid ? color.surface : 'transparent',
            borderBottomWidth: solid ? borderWidth.hairline : 0,
            borderBottomColor: color.border,
          }}
        >
          {overlayStatus !== undefined ? (
            <FocusStatusBar style={solid ? 'dark' : overlayStatus} />
          ) : solid ? (
            <StatusBar style="dark" />
          ) : null}
          {header}
        </View>
      ) : null}
    </SafeAreaView>
  );
}
