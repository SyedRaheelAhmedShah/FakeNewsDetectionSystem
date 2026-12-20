import React from 'react';
import { Appearance, Pressable, Text, View } from 'react-native';
import { TriangleAlert } from 'lucide-react-native';
import { dark, light } from '../../theme';
import { space, tokens, typeScale } from '../../theme/tokens';

/**
 * Last-resort crash screen. A class component (React requirement), so it reads
 * the system colour scheme directly instead of the theme hook; the user's
 * in-app theme override may differ here, which is acceptable for a crash page.
 * It never shows raw error details to the user.
 */
export default class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    // Keep a console trace for development; nothing is sent anywhere.
    console.warn('ErrorBoundary caught:', error?.message);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const c = Appearance.getColorScheme() === 'dark' ? dark : light;
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          gap: space(12),
          padding: space(24),
          backgroundColor: c.bg,
        }}>
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: 32,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: c.dangerSoft,
          }}>
          <TriangleAlert color={c.bad} size={30} />
        </View>
        <Text
          accessibilityRole="header"
          style={{ ...typeScale.h2, color: c.text, textAlign: 'center' }}>
          Something went wrong
        </Text>
        <Text style={{ ...typeScale.body, color: c.muted, textAlign: 'center' }}>
          The app hit an unexpected error. Your saved reports are still on this device.
        </Text>
        <Pressable
          onPress={() => this.setState({ failed: false })}
          accessibilityRole="button"
          accessibilityLabel="Retry"
          style={({ pressed }) => ({
            minHeight: tokens.touch,
            minWidth: 160,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space(20),
            borderRadius: tokens.radius.md,
            backgroundColor: c.pri,
            opacity: pressed ? tokens.opacity.pressed : 1,
          })}>
          <Text style={{ ...typeScale.button, color: c.onPrimary }}>Retry</Text>
        </Pressable>
      </View>
    );
  }
}
