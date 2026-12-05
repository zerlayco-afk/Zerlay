// Shown while the server prepares the galaxy page (for example during a cold start on the host).
export default function Loading() {
  return (
    <div className="grid min-h-[50dvh] place-items-center text-center" role="status">
      <div>
        <span className="mx-auto block size-10 animate-[spin-slow_2.4s_linear_infinite] rounded-full border-2 border-violet/30 border-t-violet" aria-hidden="true" />
        <p className="mt-4 text-[14px] text-fg-2">Waking up your galaxy… · Галактика просыпается… · Qalaktika oyanır…</p>
      </div>
    </div>
  );
}
