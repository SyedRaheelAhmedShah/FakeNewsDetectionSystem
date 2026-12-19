import { createNavigationContainerRef } from '@react-navigation/native';
import type { RootParamList } from './types';

/** Lets non-component code (interceptors, push handlers) navigate safely. */
export const navigationRef = createNavigationContainerRef<RootParamList>();

export function navigate<K extends keyof RootParamList>(
  name: K,
  params?: RootParamList[K],
): void {
  if (!navigationRef.isReady()) return;
  (navigationRef.navigate as (screen: string, params?: object) => void)(
    name,
    params as object | undefined,
  );
}
