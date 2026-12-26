import { Component, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

// Catches render-time errors so a bug in one screen shows a readable message instead of the
// whole app closing. Global JS errors (thrown outside render, e.g. in an event handler) don't
// go through this — those are caught separately via ErrorUtils in _layout.tsx.
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: { componentStack?: string | null }) {
    console.error('Render error caught by ErrorBoundary', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      const { error } = this.state;
      return (
        <View style={styles.container}>
          <ScrollView contentContainerStyle={styles.scroll}>
            <ThemedText type="subtitle">Se produjo un error</ThemedText>
            <ThemedText type="smallBold" style={styles.message}>
              {error.name}: {error.message}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.stack}>
              {(error.stack ?? '').slice(0, 1500)}
            </ThemedText>
          </ScrollView>
          <Pressable onPress={() => this.setState({ error: null })} style={styles.button}>
            <ThemedText type="smallBold" themeColor="background">
              Reintentar
            </ThemedText>
          </Pressable>
        </View>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
    padding: 24,
    paddingTop: 64,
  },
  scroll: {
    gap: 12,
  },
  message: {
    marginTop: 8,
  },
  stack: {
    lineHeight: 16,
  },
  button: {
    marginTop: 16,
    backgroundColor: '#FF6A33',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
});
