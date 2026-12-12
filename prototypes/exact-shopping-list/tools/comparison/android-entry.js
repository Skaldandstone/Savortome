import React from 'react';
import { registerRootComponent } from 'expo';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ListScreen } from './modules/list/ListScreen';

function Baseline() {
  return React.createElement(SafeAreaProvider, null, React.createElement(ListScreen));
}
registerRootComponent(Baseline);
