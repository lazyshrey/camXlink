import React from 'react';
import { StyleSheet, View, Text } from 'react-native';

interface BatteryBadgeProps {
  batteryLevel: number | null;
}

export default function BatteryBadge({ batteryLevel }: BatteryBadgeProps) {
  if (batteryLevel === null) return null;
  const color = batteryLevel > 50 ? '#22c55e' : batteryLevel > 20 ? '#f59e0b' : '#ef4444';
  return (
    <View style={styles.batteryBadge}>
      <Text style={[styles.batteryText, { color }]}>⚡ {batteryLevel}%</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  batteryBadge: {
    backgroundColor: '#111111',
    borderWidth: 1,
    borderColor: '#1f1f1f',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  batteryText: {
    fontSize: 11,
    fontWeight: '600',
  },
});
