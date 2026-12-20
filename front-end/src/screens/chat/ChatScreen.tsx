/**
 * Chat tab + Result discussion route now render Discuss v2
 * (AI Chat | Nearby). Kept as a thin wrapper so existing navigation
 * (TabNavigator 'Chat', RootNavigator 'ResultChat', deep links) is unchanged.
 */
import React from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootParamList } from '../../navigation/types';
import DiscussScreen from '../discuss/DiscussScreen';

export default function ChatScreen() {
  return <DiscussScreen />;
}

export function ResultChatScreen({
  route,
}: NativeStackScreenProps<RootParamList, 'ResultChat'>) {
  return <DiscussScreen resultId={route.params.resultId} />;
}
