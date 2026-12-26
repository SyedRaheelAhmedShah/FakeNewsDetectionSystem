import React, { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { getHealth } from '../../services/backend';
import {
  SERVER_BUSY_MS,
  SERVER_STATUS_COLORS,
  SERVER_STATUS_MESSAGES,
  serverStatusFromCheck,
  type ServerStatus,
} from '../../services/serverStatus';

/**
 * Small circular server status button for the Home top bar (Guest/User).
 * Checks the existing /health endpoint on open, then every 30 seconds.
 * Yellow while a check takes longer than SERVER_BUSY_MS or the server
 * answers slowly. Tap shows a brief message. No technical details.
 */
export function ServerStatusDot() {
  const [status, setStatus] = useState<ServerStatus>('busy');
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;

    const check = async () => {
      const started = Date.now();
      // If the check is still running after the busy limit, show yellow.
      const busyTimer = setTimeout(() => {
        if (alive.current) setStatus('busy');
      }, SERVER_BUSY_MS);
      try {
        await getHealth({ timeoutMs: 5000 });
        if (alive.current) {
          setStatus(serverStatusFromCheck({ ok: true, ms: Date.now() - started }));
        }
      } catch {
        if (alive.current) setStatus(serverStatusFromCheck({ ok: false }));
      } finally {
        clearTimeout(busyTimer);
      }
    };

    void check();
    const timer = setInterval(() => void check(), 30000);
    return () => {
      alive.current = false;
      clearInterval(timer);
    };
  }, []);

  return (
    <Pressable
      testID="server-status-dot"
      accessibilityRole="button"
      accessibilityLabel={`Server status: ${status}`}
      hitSlop={8}
      onPress={() => Alert.alert('Server', SERVER_STATUS_MESSAGES[status])}
      style={({ pressed }) => ({
        width: 40,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.7 : 1,
      })}>
      <View
        style={{
          width: 15,
          height: 15,
          borderRadius: 8,
          backgroundColor: SERVER_STATUS_COLORS[status],
          borderWidth: 2,
          borderColor: '#FFFFFF',
        }}
      />
    </Pressable>
  );
}
