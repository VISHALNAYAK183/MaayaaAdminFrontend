import { useCallback, useEffect, useRef, useState } from "react";
import { getTopBar, saveTopBar, type TopBarIcon, type TopBarLine } from "../../api/topBarApi";
import { serverMessage } from "../../api/client";
import { PageHeader, StatusBanner, inputCls, type Status } from "../../components/admin";
import { useReadOnly } from "../../hooks/useReadOnly";

/** The same limits the server checks. */
const MOST_LINES = 6;
const LONGEST_LINE = 60;

const ICONS: { value: TopBarIcon; label: string }[] = [
  { value: "OFFER", label: "Offer tag" },
  { value: "DELIVERY", label: "Delivery van" },
  { value: "RETURNS", label: "Returns" },
  { value: "SECURE", label: "Secure payment" },
];

/** What the shop shows while nothing is saved. Keep in step with the storefront's Header. */
const STANDARD: TopBarLine[] = [
  { icon: "OFFER", text: "USE WELCOME5 FOR 5% OFF, UP TO ₹50" },
  { icon: "DELIVERY", text: "FREE SHIPPING ON ALL ORDERS" },
  { icon: "RETURNS", text: "EASY 7-DAY RETURNS ON ALL ORDERS" },
  { icon: "SECURE", text: "100% SECURE PAYMENT" },
];

type Row = TopBarLine & { key: number };

const smallBtn =
  "rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 shell-press";

export default function TopBar() {
  const readOnly = useReadOnly();
  const [saved, setSaved] = useState<TopBarLine[] | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<Status>(null);
  const [saving, setSaving] = useState(false);
  const nextKey = useRef(0);

  const show = useCallback((lines: TopBarLine[]) => {
    setSaved(lines);
    setRows((lines.length ? lines : STANDARD).map((line) => ({ ...line, key: nextKey.current++ })));
  }, []);

  const load = useCallback(() => {
    setError(null);
    getTopBar()
      .then((res) => show(res.data))
      .catch((err) => setError(serverMessage(err, "The top bar could not be loaded.")));
  }, [show]);

  useEffect(load, [load]);

  const lines: TopBarLine[] = rows.map(({ icon, text }) => ({ icon, text: text.trim() }));
  const complete = lines.length > 0 && lines.every((line) => line.text !== "");
  const changed = saved !== null && JSON.stringify(lines) !== JSON.stringify(saved.length ? saved : STANDARD);

  const patch = (key: number, change: Partial<TopBarLine>) =>
    setRows((all) => all.map((row) => (row.key === key ? { ...row, ...change } : row)));

  const move = (from: number, to: number) =>
    setRows((all) => {
      const next = [...all];
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    });

  const send = async (next: TopBarLine[], done: string) => {
    setSaving(true);
    setError(null);
    try {
      show((await saveTopBar(next)).data);
      setBanner({ type: "success", msg: done });
    } catch (err) {
      setError(serverMessage(err, "That was not saved. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader title="Top bar" subtitle="The lines that take turns at the very top of the shop" />
      <StatusBanner status={banner} onClose={() => setBanner(null)} />

      {error && (
        <div role="alert" className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          {saved === null && (
            <button type="button" onClick={load} className="font-semibold underline">Try again</button>
          )}
        </div>
      )}

      {saved === null ? (
        !error && <p className="text-sm text-gray-500">Loading…</p>
      ) : (
        <form
          className="shell-panel overflow-hidden"
          onSubmit={(e) => {
            e.preventDefault();
            if (!readOnly && complete && changed && !saving) send(lines, "Saved. Visitors see it the next time they open the shop.");
          }}
        >
          <p className="border-b border-gray-100 px-5 py-4 text-sm text-gray-600">
            {saved.length === 0 && "Nothing has been saved yet, so the shop shows these standard lines. "}
            Every line is a promise. Name only a coupon that works today, and take the line out when the offer ends.
          </p>

          <ol className="divide-y divide-gray-100">
            {rows.map((row, i) => (
              <li key={row.key} className="flex flex-wrap items-center gap-3 px-5 py-4">
                <span className="w-5 text-sm font-semibold text-gray-400 shell-num">{i + 1}</span>
                <select
                  aria-label={`Icon for line ${i + 1}`}
                  value={row.icon}
                  disabled={readOnly || saving}
                  onChange={(e) => patch(row.key, { icon: e.target.value as TopBarIcon })}
                  className={`${inputCls} !w-40 disabled:bg-gray-50 disabled:text-gray-600`}
                >
                  {ICONS.map((icon) => <option key={icon.value} value={icon.value}>{icon.label}</option>)}
                </select>
                <div className="min-w-[14rem] flex-1">
                  <input
                    aria-label={`Text for line ${i + 1}`}
                    value={row.text}
                    maxLength={LONGEST_LINE}
                    required
                    disabled={readOnly || saving}
                    onChange={(e) => patch(row.key, { text: e.target.value })}
                    className={`${inputCls} disabled:bg-gray-50 disabled:text-gray-600`}
                  />
                </div>
                {!readOnly && (
                  <div className="flex gap-2">
                    <button type="button" aria-label={`Move line ${i + 1} up`} disabled={i === 0 || saving} onClick={() => move(i, i - 1)} className={smallBtn}>↑</button>
                    <button type="button" aria-label={`Move line ${i + 1} down`} disabled={i === rows.length - 1 || saving} onClick={() => move(i, i + 1)} className={smallBtn}>↓</button>
                    <button type="button" aria-label={`Remove line ${i + 1}`} disabled={rows.length === 1 || saving} onClick={() => setRows((all) => all.filter((r) => r.key !== row.key))} className={smallBtn}>Remove</button>
                  </div>
                )}
              </li>
            ))}
          </ol>

          {!readOnly && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-5 py-4">
              <button
                type="button"
                disabled={rows.length >= MOST_LINES || saving}
                onClick={() => setRows((all) => [...all, { icon: "OFFER", text: "", key: nextKey.current++ }])}
                className={smallBtn}
              >
                Add a line
              </button>
              <div className="flex flex-wrap gap-3">
                {saved.length > 0 && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      if (window.confirm("Remove your lines and go back to the standard ones?")) {
                        send([], "The shop is back to its standard lines.");
                      }
                    }}
                    className={smallBtn}
                  >
                    Use the standard lines
                  </button>
                )}
                {changed && (
                  <button type="button" disabled={saving} onClick={() => show(saved)} className={smallBtn}>Undo</button>
                )}
                <button
                  type="submit"
                  disabled={!changed || !complete || saving}
                  className="rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 shell-press"
                >
                  {saving ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          )}
        </form>
      )}
    </>
  );
}
