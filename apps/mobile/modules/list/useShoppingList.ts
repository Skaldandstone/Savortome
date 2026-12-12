import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CartHandoff,
  CartProvider,
  CartProviderId,
  ShoppingListView,
} from "@seconds/core/format";
import { api } from "@/lib/client";

export interface ListController {
  list: ShoppingListView | null;
  providers: CartProvider[];
  loading: boolean;
  busy: boolean;
  error: string | null;
  handoff: CartHandoff | null;
  toggle: (itemId: string, checked: boolean) => Promise<void>;
  remove: (itemId: string) => Promise<void>;
  clear: () => Promise<void>;
  sendToCart: (provider: CartProviderId) => Promise<CartHandoff | null>;
}

type PendingToggle = { itemId: string; checked: boolean };

/** Keep the server snapshot intact until a write is acknowledged. */
export function useShoppingList(): ListController {
  const [confirmed, setConfirmed] = useState<ShoppingListView | null>(null);
  const [pendingToggle, setPendingToggle] = useState<PendingToggle | null>(null);
  const inFlight = useRef(false);
  const [providers, setProviders] = useState<CartProvider[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [handoff, setHandoff] = useState<CartHandoff | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [nextList, nextProviders] = await Promise.all([api.getList(), api.cartProviders()]);
        if (cancelled) return;
        setConfirmed(nextList);
        setProviders(nextProviders);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Couldn't load your list.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const run = useCallback(async (write: () => Promise<ShoppingListView>, change: PendingToggle | null = null) => {
    // A second tap can arrive before React disables the controls.
    if (inFlight.current) return;
    inFlight.current = true;
    setPendingToggle(change);
    setBusy(true);
    setError(null);
    try {
      setConfirmed(await write());
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't save.");
    } finally {
      inFlight.current = false;
      setPendingToggle(null);
      setBusy(false);
    }
  }, []);

  const toggle = useCallback(
    (itemId: string, checked: boolean) =>
      run(() => api.setListItemChecked(itemId, checked), { itemId, checked }),
    [run],
  );

  const sendToCart = useCallback(async (provider: CartProviderId) => {
    if (inFlight.current) return null;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await api.sendToCart(provider);
      setHandoff(result);
      return result;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't send that list.");
      return null;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, []);

  let list = confirmed;
  if (confirmed && pendingToggle) {
    const { itemId, checked } = pendingToggle;
    const items = confirmed.items.map((item) => item.id === itemId ? { ...item, checked } : item);
    list = { ...confirmed, items, checkedCount: items.filter((item) => item.checked).length };
  }

  return {
    list,
    providers,
    loading,
    busy,
    error,
    handoff,
    toggle,
    remove: (itemId) => run(() => api.removeListItem(itemId)),
    clear: () => run(() => api.clearList()),
    sendToCart,
  };
}
