/** Placeholders in the shape of what is loading, so the page does not jump when data arrives. */
export function Skeleton({ h = 16, w = "100%" }: { h?: number; w?: number | string }) {
  return <span className="skeleton" style={{ height: h, width: w }} aria-hidden />;
}

export function PageSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading" style={{ display: "grid", gap: 16 }}>
      <Skeleton h={34} w="60%" />
      <Skeleton h={76} />
      <Skeleton h={220} />
      <Skeleton h={160} />
    </div>
  );
}
