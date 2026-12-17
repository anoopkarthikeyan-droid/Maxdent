import { useEffect, useMemo, useState } from "react"
import { listCustomers } from "../api/customers"
import {
  listWorkSchedulerStatus,
  updateWorkSchedulerStatus,
} from "../api/workSchedulerStatus"

const FILTERS = [
  { id: "Active", label: "Active" },
  { id: "Completed", label: "Completed" },
  { id: "All", label: "All" },
]
const KINDS = [
  { id: "All", label: "All types" },
  { id: "Work", label: "Work" },
  { id: "Aligner", label: "Aligner" },
]
const PAGE_SIZE = 25

function itemKey(item) {
  return item.source_kind === "Aligner"
    ? `aligner-${item.aligner_detail_id}`
    : `work-${item.work_scheduler_detail_id}`
}

function pageNumbers(current, total) {
  const start = Math.max(1, Math.min(current - 2, total - 4))
  const end = Math.min(total, start + 4)
  const pages = []
  for (let number = start; number <= end; number += 1) pages.push(number)
  return pages
}

export default function WorkSchedulerStatus() {
  const [items, setItems] = useState([])
  const [customers, setCustomers] = useState([])
  const [customerId, setCustomerId] = useState("")
  const [status, setStatus] = useState("Active")
  const [kind, setKind] = useState("All")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [savingId, setSavingId] = useState(null)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageItems = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE
    return items.slice(start, start + PAGE_SIZE)
  }, [items, currentPage])
  const rangeStart = items.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1
  const rangeEnd = Math.min(currentPage * PAGE_SIZE, items.length)

  async function load(
    nextStatus = status,
    searchTerm = search,
    nextCustomerId = customerId,
    nextKind = kind,
  ) {
    setLoading(true)
    setError("")
    try {
      const data = await listWorkSchedulerStatus(
        nextStatus,
        searchTerm,
        nextCustomerId,
        nextKind,
      )
      setItems(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load("Active", "", "", "All")
    listCustomers("")
      .then((data) =>
        setCustomers(
          data
            .filter((customer) => customer.status !== "Inactive")
            .sort((left, right) =>
              String(left.branch_name || "").localeCompare(String(right.branch_name || "")),
            ),
        ),
      )
      .catch((err) => setError(err.message))
  }, [])

  function onFilter(nextStatus) {
    setStatus(nextStatus)
    setPage(1)
    setMessage("")
    load(nextStatus, search, customerId, kind)
  }

  function onKindChange(nextKind) {
    setKind(nextKind)
    setPage(1)
    setMessage("")
    load(status, search, customerId, nextKind)
  }

  function onCustomerChange(nextCustomerId) {
    setCustomerId(nextCustomerId)
    setPage(1)
    setMessage("")
    load(status, search, nextCustomerId, kind)
  }

  function onSearchSubmit(event) {
    event.preventDefault()
    setPage(1)
    load(status, search, customerId, kind)
  }

  async function onChangeStatus(item, nextStatus) {
    const label = [item.work_no, item.work_name].filter(Boolean).join(" ")
    const question =
      nextStatus === "Completed"
        ? `Mark ${label} on ${item.mdo_code} as completed?`
        : `Roll back ${label} on ${item.mdo_code} to Active?`
    if (!window.confirm(question)) return
    setSavingId(itemKey(item))
    setError("")
    setMessage("")
    try {
      await updateWorkSchedulerStatus(item, nextStatus)
      setMessage(
        nextStatus === "Completed"
          ? `${label} on ${item.mdo_code} is completed.`
          : `${label} on ${item.mdo_code} is active again.`,
      )
      await load(status, search, customerId, kind)
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingId(null)
    }
  }

  const emptyLabel =
    status === "Completed"
      ? "No completed work scheduler details."
      : status === "All"
        ? "No work scheduler details found."
        : "No active work scheduler details."

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Work Scheduler Status</h1>
        <p className="mt-1 text-sm text-slate-500">
          Active works are listed here, and so is an appliance when Seperate is checked on
          that appliance. Aligner Work Scheduler phase lines are listed too, marked Aligner.
          Mark a line completed, or roll a completed line back to Active.
        </p>
      </div>

      {error ? (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {message}
        </p>
      ) : null}

      <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-slate-700">Type</span>
            {KINDS.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => onKindChange(option.id)}
                className={
                  kind === option.id
                    ? "rounded-md bg-indigo-700 px-3 py-2 text-sm font-medium text-white"
                    : "rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                }
              >
                {option.label}
              </button>
            ))}
          </div>
          <label className="block max-w-sm text-sm">
            <span className="mb-1 block font-medium text-slate-700">Customer</span>
            <select
              value={customerId}
              onChange={(event) => onCustomerChange(event.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500"
            >
              <option value="">All customers</option>
              {customers.map((customer) => (
                <option key={customer.customer_id} value={customer.customer_id}>
                  {customer.branch_name}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((filter) => (
              <button
                key={filter.id}
                type="button"
                onClick={() => onFilter(filter.id)}
                className={
                  status === filter.id
                    ? "rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white"
                    : "rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                }
              >
                {filter.label}
              </button>
            ))}
          </div>
          <form onSubmit={onSearchSubmit} className="flex gap-2">
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by MdoCode, customer, patient, work"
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
                setCustomerId("")
                setPage(1)
                load(status, "", "", kind)
              }}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Reset
            </button>
          </form>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50">
              <tr>
                {[
                  "Source",
                  "MdoCode",
                  "Customer",
                  "Patient",
                  "Work No",
                  "Type",
                  "Work",
                  "Quality",
                  "Arch",
                  "Qty",
                  "Amount",
                  "Received",
                  "Completion",
                  "Status",
                  "Action",
                ].map((heading) => (
                  <th
                    key={heading}
                    className={`px-3 py-2 font-semibold text-slate-700 ${
                      heading === "Action" ? "text-right" : "text-left"
                    }`}
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={15} className="px-3 py-6 text-center text-slate-500">
                    Loading...
                  </td>
                </tr>
              ) : pageItems.length === 0 ? (
                <tr>
                  <td colSpan={15} className="px-3 py-6 text-center text-slate-500">
                    {emptyLabel}
                  </td>
                </tr>
              ) : (
                pageItems.map((item) => {
                  const completed = item.line_status === "Completed"
                  const busy = savingId === itemKey(item)
                  const aligner = item.source_kind === "Aligner"
                  return (
                    <tr key={itemKey(item)} className="hover:bg-slate-50">
                      <td className="px-3 py-2">
                        <span
                          className={
                            aligner
                              ? "rounded bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-800"
                              : "rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700"
                          }
                        >
                          {aligner ? "Aligner" : "Work"}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-slate-700">{item.mdo_code}</td>
                      <td className="px-3 py-2 text-slate-700">{item.customer_name || "—"}</td>
                      <td className="px-3 py-2 text-slate-700">{item.patient_name || "—"}</td>
                      <td className="px-3 py-2 text-slate-700">{item.work_no}</td>
                      <td className="px-3 py-2 text-slate-700">{item.work_type}</td>
                      <td className="px-3 py-2 text-slate-700">{item.work_name || "—"}</td>
                      <td className="px-3 py-2 text-slate-700">{item.quality_name || "—"}</td>
                      <td className="px-3 py-2 text-slate-700">{item.arch || "—"}</td>
                      <td className="px-3 py-2 text-slate-700">{item.qty}</td>
                      <td className="px-3 py-2 text-slate-700">
                        {aligner && item.amount != null ? Number(item.amount).toFixed(2) : "—"}
                      </td>
                      <td className="px-3 py-2 text-slate-700">
                        {String(item.work_received_date || "").slice(0, 10)}
                      </td>
                      <td className="px-3 py-2 text-slate-700">
                        {String(item.completion_date || "").slice(0, 10)}
                      </td>
                      <td className="px-3 py-2 text-slate-700">{item.line_status}</td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        {completed ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onChangeStatus(item, "Active")}
                            className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white disabled:opacity-60"
                          >
                            {busy ? "Saving..." : "Roll back"}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onChangeStatus(item, "Completed")}
                            className="rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                          >
                            {busy ? "Saving..." : "Complete"}
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-slate-500">
            Showing {rangeStart}-{rangeEnd} of {items.length}
          </p>
          <div className="flex gap-1">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage(currentPage - 1)}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Previous
            </button>
            {pageNumbers(currentPage, totalPages).map((number) => (
              <button
                key={number}
                type="button"
                onClick={() => setPage(number)}
                className={
                  number === currentPage
                    ? "rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white"
                    : "rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
                }
              >
                {number}
              </button>
            ))}
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage(currentPage + 1)}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
