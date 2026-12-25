import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import {
  getReferralSettings,
  getReferralTotals,
  getReferrals,
  saveReferralSettings,
  switchReferrals,
  type ReferralPerson,
  type ReferralRow,
  type ReferralSettings,
  type ReferralSettingsVersion,
  type ReferralStatus,
  type ReferralTotals,
} from "../../api/referralApi";
import { serverMessage } from "../../api/client";
import { ConfirmDialog, PageHeader, StatusBanner, type Status } from "../../components/admin";
import Pagination from "../../components/ui/Pagination";
import { useAuth } from "../../context/AuthContext";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { count, rupees } from "../../lib/format";
import ReferralSettingsForm from "./ReferralSettingsForm";

const PAGE_SIZE = 25;
const HISTORY_SHOWN = 5;

type Filter = ReferralStatus | "ALL";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "PENDING", label: "No order yet" },
  { value: "QUALIFIED", label: "Points on the way" },
  { value: "REWARDED", label: "Points given" },
  { value: "REJECTED", label: "Closed" },
];

const STATUS_CLASS: Record<ReferralStatus, string> = {
  PENDING: "bg-gray-100 text-gray-600",
  QUALIFIED: "bg-blue-100 text-blue-700",
  REWARDED: "bg-green-100 text-green-700",
  REJECTED: "bg-red-100 text-red-700",
};

const statusLabel = (status: ReferralStatus) => FILTERS.find((f) => f.value === status)?.label ?? status;

const day = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";

const dayAndTime = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="shell-panel px-5 py-4">
      <p className="mb-1 shell-label">{label}</p>
      <p className="text-2xl font-extrabold text-gray-900 shell-num">{value}</p>
      {note ? <p className="mt-1 text-xs text-gray-500">{note}</p> : null}
    </div>
  );
}

function Person({ person }: { person: ReferralPerson }) {
  return (
    <>
      <Link to={`/customers/${person.userId}`} className="font-medium text-gray-900 hover:underline">
        {person.name || `Customer ${person.userId}`}
      </Link>
      <div className="text-xs text-gray-500">{person.email || "—"}</div>
    </>
  );
}

function Problem({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      <span>{message}</span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="font-semibold underline">
          Try again
        </button>
      )}
    </div>
  );
}

/** What is waiting for a yes: the switch, or new rules while the program is on. */
type Asking = { kind: "on" } | { kind: "off" } | { kind: "rules"; settings: ReferralSettings };

export default function ReferAndEarn() {
  const { role } = useAuth();
  const canEdit = role === "ADMIN";

  // ---- rules, switch and history ------------------------------------------

  const [versions, setVersions] = useState<ReferralSettingsVersion[] | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [changeError, setChangeError] = useState<string | null>(null);
  const [banner, setBanner] = useState<Status>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [allHistory, setAllHistory] = useState(false);

  const loadSettings = useCallback(() => {
    setSettingsError(null);
    return getReferralSettings()
      .then((res) => setVersions(res.data))
      .catch((err) => setSettingsError(serverMessage(err, "The settings could not be loaded.")));
  }, []);

  const current = versions?.find((v) => v.active) ?? null;
  const on = current?.enabled ?? false;

  /** Enter in the dialog reaches here twice, by key and by button: only the first counts. */
  const change = async (send: () => Promise<unknown>, done: string) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setAsking(null);
    setChangeError(null);
    try {
      await send();
      setBanner({ type: "success", msg: done });
      await loadSettings();
    } catch (err) {
      setChangeError(serverMessage(err, "That was not saved. Please try again."));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const save = (settings: ReferralSettings) =>
    change(() => saveReferralSettings(settings, current?.version ?? null), "Rules saved");

  const confirmed = () => {
    if (!asking) return;
    if (asking.kind === "rules") {
      save(asking.settings);
    } else if (current) {
      const next = asking.kind === "on";
      change(() => switchReferrals(next, current.version), next ? "Refer & Earn is on" : "Refer & Earn is off");
    }
  };

  // ---- totals -------------------------------------------------------------

  const [totals, setTotals] = useState<ReferralTotals | null>(null);
  const [totalsError, setTotalsError] = useState<string | null>(null);

  const loadTotals = useCallback(() => {
    setTotalsError(null);
    getReferralTotals()
      .then((res) => setTotals(res.data))
      .catch((err) => setTotalsError(serverMessage(err, "The totals could not be loaded.")));
  }, []);

  useEffect(() => {
    loadSettings();
    loadTotals();
  }, [loadSettings, loadTotals]);

  const worth = (points: number) => (current ? `Worth ${rupees(points * current.pointValueInRupees)}` : undefined);

  // ---- the list -----------------------------------------------------------

  const [filter, setFilter] = useState<Filter>("ALL");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<ReferralRow[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const fetchSeq = useRef(0);

  // A new question starts at the first page.
  useEffect(() => {
    setPage(0);
  }, [filter, debouncedSearch]);

  const loadList = useCallback(() => {
    const seq = ++fetchSeq.current;
    setLoading(true);
    setListError(null);
    getReferrals({ status: filter, q: debouncedSearch.trim() || undefined, page, size: PAGE_SIZE })
      .then((res) => {
        if (seq !== fetchSeq.current) return;
        setRows(res.data.content);
        setTotal(res.data.totalElements);
        setTotalPages(res.data.totalPages);
      })
      .catch((err) => {
        if (seq === fetchSeq.current) setListError(serverMessage(err, "Referrals could not be loaded."));
      })
      .finally(() => {
        if (seq === fetchSeq.current) setLoading(false);
      });
  }, [filter, debouncedSearch, page]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const history = versions ?? [];

  return (
    <div>
      <PageHeader title="Refer & Earn" subtitle="Customers invite friends and earn points to use on a later order" />
      <StatusBanner status={banner} onClose={() => setBanner(null)} />

      {settingsError && <Problem message={settingsError} onRetry={loadSettings} />}
      {changeError && <Problem message={changeError} />}

      <div className="shell-panel mb-6 flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div className="min-w-0 flex-1 basis-64">
          <div className="flex items-center gap-2">
            <h2 className="text-[17.5px] font-semibold tracking-tight text-gray-900">Program</h2>
            {versions && (
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  on ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-600"
                }`}
              >
                {on ? "On" : "Off"}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-gray-500">
            {!versions
              ? settingsError
                ? "Not known until the settings load."
                : "Loading…"
              : on
                ? "Customers can invite friends, earn points and use them at payment."
                : current
                  ? "Nobody earns or uses points, and the shop does not mention the program."
                  : "Save the rules below first. You can switch it on after that."}
          </p>
        </div>
        {canEdit && current && (
          <button
            type="button"
            onClick={() => setAsking({ kind: on ? "off" : "on" })}
            disabled={saving}
            className={`rounded-full px-4 py-2 text-sm font-semibold disabled:opacity-40 shell-press ${
              on ? "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50" : "bg-slate-900 text-white hover:bg-slate-700"
            }`}
          >
            {on ? "Switch off" : "Switch on"}
          </button>
        )}
      </div>

      {versions && (
        <ReferralSettingsForm
          key={current?.version ?? "new"}
          current={current}
          canEdit={canEdit}
          saving={saving}
          onSave={(settings) => (on ? setAsking({ kind: "rules", settings }) : save(settings))}
        />
      )}

      {totalsError && <Problem message={totalsError} onRetry={loadTotals} />}

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Tile
          label="Friends signed up"
          value={count(totals?.signedUp)}
          note={
            totals
              ? `${count(totals.waitingForOrder)} no order yet · ${count(totals.rewarded)} rewarded` +
                (totals.closed ? ` · ${count(totals.closed)} closed` : "")
              : undefined
          }
        />
        <Tile
          label="Points on the way"
          value={count(totals?.pointsDue)}
          note={totals ? `From ${count(totals.pointsOnTheWay)} ${totals.pointsOnTheWay === 1 ? "order" : "orders"} in the waiting days` : undefined}
        />
        <Tile label="Points customers have" value={count(totals?.pointsHeld)} note={totals ? worth(totals.pointsHeld) : undefined} />
        <Tile
          label="Points used"
          value={count(totals?.pointsUsed)}
          note={totals ? `Of ${count(totals.pointsGiven)} given so far` : undefined}
        />
      </div>

      <div className="shell-panel mb-6 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-gray-100 px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[17.5px] font-semibold tracking-tight text-gray-900">Every referral</h2>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, phone or code"
              aria-label="Search referrals"
              className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-400 sm:w-72"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                aria-pressed={filter === f.value}
                onClick={() => setFilter(f.value)}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold shell-press ${
                  filter === f.value ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          {filter === "REJECTED" && (
            <p className="text-xs text-gray-500">
              Closed means no points will be given, for example because an account was deleted.
            </p>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50">
              <tr className="whitespace-nowrap text-left shell-label">
                <th className="px-4 py-3 font-medium">Invited by</th>
                <th className="px-4 py-3 font-medium">Friend</th>
                <th className="px-4 py-3 font-medium">Signed up</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Order</th>
                <th className="px-4 py-3 font-medium text-right">Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {listError || rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-sm text-gray-500">
                    {listError ? (
                      <>
                        {listError}{" "}
                        <button type="button" onClick={loadList} className="font-semibold text-brand-600 hover:underline">
                          Try again
                        </button>
                      </>
                    ) : loading ? (
                      "Loading referrals…"
                    ) : debouncedSearch.trim() ? (
                      `No referral matches "${debouncedSearch.trim()}".`
                    ) : filter !== "ALL" ? (
                      `No referrals under "${statusLabel(filter)}".`
                    ) : (
                      "No friend has signed up with a code yet."
                    )}
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id} className={loading ? "opacity-60" : undefined}>
                    <td className="px-4 py-3">
                      <Person person={r.referrer} />
                      <div className="font-mono text-xs text-gray-500">{r.code}</div>
                    </td>
                    <td className="px-4 py-3">
                      <Person person={r.friend} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-gray-600">{day(r.signedUpAt)}</td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_CLASS[r.status]}`}>
                        {statusLabel(r.status)}
                      </span>
                      {r.status === "QUALIFIED" && r.dueAt && (
                        <div className="mt-1 text-xs text-gray-500">
                          {on || new Date(r.dueAt) > new Date() ? `From ${day(r.dueAt)}` : "Waiting for the program to be on"}
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {r.orderId ? (
                        <>
                          <Link to={`/orders/${r.orderId}`} className="font-medium text-brand-600 hover:underline shell-num">
                            #{r.orderId}
                          </Link>
                          <div className="text-xs text-gray-500">{rupees(r.orderAmount)}</div>
                        </>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-gray-900 shell-num">
                      {r.status === "REJECTED" ? "—" : count(r.points)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {!listError && total > 0 && (
          <div className="border-t border-gray-100 px-5 py-2 text-xs text-gray-500">
            {count(total)} {total === 1 ? "referral" : "referrals"}
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} onChange={setPage} />
      </div>

      {history.length > 0 && (
        <div className="shell-panel overflow-hidden">
          <h2 className="border-b border-gray-100 px-5 py-4 text-[17.5px] font-semibold tracking-tight text-gray-900">Changes</h2>
          <ul className="divide-y divide-gray-100">
            {(allHistory ? history : history.slice(0, HISTORY_SHOWN)).map((v) => (
              <li key={v.version} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-3 text-sm">
                <span className="text-gray-700">
                  <span className="font-semibold text-gray-900">{v.enabled ? "On" : "Off"}</span> · {count(v.pointsPerReferral)} points at
                  ₹{v.pointValueInRupees} · orders from {rupees(v.minimumOrderValue)} · up to {v.maximumRedemptionPercentage}% ·{" "}
                  {v.rewardHoldDays} days wait · {v.pointsExpiryMonths} months · at least {count(v.minimumRedemptionPoints)} to use
                </span>
                <span className="text-xs text-gray-500">
                  {v.changedBy ? `${v.changedBy}, ` : ""}
                  {dayAndTime(v.createdAt)}
                </span>
              </li>
            ))}
          </ul>
          {!allHistory && history.length > HISTORY_SHOWN && (
            <button
              type="button"
              onClick={() => setAllHistory(true)}
              className="w-full border-t border-gray-100 px-5 py-3 text-sm font-semibold text-brand-600 hover:bg-gray-50"
            >
              Show {history.length - HISTORY_SHOWN} older
            </button>
          )}
        </div>
      )}

      <ConfirmDialog
        open={asking !== null}
        tone="primary"
        title={
          asking?.kind === "on" ? "Switch Refer & Earn on?" : asking?.kind === "off" ? "Switch Refer & Earn off?" : "Change the rules while it is on?"
        }
        message={
          asking?.kind === "on" ? (
            <>
              <p>Customers will see it in the shop straight away.</p>
              <p className="mt-2 font-semibold text-gray-900">
                Has your CA told you how GST applies to orders paid partly with points? Wait for that answer first.
              </p>
            </>
          ) : asking?.kind === "off" ? (
            "Nobody earns or uses points while it is off. Customers keep the points they have, but those still expire on their dates. Points on the way are added once you switch it back on."
          ) : (
            "Customers see the new rules straight away. A new value for 1 point also changes what the points they already have are worth."
          )
        }
        confirmLabel={asking?.kind === "on" ? "Switch on" : asking?.kind === "off" ? "Switch off" : "Save rules"}
        onConfirm={confirmed}
        onCancel={() => setAsking(null)}
      />
    </div>
  );
}
