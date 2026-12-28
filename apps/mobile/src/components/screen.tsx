import type { ReactNode, Ref } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { tokens } from '../theme/tokens';

const TAB_SCREEN_EDGES = ['top', 'left', 'right'] as const;
const END_INSET = { bottom: tokens.space.xxl };

type ScreenProps = {
  children: ReactNode;
  centered?: boolean;
  inTabs?: boolean;
  /** The content is at least as tall as the screen, so a child with `flexGrow` takes the space that is left. */
  fill?: boolean;
  /** Pinned to the bottom above the content, whatever is scrolled (a short-lived result line). */
  overlay?: ReactNode;
  /** Stays under the scrolling content and above the keyboard (the chat's input, a page's main button). */
  footer?: ReactNode;
  /** Scrolling closes the keyboard, for a page that is searched and then read. */
  scrollHidesKeyboard?: boolean;
  scrollRef?: Ref<ScrollViewInstance>;
};

/**
 * Full-screen container: safe area, keyboard avoidance and scrolling for form screens.
 * `inTabs`: the tab bar already covers the bottom inset, so leave it out.
 */
export function Screen({
  children,
  centered = false,
  inTabs = false,
  fill = false,
  overlay,
  footer,
  scrollHidesKeyboard = false,
  scrollRef,
}: ScreenProps) {
  // When the keyboard opens, iOS scrolls just far enough to show the caret, and the footer cuts the field in half.
  // It keeps the caret clear of the inset too, so the space at the end of the page is an inset here, not padding.
  const endInset = Platform.OS === 'ios' && Boolean(footer) && !fill;
  return (
    <SafeAreaView style={styles.safe} edges={inTabs ? TAB_SCREEN_EDGES : undefined}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scrollRef}
          indicatorStyle="white"
          // A page that fits does not move while something on it is dragged.
          alwaysBounceVertical={!fill}
          contentInset={endInset ? END_INSET : undefined}
          contentContainerStyle={[styles.content, centered && styles.centered, endInset && styles.contentInset]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={scrollHidesKeyboard ? 'on-drag' : 'none'}
        >
          <View style={[styles.column, fill && styles.fill]}>{children}</View>
        </ScrollView>
        {footer ? (
          <View style={styles.footer}>
            <View style={[styles.column, styles.group]}>{footer}</View>
          </View>
        ) : null}
        {overlay ? (
          // Taps go through to what is under it.
          <View pointerEvents="none" style={styles.overlay}>
            <View style={styles.column}>{overlay}</View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Parts of a page that belong together (the four meals, a note and its button): closer than the rest of the page. */
export function Group({ children }: { children: ReactNode }) {
  return <View style={styles.group}>{children}</View>;
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: tokens.color.background,
  },
  flex: {
    flex: 1,
  },
  // One page margin for every screen, so titles, cards and buttons share a left edge.
  content: {
    flexGrow: 1,
    paddingHorizontal: tokens.space.lg,
    paddingTop: tokens.space.lg,
    paddingBottom: tokens.space.xxl,
  },
  centered: {
    justifyContent: 'center',
  },
  // As tall as what is on it: filling the screen as well as the inset would make a short page scroll.
  contentInset: {
    flexGrow: 0,
    paddingBottom: 0,
  },
  column: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    gap: tokens.gap.section,
  },
  group: {
    gap: tokens.gap.group,
  },
  fill: {
    flexGrow: 1,
  },
  footer: {
    paddingHorizontal: tokens.space.lg,
    paddingVertical: tokens.space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: tokens.color.cardBorder,
  },
  overlay: {
    position: 'absolute',
    left: tokens.space.lg,
    right: tokens.space.lg,
    bottom: tokens.space.lg,
  },
});
