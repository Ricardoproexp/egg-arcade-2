import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { DEFAULT_SHOP_PRICING, sanitizeShopPricing, type ShopPricing } from "./coin-pricing";

/** Row key in public.app_settings that stores the shop pricing JSON. */
export const SHOP_PRICING_SETTING_KEY = "shop_pricing";
/** Local cache so the shop renders instantly and works offline. */
export const SHOP_PRICING_CACHE_KEY = "egg-shop-pricing-v1";

export function readCachedShopPricing(): ShopPricing {
  try {
    const raw = localStorage.getItem(SHOP_PRICING_CACHE_KEY);
    return sanitizeShopPricing(JSON.parse(raw ?? "null")) ?? DEFAULT_SHOP_PRICING;
  } catch {
    return DEFAULT_SHOP_PRICING;
  }
}

export function cacheShopPricing(pricing: ShopPricing | null): void {
  try {
    if (pricing) localStorage.setItem(SHOP_PRICING_CACHE_KEY, JSON.stringify(pricing));
    else localStorage.removeItem(SHOP_PRICING_CACHE_KEY);
  } catch {
    /* cache is best-effort */
  }
}

/** `undefined` means the request failed (keep cache); `null` means no pricing is configured. */
export async function fetchShopPricing(): Promise<ShopPricing | null | undefined> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", SHOP_PRICING_SETTING_KEY)
    .maybeSingle();
  if (error) return undefined;
  if (!data) return null;
  return sanitizeShopPricing((data as { value?: unknown }).value);
}

/** Reads the shop pricing configured from the admin panel, with a local fallback. */
export function useShopPricing(): ShopPricing {
  const [pricing, setPricing] = useState<ShopPricing>(readCachedShopPricing);
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const remote = await fetchShopPricing();
      if (cancelled || remote === undefined) return;
      const next = remote ?? DEFAULT_SHOP_PRICING;
      cacheShopPricing(remote);
      setPricing(next);
    };
    void load();
    const sync = (event: StorageEvent) => {
      if (event.key === SHOP_PRICING_CACHE_KEY) setPricing(readCachedShopPricing());
    };
    window.addEventListener("storage", sync);
    return () => {
      cancelled = true;
      window.removeEventListener("storage", sync);
    };
  }, []);
  return pricing;
}
