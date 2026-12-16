import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { checkAdminRole, type AdminRole } from "../admin/admin-service";

export type AdminAccessState = {
  ready: boolean;
  role: AdminRole | null;
  userId: string | null;
  email: string | null;
};

/** Resolves whether the signed-in Supabase account can open the admin panel. */
export function useAdminAccess(): AdminAccessState {
  const [state, setState] = useState<AdminAccessState>({
    ready: !supabase,
    role: null,
    userId: null,
    email: null,
  });
  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    const resolve = async (userId: string | null, email: string | null) => {
      const role = userId ? await checkAdminRole(userId) : null;
      if (!cancelled) setState({ ready: true, role, userId, email });
    };
    void supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      const user = data.session?.user;
      void resolve(user?.id ?? null, user?.email ?? null);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (cancelled) return;
      const user = session?.user;
      void resolve(user?.id ?? null, user?.email ?? null);
    });
    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, []);
  return state;
}
