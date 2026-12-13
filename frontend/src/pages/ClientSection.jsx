import { useEffect, useState } from "react"
import { revertCadCamFindings } from "../api/cadCamFindings"
import { listFinalisedCadCases } from "../api/cadCaseStudies"
import { CLIENT_TAB_IDS, FindingsForm } from "./CadCamFindingsMaster"

function display(value) {
  return value || "—"
}

export default function ClientSection() {
  const [items, setItems] = useState([])
  const [search, setSearch] = useState("")
  const [loading, setLoading] = useState(false)
  const [viewFindings, setViewFindings] = useState(null)
  const [revertingId, setRevertingId] = useState(null)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  useEffect(() => {
    if (!viewFindings) return undefined
    function onKeyDown(event) {
      if (event.key === "Escape") setViewFindings(null)
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [viewFindings])

  async function load(searchTerm = search) {
    setLoading(true)
    setError("")
    try {
      setItems(await listFinalisedCadCases(searchTerm))
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load("")
  }, [])

  function onSearchSubmit(event) {
    event.preventDefault()
    load(search)
  }

  async function onRevert(row) {
    if ((row.verification_status || "") === "Verified") {
      setError(
        `${row.case_name} (${row.work_no}) is already verified, so it cannot be reverted to CAD.`,
      )
      setMessage("")
      return
    }
    const productionNote =
      (row.scheduler_status || "") === "Production"
        ? " The study will return from Production to Active so Finalise is available again in Case Study."
        : ""
    if (
      !window.confirm(
        `Revert ${row.case_name} (${row.work_no}) to CAD? Finalisation is revoked and CAD can edit the findings again.${productionNote}`,
      )
    )
      return
    setRevertingId(row.cad_plan_id)
    setError("")
    setMessage("")
    try {
      await revertCadCamFindings(row.scheduler_id, row.scheduler_detail_id)
      setMessage(
        `${row.case_name} (${row.work_no}) reverted to CAD. Open Add Findings → Work and Tray Allocation to Finalise again.`,
      )
      await load(search)
    } catch (err) {
      setError(err.message)
    } finally {
      setRevertingId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Client Section</h1>
        <p className="mt-1 text-sm text-slate-500">
          Case studies finalised by the CAD department. Use View Findings to see
          the findings and to enter the summary, client responses, and schedule.
        </p>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {message}
        </div>
      )}

      <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-medium text-slate-800">Finalised Cases</h2>
          <form onSubmit={onSearchSubmit} className="flex gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by case, clinic, work no, patient"
              className="w-80 rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500"
            />
            <button
              type="submit"
              className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Search
            </button>
            <button
              type="button"
              onClick={() => {
                setSearch("")
                load("")
              }}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Reset
            </button>
          </form>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-3 py-2 text-left font-semibold text-slate-700">
                  Case Study No
                </th>
                <th className="px-3 py-2 text-left font-semibold text-slate-700">
                  Clinic
                </th>
                <th className="px-3 py-2 text-left font-semibold text-slate-700">
                  Work No
                </th>
                <th className="px-3 py-2 text-left font-semibold text-slate-700">
                  Plan No
                </th>
                <th className="px-3 py-2 text-left font-semibold text-slate-700">
                  Patient
                </th>
                <th className="px-3 py-2 text-left font-semibold text-slate-700">
                  Type of Study
                </th>
                <th className="px-3 py-2 text-left font-semibold text-slate-700">
                  Status
                </th>
                <th className="px-3 py-2 text-right font-semibold text-slate-700">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center text-slate-500">
                    Loading...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center text-slate-500">
                    No finalised cases yet. Use Finalise on Work and Tray
                    Allocation in CAD CAM Findings.
                  </td>
                </tr>
              ) : (
                items.map((row) => (
                  <tr key={row.cad_plan_id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-medium text-slate-800">
                      {row.case_name}
                    </td>
                    <td className="px-3 py-2 text-slate-700">
                      {display(row.clinic_name)}
                    </td>
                    <td className="px-3 py-2 text-slate-700">{row.work_no}</td>
                    <td className="px-3 py-2 text-slate-700">{row.plan_no}</td>
                    <td className="px-3 py-2 text-slate-700">
                      {display(row.patient_name)}
                    </td>
                    <td className="px-3 py-2 text-slate-700">
                      {display(row.type_of_case_study)}
                    </td>
                    <td className="px-3 py-2 text-slate-700">Finalised</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setViewFindings(row)}
                        className="rounded-md border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-white"
                      >
                        View Findings
                      </button>
                      <button
                        type="button"
                        disabled={
                          revertingId === row.cad_plan_id ||
                          (row.verification_status || "") === "Verified"
                        }
                        title={
                          (row.verification_status || "") === "Verified"
                            ? "Already verified — cannot revert to CAD"
                            : "Revoke finalisation so CAD can edit again"
                        }
                        onClick={() => onRevert(row)}
                        className="ml-2 rounded-md border border-red-300 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                      >
                        {revertingId === row.cad_plan_id ? "Reverting..." : "Revert to CAD"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {viewFindings ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setViewFindings(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Findings ${viewFindings.case_name}`}
            className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-lg bg-slate-50 p-5 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <FindingsForm
              key={`client-view-${viewFindings.cad_plan_id}-${viewFindings.scheduler_id}`}
              readOnly
              editableTabIds={CLIENT_TAB_IDS}
              schedulerId={Number(viewFindings.scheduler_id)}
              detailId={Number(viewFindings.scheduler_detail_id)}
              caseName={viewFindings.case_name}
              onClose={() => setViewFindings(null)}
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}
