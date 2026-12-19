import { brandColors, dimension, font, radius } from '../../theme/tokens';
import React from 'react';
import { Text, View } from 'react-native';

// Small outline icons drawn with Views so no icon/SVG library is required.
export const MenuIcon = ({ color = '#fff' }: { color?: string }) => (
  <View style={{ gap: 4.5 }}>
    {[0, 1, 2].map(i => <View key={i} style={{ width: dimension(20), height: 2.5, borderRadius: radius(2), backgroundColor: color }} />)}
  </View>
);

export const BookmarkIcon = ({ color = brandColors.pale }: { color?: string }) => (
  <View style={{ width: dimension(14), height: dimension(18) }}>
    <View style={{ width: dimension(14), height: dimension(18), borderWidth: 2, borderBottomWidth: 0, borderColor: color, borderTopLeftRadius: radius(3), borderTopRightRadius: radius(3) }} />
    <View style={{ position: 'absolute', left: 3.5, top: 14.5, width: dimension(7), height: dimension(7), borderTopWidth: 2, borderLeftWidth: 2, borderColor: color, transform: [{ rotate: '45deg' }] }} />
  </View>
);

export const ShieldCheckIcon = ({ color = '#fff' }: { color?: string }) => (
  <View style={{ width: dimension(18), height: dimension(20), alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ position: 'absolute', width: dimension(18), height: dimension(20), borderWidth: 2, borderColor: color, borderTopLeftRadius: radius(4), borderTopRightRadius: radius(4), borderBottomLeftRadius: radius(9), borderBottomRightRadius: radius(9) }} />
    <Text style={{ color, fontSize: font(11), fontWeight: '900', marginTop: -1 }}>✓</Text>
  </View>
);
