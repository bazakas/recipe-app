import { useRouter } from "expo-router";
import { useEffect } from "react";

const listeners = new Set<() => void>();

/** Goes back to the list of books, leaving any search there. */
export function useGoHome(): () => void {
  const router = useRouter();
  return () => {
    listeners.forEach((notify) => notify());
    router.dismissTo("/");
  };
}

/**
 * Runs `reset` when someone goes home. The home screen stays open underneath
 * the others, so it would otherwise still show their last search.
 */
export function useOnGoHome(reset: () => void): void {
  useEffect(() => {
    listeners.add(reset);
    return () => {
      listeners.delete(reset);
    };
  }, [reset]);
}
