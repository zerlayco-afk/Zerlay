// Shown while the server prepares the Planet Store.
export default function Loading() {
  return (
    <div className="grid min-h-[50dvh] place-items-center text-center" role="status">
      <div>
        <span className="mx-auto block size-10 animate-[spin-slow_2.4s_linear_infinite] rounded-full border-2 border-[#ee8f4a]/30 border-t-[#ee8f4a]" aria-hidden="true" />
        <p className="mt-4 text-[14px] text-fg-2">Charting the planets… · Прокладываем курс… · Planetlər axtarılır…</p>
      </div>
    </div>
  );
}
