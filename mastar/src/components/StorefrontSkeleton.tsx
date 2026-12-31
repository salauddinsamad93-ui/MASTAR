/**
 * Strictly neutral loading skeleton displayed ONLY when no cached store theme
 * exists in localStorage yet—prevents color flash before Supabase resolves.
 */
export default function StorefrontSkeleton() {
  return (
    <div
      aria-label="Loading storefront"
      className="min-h-screen w-full bg-canvas flex flex-col"
    >
      {/* Header Placeholder */}
      <div className="bg-surface border-b border-subtle h-16 px-3 sm:px-5 flex items-center">
        <div className="max-w-7xl mx-auto w-full flex items-center gap-4">
          <div className="h-7 w-24 sm:w-32 rounded-lg bg-surface-muted animate-pulse shrink-0" />
          <div className="flex-1 h-10 rounded-full bg-surface-muted border border-subtle animate-pulse" />
          <div className="hidden md:flex items-center gap-2 shrink-0">
            <div className="w-16 h-9 rounded-full bg-surface-muted animate-pulse" />
            <div className="w-16 h-9 rounded-full bg-surface-muted animate-pulse" />
            <div className="w-16 h-9 rounded-full bg-surface-muted animate-pulse" />
          </div>
        </div>
      </div>

      {/* Category Strip */}
      <div className="bg-surface border-b border-subtle py-2.5 px-3 sm:px-5">
        <div className="max-w-7xl mx-auto flex items-center gap-2 overflow-hidden">
          {Array.from({ length: 7 }).map((_, idx) => (
            <div
              key={idx}
              className="h-8 w-20 sm:w-24 rounded-full bg-surface-muted animate-pulse shrink-0"
            />
          ))}
        </div>
      </div>

      {/* Body Grid */}
      <div className="max-w-7xl mx-auto w-full px-3 sm:px-5 pt-4 pb-20 space-y-5">
        <div className="h-[190px] sm:h-[280px] md:h-[340px] rounded-2xl bg-surface-muted animate-pulse" />

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-12 rounded-xl bg-surface border border-subtle animate-pulse"
            />
          ))}
        </div>

        <div className="bg-surface rounded-2xl border border-subtle p-4 sm:p-5 space-y-4">
          <div className="h-5 w-36 rounded-md bg-surface-muted animate-pulse" />
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
            {Array.from({ length: 10 }).map((_, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-subtle bg-surface overflow-hidden"
              >
                <div className="aspect-[4/3] bg-surface-muted animate-pulse" />
                <div className="p-3 space-y-2.5">
                  <div className="h-3.5 w-4/5 rounded bg-surface-muted animate-pulse" />
                  <div className="h-4 w-1/2 rounded bg-surface-muted animate-pulse" />
                  <div className="h-7 w-full rounded-full bg-surface-muted animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
