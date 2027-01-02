import { Skeleton } from '../ui/Skeleton';

export function SubmissionSkeleton() {
  return (
    <div className="flex min-h-[calc(100dvh-3.5rem)] flex-col" role="status" aria-live="polite">
      <span className="sr-only">Loading submission packet, documents, preparation report, and checks</span>

      <div className="file-content flex flex-1 flex-col gap-4" aria-hidden="true">
        <div>
          <div className="flex items-center justify-between">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-3 w-28" />
          </div>
          <Skeleton className="mt-4 h-8 w-72 max-w-full" />
          <Skeleton className="mt-2.5 h-3 w-80 max-w-full" />
        </div>

        <div className="panel px-5 py-5 sm:px-6">
          <div className="flex items-baseline justify-between">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-6 w-20" />
          </div>
          <Skeleton className="mt-3.5 h-3.5 w-full" />
          <Skeleton className="mt-2 h-3.5 w-11/12" />
          <Skeleton className="mt-2 h-3.5 w-2/3" />
          <Skeleton className="mt-3.5 h-3.5 w-40" />
        </div>

        <div className="grid grid-cols-1 gap-4 min-[1100px]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          {[0, 1].map((column) => (
            <div key={column} className="panel px-5 py-5 sm:px-6">
              <div className="flex items-baseline justify-between">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-3 w-16" />
              </div>
              {[0, 1, 2, 3, 4].map((row) => (
                <div key={row} className="mt-3">
                  <Skeleton className="h-3.5 w-40 max-w-full" />
                  <Skeleton className="mt-1.5 h-3 w-56 max-w-full" />
                </div>
              ))}
            </div>
          ))}
        </div>

        <div>
          <div className="inline-flex gap-1 rounded-full border border-line bg-panel p-1">
            {[0, 1, 2, 3, 4, 5].map((tab) => (
              <Skeleton key={tab} className="h-8 w-16 rounded-full" />
            ))}
          </div>
          <div className="panel mt-4 px-5 py-6 sm:px-6">
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="mt-2 h-3.5 w-10/12" />
            <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
              {[0, 1, 2, 3, 4, 5].map((cell) => (
                <div key={cell}>
                  <Skeleton className="h-3 w-16" />
                  <Skeleton className="mt-2 h-4 w-24" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="file-dock" aria-hidden="true">
        <div className="file-dock-inner">
          <div>
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-1.5 h-4 w-32" />
          </div>
          <Skeleton className="h-10 w-36 rounded-full" />
        </div>
      </div>
    </div>
  );
}
