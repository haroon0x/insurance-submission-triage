import { useContext } from 'react';
import { DemoStoreContext, type DemoStoreValue } from './demoStoreContext';

export function useDemoStore(): DemoStoreValue {
  const context = useContext(DemoStoreContext);
  if (!context) {
    throw new Error('useDemoStore must be used inside DemoStoreProvider');
  }
  return context;
}
