/** Stand-in shown the moment a link is tapped, while the page loads. */
export function PageLoading() {
  return (
    <>
      <div className="border-b border-line bg-surface">
        <div className="mx-auto flex h-14 max-w-5xl items-center px-4">
          <span className="font-title text-lg font-semibold">Recipe&nbsp;Box</span>
        </div>
      </div>
      <div role="status" className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        <span className="sr-only">Loading…</span>
        <div aria-hidden className="motion-safe:animate-pulse">
          <div className="h-9 w-56 max-w-full rounded-lg bg-surface-2" />
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-56 rounded-2xl border border-line bg-surface" />
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
