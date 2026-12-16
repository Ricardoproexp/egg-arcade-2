import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { UserSearch } from "./user-search";

type SearchState = {
  draft: string;
  setDraft: (value: string) => void;
  openProfile: (user: string | undefined) => Promise<void>;
};

const SearchContext = createContext<SearchState | null>(null);

function useSearchState() {
  const value = useContext(SearchContext);
  if (!value) throw new Error("Search components must be rendered inside SearchProvider");
  return value;
}

/**
 * Holds the search draft above both the header input and the results list without living in the
 * arcade shell itself, so typing re-renders only the search controls instead of the whole page.
 */
export function SearchProvider({ path, children }: { path: string; children: ReactNode }) {
  const navigate = useNavigate();
  const userQuery = useRouterState({
    select: (s) => (s.location.search as { q?: string }).q ?? "",
  });
  const [draft, setDraftState] = useState(userQuery);
  useEffect(() => {
    setDraftState(userQuery);
  }, [userQuery, path]);
  useEffect(() => {
    if (path !== "/pesquisar" || draft === userQuery) return;
    const timer = setTimeout(() => {
      void navigate({
        to: "/pesquisar",
        search: { q: draft },
        replace: true,
        resetScroll: false,
      });
    }, 200);
    return () => clearTimeout(timer);
  }, [draft, userQuery, path, navigate]);
  const value = useMemo<SearchState>(
    () => ({
      draft,
      setDraft: (next) => setDraftState(next.slice(0, 100)),
      openProfile: async (user) => {
        await navigate({
          to: "/pesquisar",
          search: { q: draft },
          replace: true,
          resetScroll: false,
        });
        await navigate({ to: "/perfil", search: { user } });
      },
    }),
    [draft, navigate],
  );
  return <SearchContext.Provider value={value}>{children}</SearchContext.Provider>;
}

export function SearchBox({ path }: { path: string }) {
  const navigate = useNavigate();
  const { draft, setDraft } = useSearchState();
  return (
    <div className="searchbox header-search" role="search">
      <Search />
      <input
        type="search"
        autoFocus={path === "/pesquisar"}
        aria-label="Pesquisar utilizadores"
        placeholder="Pesquisar"
        value={path === "/pesquisar" ? draft : ""}
        onFocus={() => {
          if (path !== "/pesquisar") void navigate({ to: "/pesquisar", search: { q: "" } });
        }}
        onChange={(e) => setDraft(e.target.value)}
      />
      {path === "/pesquisar" && draft && (
        <Button
          size="icon"
          variant="ghost"
          aria-label="Limpar pesquisa"
          onClick={() => setDraft("")}
        >
          ×
        </Button>
      )}
    </div>
  );
}

export function SearchResults() {
  const { draft, openProfile } = useSearchState();
  return <UserSearch query={draft} onOpenProfile={openProfile} />;
}
