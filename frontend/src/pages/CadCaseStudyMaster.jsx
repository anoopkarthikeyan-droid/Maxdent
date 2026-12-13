import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import {
  createCadCaseStudy,
  deleteCreatedCadCase,
  listCadCaseStudies,
  listCreatedCadCases,
} from "../api/cadCaseStudies"
import { moveSchedulerToProduction } from "../api/schedulers"
import { CAD_TAB_IDS, FindingsForm } from "./CadCamFindingsMaster"
import CaseStudyPlanPage from "./CaseStudyPlanPage"

function display(value) {
  return value || "—"
}

export default function CadCaseStudyMaster() {
  const navigate = useNavigate()
  const [items, setItems] = useState([])
  const [createdCases, setCreatedCases] = useState([])
  const [search, setSearch] = useState("")
  const [loading, setLoading] = useState(false)
  const [creatingId, setCreatingId] = useState(null)
  const [removingId, setRemovingId] = useState(null)
  const [movingId, setMovingId] = useState(null)
  const [viewRow, setViewRow] = useState(null)
  const [viewFindings, setViewFindings] = useState(null)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  useEffect(() => {
    if (!viewRow && !viewFindings) return undefined
    function onKeyDown(event) {
      if (event.key === "Escape") {
        setViewRow(null)
        setViewFindings(null)
      }
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [viewRow, viewFindings])

  async function load(searchTerm = search) {
    setLoading(true)
    setError("")
    try {
      const [data, cases] = await Promise.all([
        listCadCaseStudies(searchTerm),
        listCreatedCadCases(searchTerm),
      ])
      setItems(data)
      setCreatedCases(cases)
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

  async function onRemove(row) {
    if (!window.confirm(`Remove case study "${row.case_name}"?`)) return
    setRemovingId(row.cad_plan_id)
    setError("")
    setMessage("")
    try {
      await deleteCreatedCadCase(row.scheduler_id, row.cad_plan_id)
      setMessage(`${row.case_name} removed.`)
      await load(search)
    } catch (err) {
      setError(err.message)
    } finally {
      setRemovingId(null)
    }
  }

  async function onMoveToProduction(row) {
    if ((row.scheduler_status || "Active") === "Production") return
    if (!window.confirm(`Move "${row.work_no}" to production?`)) return
    setMovingId(row.scheduler_id)
    setError("")
    setMessage("")
    try {
      const moved = await moveSchedulerToProduction(row.scheduler_id)
      setMessage(
        moved?.work_mdo_code
          ? `${row.work_no} moved to production. Work schedule ${moved.work_mdo_code} posted as Automatic.`
          : `${row.work_no} moved to production.`,
      )
      await load(search)
    } catch (err) {
      setError(err.message)
    } finally {
      setMovingId(null)
    }
  }

  async function onCreate(row) {
    setCreatingId(row.source_plan_id)
    setError("")
    setMessage("")
    try {
      const created = await createCadCaseStudy(row.scheduler_id, row.source_plan_id)
      setMessage(`${created.case_name} created.`)
      await load(search)
    } catch (err) {
      setError(err.message)
    } finally {
      setCreatingId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Case Study</h1>
        <p className="mt-1 text-sm text-slate-500">
          Approved plans from Case Study Data Collection. Create a case study
          to assign a unique CASE# name.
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
          <h2 className="text-lg font-medium text-slate-800">Approved Plans</h2>
          <form onSubmit={onSearchSubmit} className="flex gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by clinic, work no, plan, patient"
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
                  View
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
                    No approved plans yet. Approve a plan in Case Study Data
                    Collection first.
                  </td>
                </tr>
              ) : (
                items.map((row) => (
                  <tr key={row.source_plan_id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 text-slate-700">
                      {display(row.clinic_name)}
                    </td>
                    <td className="px-3 py-2 font-medium text-slate-800">
                      {row.work_no}
                    </td>
                    <td className="px-3 py-2 text-slate-700">{row.plan_no}</td>
                    <td className="px-3 py-2 text-slate-700">
                      {display(row.patient_name)}
                    </td>
                    <td className="px-3 py-2 text-slate-700">
                      {display(row.type_of_case_study)}
                    </td>
                    <td className="px-3 py-2 text-slate-700">
                      {row.scheduler_status || "Active"}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setViewRow(row)}
                        className="rounded-md border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-white"
                      >
                        View
                      </button>
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={creatingId === row.source_plan_id}
                        onClick={() => onCreate(row)}
                        className="rounded-md bg-slate-900 px-2 py-1 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                      >
                        {creatingId === row.source_plan_id
                          ? "Starting..."
                          : "Start Case Study"}
                      </button>
                      {row.scheduler_status === "Production" ? null : (
                        <button
                          type="button"
                          disabled={movingId === row.scheduler_id}
                          onClick={() => onMoveToProduction(row)}
                          className="ml-2 rounded-md border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-white disabled:opacity-60"
                        >
                          {movingId === row.scheduler_id ? "Moving..." : "Move to Production"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-lg font-medium text-slate-800">Case Studies</h2>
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
                  Verification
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
              {createdCases.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-3 py-6 text-center text-slate-500">
                    No case studies yet. Use Start Case Study on an approved plan.
                  </td>
                </tr>
              ) : (
                createdCases.map((row) => (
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
                    <td className="px-3 py-2 text-slate-700">
                      {row.verification_status || "Pending Verification"}
                    </td>
                    <td className="px-3 py-2 text-slate-700">
                      {row.scheduler_status || "Active"}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setViewFindings(row)}
                        className="mr-2 rounded-md border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-white"
                      >
                        View Findings
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            `/cad-cam-findings/${row.scheduler_id}/${row.scheduler_detail_id}`,
                          )
                        }
                        className="mr-2 rounded-md bg-slate-900 px-2 py-1 text-xs font-medium text-white hover:bg-slate-800"
                      >
                        Add Findings
                      </button>
                      <button
                        type="button"
                        disabled={removingId === row.cad_plan_id}
                        onClick={() => onRemove(row)}
                        className="rounded-md border border-red-300 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                      >
                        {removingId === row.cad_plan_id ? "Removing..." : "Remove"}
                      </button>
                      {row.scheduler_status === "Production" ? null : (
                        <button
                          type="button"
                          disabled={movingId === row.scheduler_id}
                          onClick={() => onMoveToProduction(row)}
                          className="ml-2 rounded-md border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-white disabled:opacity-60"
                        >
                          {movingId === row.scheduler_id ? "Moving..." : "Move to Production"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {viewRow ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setViewRow(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Plan ${viewRow.plan_no}`}
            className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-lg bg-slate-50 p-5 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <CaseStudyPlanPage
              readOnly
              popup
              schedulerId={viewRow.scheduler_id}
              detailId={viewRow.scheduler_detail_id}
              planId={viewRow.source_plan_id}
              onClose={() => setViewRow(null)}
            />
          </div>
        </div>
      ) : null}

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
              key={`cad-view-${viewFindings.cad_plan_id}-${viewFindings.scheduler_id}`}
              readOnly
              tabIds={CAD_TAB_IDS}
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
