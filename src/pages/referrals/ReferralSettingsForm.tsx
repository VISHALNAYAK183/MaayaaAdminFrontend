import { useState } from "react";
import type { ReferralSettings } from "../../api/referralApi";
import { Field, inputCls } from "../../components/admin";
import { count, rupees } from "../../lib/format";

/** What was agreed for launch. Filled in when nothing has been saved yet. */
const STARTING: ReferralSettings = {
  pointsPerReferral: 50,
  pointValueInRupees: 1,
  minimumOrderValue: 499,
  maximumRedemptionPercentage: 10,
  rewardHoldDays: 10,
  pointsExpiryMonths: 6,
  minimumRedemptionPoints: 1,
};

type Key = keyof ReferralSettings;

/** The limits match the server's. `when` says which customers a change reaches. */
const FIELDS: { key: Key; label: string; min: number; max: number; step: string; when: string }[] = [
  { key: "pointsPerReferral", label: "Points per friend", min: 1, max: 10000, step: "1", when: "For orders delivered from now on." },
  { key: "pointValueInRupees", label: "What 1 point is worth (₹)", min: 0.01, max: 100, step: "0.01", when: "At once, including points customers already have." },
  { key: "minimumOrderValue", label: "Smallest order that counts (₹)", min: 0, max: 99999999, step: "0.01", when: "At once. The same limit applies to earning and to using points." },
  { key: "maximumRedemptionPercentage", label: "Most of an order points can pay (%)", min: 0.01, max: 100, step: "0.01", when: "At once, at the next checkout." },
  { key: "minimumRedemptionPoints", label: "Fewest points that can be used", min: 1, max: 10000, step: "1", when: "At once, at the next checkout." },
  { key: "rewardHoldDays", label: "Days to wait after delivery", min: 7, max: 365, step: "1", when: "For orders delivered from now on. At least 7, the return window." },
  { key: "pointsExpiryMonths", label: "Months until points expire", min: 1, max: 60, step: "1", when: "For points added from now on." },
];

const asText = (s: ReferralSettings) =>
  Object.fromEntries(FIELDS.map((f) => [f.key, String(s[f.key])])) as Record<Key, string>;

/** ₹0.50 must not read as ₹1, which rounding to whole rupees would make it. */
const exactRupees = (value: number) => (Number.isInteger(value) ? rupees(value) : `₹${value.toFixed(2)}`);

interface Props {
  /** The settings in force; null when nothing has been saved yet. */
  current: ReferralSettings | null;
  canEdit: boolean;
  saving: boolean;
  onSave: (settings: ReferralSettings) => void;
}

/** Give it a new `key` when the saved version changes, so it starts from that one. */
export default function ReferralSettingsForm({ current, canEdit, saving, onSave }: Props) {
  const saved = asText(current ?? STARTING);
  const [typed, setTyped] = useState(saved);

  const values = Object.fromEntries(FIELDS.map((f) => [f.key, Number(typed[f.key])])) as unknown as ReferralSettings;
  const complete = FIELDS.every((f) => typed[f.key].trim() !== "" && Number.isFinite(values[f.key]));
  const changed = !current || FIELDS.some((f) => values[f.key] !== current[f.key]);

  return (
    <form
      className="shell-panel mb-6 overflow-hidden"
      onSubmit={(e) => {
        e.preventDefault();
        if (canEdit && complete && changed && !saving) onSave(values);
      }}
    >
      <div className="border-b border-gray-100 px-5 py-4">
        <h2 className="text-[17.5px] font-semibold tracking-tight text-gray-900">Rules</h2>
        {!current && (
          <p className="mt-1 text-xs text-gray-500">
            Nothing has been saved yet. These are the values you agreed on. Saving them does not switch the program on.
          </p>
        )}
      </div>

      <div className="grid gap-x-5 gap-y-5 px-5 py-5 sm:grid-cols-2 xl:grid-cols-3">
        {FIELDS.map((f) => (
          <Field key={f.key} label={f.label} hint={f.when}>
            <input
              type="number"
              inputMode="decimal"
              aria-label={f.label}
              required
              min={f.min}
              max={f.max}
              step={f.step}
              disabled={!canEdit || saving}
              value={typed[f.key]}
              onChange={(e) => setTyped({ ...typed, [f.key]: e.target.value })}
              className={`${inputCls} shell-num disabled:bg-gray-50 disabled:text-gray-600`}
            />
          </Field>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-gray-100 px-5 py-4">
        <p className="max-w-2xl text-sm text-gray-600">
          {complete ? (
            <>
              When a friend gets an order of {exactRupees(values.minimumOrderValue)} or more, the person who invited them
              earns {count(values.pointsPerReferral)} points (
              {exactRupees(values.pointsPerReferral * values.pointValueInRupees)}), {values.rewardHoldDays} days after
              delivery. On a ₹1,000 order, points can pay up to{" "}
              {values.minimumOrderValue > 1000 ? "nothing" : exactRupees(10 * values.maximumRedemptionPercentage)}.
            </>
          ) : (
            "Fill in every box to see how it works out."
          )}
        </p>
        {canEdit && (
          <div className="flex gap-3">
            {current && changed && (
              <button
                type="button"
                onClick={() => setTyped(saved)}
                disabled={saving}
                className="rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 shell-press"
              >
                Undo
              </button>
            )}
            <button
              type="submit"
              disabled={saving || !changed}
              className="rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 shell-press"
            >
              {saving ? "Saving…" : "Save rules"}
            </button>
          </div>
        )}
      </div>
    </form>
  );
}
