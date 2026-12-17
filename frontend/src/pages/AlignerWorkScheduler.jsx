import { useEffect, useMemo, useState } from "react"
import { listCustomers } from "../api/customers"
import { listQualityTypes } from "../api/qualityTypes"
import { listWorks } from "../api/works"
import {
  createAlignerScheduler,
  deleteAlignerScheduler,
  getAlignerTaxInfo,
  getNextAlignerSchedulerCode,
  listAlignerSchedulers,
  updateAlignerScheduler,
} from "../api/alignerSchedulers"

const DETAIL_TYPES = ["New", "Repeat"]
const DEFAULT_PHASE_OPTIONS = Array.from({ length: 30 }, (_, index) => index + 1)
const PAGE_SIZE = 25
const WORK_NATURE = "Production"
const NO_TAX = { tax_mode: "Exclusive", cgst_percent: 0, sgst_percent: 0, igst_percent: 0 }

let lineKey = 0

function todayIso() {
  return new Date().toISOString().slice(0, 10)
}

function round2(value) {
  return Math.round((Number(value) || 0) * 100 + 1e-9) / 100
}

function money(value) {
  return round2(value).toFixed(2)
}

function newLine(phaseNo = "") {
  lineKey += 1
  return {
    key: lineKey,
    phase_no: phaseNo === "" ? "" : String(phaseNo),
    work_type: "New",
    work_id: "",
    quality_type_id: "",
    qty: "1",
    amount: "0.00",
    phase_date: "",
  }
}

// Same rule as Schedule Print: an inclusive customer's amount already contains GST
// (base = amount x 100 / (100 + GST%)); an exclusive customer's GST is added on top.
function splitTax(amount, qty, tax) {
  const gross = round2((Number(amount) || 0) * (Number(qty) || 1))
  const rate =
    (Number(tax.cgst_percent) || 0) +
    (Number(tax.sgst_percent) || 0) +
    (Number(tax.igst_percent) || 0)
  if (tax.tax_mode === "Inclusive" && rate > 0) {
    const taxable = round2((gross * 100) / (100 + rate))
    return { taxable, tax: round2(gross - taxable), total: gross }
  }
  const taxable = gross
  const taxAmount =
    round2((taxable * (Number(tax.cgst_percent) || 0)) / 100) +
    round2((taxable * (Number(tax.sgst_percent) || 0)) / 100) +
    round2((taxable * (Number(tax.igst_percent) || 0)) / 100)
  return { taxable, tax: round2(taxAmount), total: round2(taxable + taxAmount) }
}

function pageNumbers(current, total) {
  const start = Math.max(1, Math.min(current - 2, total - 4))
  const end = Math.min(total, start + 4)
  const pages = []
  for (let number = start; number <= end; number += 1) pages.push(number)
  return pages
}

const emptyForm = {
  customer_id: "",
  billing_party_id: "",
  sending_party_id: "",
  work_received_date: todayIso(),
  completion_date: todayIso(),
  patient_name: "",
  details: [],
}

export default function AlignerWorkScheduler() {
  const [items, setItems] = useState([])
  const [customers, setCustomers] = useState([])
  const [works, setWorks] = useState([])
  const [qualityTypes, setQualityTypes] = useState([])
  const [search, setSearch] = useState("")
  const [form, setForm] = useState(() => ({ ...emptyForm, details: [newLine()] }))
  const [editingId, setEditingId] = useState(null)
  const [savedCode, setSavedCode] = useState("")
  const [previewCode, setPreviewCode] = useState("")
  const [phaseOptions, setPhaseOptions] = useState(DEFAULT_PHASE_OPTIONS)
  const [tax, setTax] = useState(NO_TAX)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [page, setPage] = useState(1)

  const editingItem = items.find((item) => item.aligner_scheduler_id === editingId)
  const mdoCode = editingId ? savedCode : previewCode
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageItems = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE
    return items.slice(start, start + PAGE_SIZE)
  }, [items, currentPage])
  const rangeStart = items.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1
  const rangeEnd = Math.min(currentPage * PAGE_SIZE, items.length)

  async function load(searchTerm = search) {
    setLoading(true)
    setError("")
    try {
      setItems(await listAlignerSchedulers(searchTerm))
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load("")
    Promise.all([listCustomers(""), listWorks(""), listQualityTypes("")])
      .then(([customerData, workData, qualityData]) => {
        setCustomers(customerData || [])
        setWorks(workData || [])
        setQualityTypes(qualityData || [])
      })
      .catch((err) => setError(err.message))
  }, [])

  useEffect(() => {
    if (editingId || !form.customer_id || !form.work_received_date) {
      if (!editingId) setPreviewCode("")
      return
    }
    let cancelled = false
    getNextAlignerSchedulerCode(form.customer_id, form.work_received_date)
      .then((data) => {
        if (!cancelled) setPreviewCode(data.mdo_code)
      })
      .catch(() => {
        if (!cancelled) setPreviewCode("")
      })
    return () => {
      cancelled = true
    }
  }, [editingId, form.customer_id, form.work_received_date])

  useEffect(() => {
    if (!form.customer_id || !form.billing_party_id) {
      setTax(NO_TAX)
      return
    }
    let cancelled = false
    getAlignerTaxInfo(form.customer_id, form.billing_party_id)
      .then((data) => {
        if (!cancelled) setTax(data)
      })
      .catch(() => {
        if (!cancelled) setTax(NO_TAX)
      })
    return () => {
      cancelled = true
    }
  }, [form.customer_id, form.billing_party_id])

  function resetForm() {
    setForm({
      ...emptyForm,
      work_received_date: todayIso(),
      completion_date: todayIso(),
      details: [newLine()],
    })
    setPhaseOptions(DEFAULT_PHASE_OPTIONS)
    setEditingId(null)
    setSavedCode("")
    setPreviewCode("")
  }

  function applyCustomer(customerId) {
    const customer = customers.find((item) => String(item.customer_id) === String(customerId))
    setForm((prev) => ({
      ...prev,
      customer_id: customerId,
      billing_party_id: customer
        ? String(customer.billing_office_id || customer.customer_id)
        : "",
      sending_party_id: customer
        ? String(customer.head_office_id || customer.customer_id)
        : "",
    }))
  }

  function onEdit(item) {
    setEditingId(item.aligner_scheduler_id)
    setSavedCode(item.mdo_code || "")
    setPreviewCode("")
    setPhaseOptions(item.phase_options?.length ? item.phase_options : DEFAULT_PHASE_OPTIONS)
    setForm({
      customer_id: String(item.customer_id || ""),
      billing_party_id: String(item.billing_party_id || ""),
      sending_party_id: String(item.sending_party_id || ""),
      work_received_date: String(item.work_received_date || "").slice(0, 10),
      completion_date: String(item.completion_date || "").slice(0, 10),
      patient_name: item.patient_name || "",
      details: item.details?.length
        ? item.details.map((line) => {
            lineKey += 1
            return {
              key: lineKey,
              phase_no: String(line.phase_no),
              work_type: line.work_type || "New",
              work_id: String(line.work_id || ""),
              quality_type_id: String(line.quality_type_id || ""),
              qty: String(line.qty || 1),
              amount: money(line.amount),
              phase_date: String(line.phase_date || "").slice(0, 10),
            }
          })
        : [newLine()],
    })
    setMessage("")
    setError("")
  }

  function updateLine(key, field, value) {
    setForm((prev) => ({
      ...prev,
      details: prev.details.map((line) =>
        line.key === key ? { ...line, [field]: value } : line,
      ),
    }))
  }

  function addLine() {
    setForm((prev) => {
      const used = new Set(prev.details.map((line) => Number(line.phase_no)))
      const next = phaseOptions.find((number) => !used.has(number)) ?? ""
      return { ...prev, details: [...prev.details, newLine(next)] }
    })
  }

  function removeLine(key) {
    setForm((prev) => ({
      ...prev,
      details: prev.details.filter((line) => line.key !== key),
    }))
  }

  async function onSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError("")
    setMessage("")
    try {
      if (form.details.length === 0) {
        throw new Error("Add at least one detail row.")
      }
      const details = form.details.map((line) => {
        if (!line.phase_no || !line.work_id || !line.quality_type_id) {
          throw new Error("Select the phase, work and quality on every detail row.")
        }
        const amount = Number(line.amount)
        if (!Number.isFinite(amount) || amount < 0) {
          throw new Error("Amount must be a number that is zero or greater.")
        }
        return {
          phase_no: Number(line.phase_no),
          work_type: line.work_type,
          work_id: Number(line.work_id),
          quality_type_id: Number(line.quality_type_id),
          qty: 1,
          amount,
          phase_date: line.phase_date || null,
        }
      })
      const payload = {
        customer_id: Number(form.customer_id),
        billing_party_id: Number(form.billing_party_id),
        sending_party_id: Number(form.sending_party_id),
        work_received_date: form.work_received_date,
        completion_date: form.completion_date,
        patient_name: form.patient_name.trim(),
        details,
      }
      const saved = editingId
        ? await updateAlignerScheduler(editingId, payload)
        : await createAlignerScheduler(payload)
      onEdit(saved)
      setMessage(
        editingId
          ? "Aligner work schedule updated successfully."
          : "Aligner work schedule created successfully.",
      )
      await load(search)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function onDelete(item) {
    if (
      !window.confirm(
        `Delete aligner work schedule "${item.mdo_code}"? This cannot be undone.${
          item.source_scheduler_id
            ? " The case returns from Production and its phases can be moved to production again."
            : ""
        }`,
      )
    ) {
      return
    }
    setError("")
    setMessage("")
    try {
      await deleteAlignerScheduler(item.aligner_scheduler_id)
      if (editingId === item.aligner_scheduler_id) resetForm()
      setMessage(
        item.source_scheduler_id
          ? `Aligner work schedule deleted. ${item.source_work_no || "The case"} is back from Production, so its phases can be moved to production again in Finalised Cases.`
          : "Aligner work schedule deleted successfully.",
      )
      await load(search)
    } catch (err) {
      setError(err.message)
    }
  }

  function onSearchSubmit(event) {
    event.preventDefault()
    setPage(1)
    load(search)
  }

  const totals = form.details.reduce(
    (sum, line) => {
      const part = splitTax(line.amount, line.qty, tax)
      return {
        amount: sum.amount + round2((Number(line.amount) || 0) * (Number(line.qty) || 1)),
        taxable: sum.taxable + part.taxable,
        tax: sum.tax + part.tax,
        total: sum.total + part.total,
      }
    },
    { amount: 0, taxable: 0, tax: 0, total: 0 },
  )
  const taxRate = tax.cgst_percent + tax.sgst_percent + tax.igst_percent
  const taxSummary =
    tax.tax_mode === "Inclusive"
      ? `Inclusive tax: the amount already includes GST (${taxRate}%). Base = Amount x 100 / ${100 + taxRate}.`
      : `Exclusive tax: GST (${taxRate}%) is added on top of the amount.`

  const workOptions = (selectedId) =>
    works.filter(
      (work) =>
        (work.work_nature === WORK_NATURE && work.status === "Active") ||
        String(work.work_id) === String(selectedId),
    )

  const inputClass =
    "w-full rounded-md border border-slate-300 px-3 py-2 outline-none focus:border-slate-500"
  const compactInputClass =
    "w-full rounded-md border border-slate-300 px-1.5 py-2 outline-none focus:border-slate-500"
  const readOnlyClass = `${inputClass} bg-slate-100 text-slate-700`

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold text-slate-900">Aligner Work Scheduler</h1>
        <p className="text-sm text-slate-600">
          Moving a phase to production in the Scheduler tab of a finalised case adds that
          phase as one detail row here (the first phase creates the schedule). You can also
          create, edit, and delete schedules and rows here.
        </p>
      </header>

      {(error || message) && (
        <div
          className={`rounded-md px-4 py-3 text-sm ${
            error
              ? "border border-red-200 bg-red-50 text-red-700"
              : "border border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}
        >
          {error || message}
        </div>
      )}

      <form onSubmit={onSubmit} className="space-y-6">
        <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-lg font-medium text-slate-800">
            {editingId ? "Edit Header" : "Header"}
          </h2>
          <div className="grid gap-4 md:grid-cols-3">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Customer Name</span>
              <select
                required
                value={form.customer_id}
                onChange={(e) => applyCustomer(e.target.value)}
                className={inputClass}
              >
                <option value="">Select customer</option>
                {customers.map((item) => (
                  <option key={item.customer_id} value={item.customer_id}>
                    {item.branch_name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">MdoCode</span>
              <input
                type="text"
                readOnly
                value={mdoCode}
                placeholder="ALN-RouteCode-FinYear-OrderNo"
                className={readOnlyClass}
              />
            </label>

            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Billing Party</span>
              <select
                required
                value={form.billing_party_id}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, billing_party_id: e.target.value }))
                }
                className={inputClass}
              >
                <option value="">Select billing party</option>
                {customers.map((item) => (
                  <option key={`bill-${item.customer_id}`} value={item.customer_id}>
                    {item.branch_name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Sending Party</span>
              <select
                required
                value={form.sending_party_id}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, sending_party_id: e.target.value }))
                }
                className={inputClass}
              >
                <option value="">Select sending party</option>
                {customers.map((item) => (
                  <option key={`send-${item.customer_id}`} value={item.customer_id}>
                    {item.branch_name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Patient Name</span>
              <input
                type="text"
                required
                maxLength={150}
                value={form.patient_name}
                onChange={(e) => setForm((prev) => ({ ...prev, patient_name: e.target.value }))}
                className={inputClass}
              />
            </label>

            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">
                Work Received Date (Start Production Date)
              </span>
              <input
                type="date"
                required
                value={form.work_received_date}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, work_received_date: e.target.value }))
                }
                className={inputClass}
              />
            </label>

            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">
                Completion Date (Scheduler Phase)
              </span>
              <input
                type="date"
                required
                value={form.completion_date}
                onChange={(e) => setForm((prev) => ({ ...prev, completion_date: e.target.value }))}
                className={inputClass}
              />
            </label>

            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Entry Mode</span>
              <input
                type="text"
                readOnly
                value={editingItem?.entry_mode || "Manual"}
                className={readOnlyClass}
              />
            </label>

            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Status</span>
              <input
                type="text"
                readOnly
                value={editingItem?.status || "Active"}
                className={readOnlyClass}
              />
            </label>

            {editingItem?.source_work_no ? (
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-slate-700">Case (Study Code)</span>
                <input
                  type="text"
                  readOnly
                  value={editingItem.source_work_no}
                  className={readOnlyClass}
                />
              </label>
            ) : null}
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-medium text-slate-800">Details</h2>
              <p className="text-xs text-slate-500">
                {taxSummary} Qty is always 1; Amount is the Phase Amount from the Scheduler tab.
              </p>
            </div>
            <button
              type="button"
              onClick={addLine}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Add
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full table-fixed text-sm">
              <colgroup>
                <col className="w-[9%]" />
                <col className="w-[8%]" />
                <col className="w-[16%]" />
                <col className="w-[12%]" />
                <col className="w-[5%]" />
                <col className="w-[11%]" />
                <col className="w-[10%]" />
                <col className="w-[9%]" />
                <col className="w-[10%]" />
                <col className="w-[10%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-slate-200 text-left whitespace-nowrap">
                  <th className="px-1 py-2 font-semibold text-slate-700">Phase</th>
                  <th className="px-1 py-2 font-semibold text-slate-700">Type</th>
                  <th className="px-1 py-2 font-semibold text-slate-700">Work</th>
                  <th className="px-1 py-2 font-semibold text-slate-700">Quality</th>
                  <th className="px-1 py-2 font-semibold text-slate-700">Qty</th>
                  <th className="px-1 py-2 font-semibold text-slate-700">Amount</th>
                  <th className="px-1 py-2 font-semibold text-slate-700">Base</th>
                  <th className="px-1 py-2 font-semibold text-slate-700">Tax</th>
                  <th className="px-1 py-2 font-semibold text-slate-700">Total</th>
                  <th className="px-1 py-2" />
                </tr>
              </thead>
              <tbody>
                {form.details.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-2 py-4 text-slate-500">
                      No detail rows yet. Use Add to include one.
                    </td>
                  </tr>
                ) : (
                  form.details.map((line) => {
                    const part = splitTax(line.amount, line.qty, tax)
                    return (
                      <tr key={line.key} className="border-b border-slate-100">
                        <td className="px-1 py-2">
                          <select
                            value={line.phase_no}
                            onChange={(e) => updateLine(line.key, "phase_no", e.target.value)}
                            className={compactInputClass}
                            aria-label="Phase"
                          >
                            <option value="">Select</option>
                            {phaseOptions.map((number) => (
                              <option key={number} value={number}>
                                {`Phase ${number}`}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-1 py-2">
                          <select
                            value={line.work_type}
                            onChange={(e) => updateLine(line.key, "work_type", e.target.value)}
                            className={compactInputClass}
                            aria-label="Type"
                          >
                            {DETAIL_TYPES.map((type) => (
                              <option key={type} value={type}>
                                {type}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-1 py-2">
                          <select
                            value={line.work_id}
                            onChange={(e) => updateLine(line.key, "work_id", e.target.value)}
                            className={compactInputClass}
                            aria-label="Work"
                          >
                            <option value="">Select work</option>
                            {workOptions(line.work_id).map((work) => (
                              <option key={work.work_id} value={work.work_id}>
                                {work.work_name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-1 py-2">
                          <select
                            value={line.quality_type_id}
                            onChange={(e) =>
                              updateLine(line.key, "quality_type_id", e.target.value)
                            }
                            className={compactInputClass}
                            aria-label="Quality"
                          >
                            <option value="">Select quality</option>
                            {qualityTypes
                              .filter(
                                (quality) =>
                                  quality.status === "Active" ||
                                  String(quality.quality_type_id) ===
                                    String(line.quality_type_id),
                              )
                              .map((quality) => (
                                <option
                                  key={quality.quality_type_id}
                                  value={quality.quality_type_id}
                                >
                                  {quality.quality_name}
                                </option>
                              ))}
                          </select>
                        </td>
                        <td className="px-1 py-2">
                          <input
                            type="text"
                            readOnly
                            tabIndex={-1}
                            value="1"
                            className={`${compactInputClass} bg-slate-50 text-slate-800`}
                            aria-label="Qty"
                          />
                        </td>
                        <td className="px-1 py-2">
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={line.amount}
                            onChange={(e) => updateLine(line.key, "amount", e.target.value)}
                            className={compactInputClass}
                            aria-label="Amount"
                          />
                        </td>
                        <td className="px-1 py-2">
                          <input
                            type="text"
                            readOnly
                            tabIndex={-1}
                            value={money(part.taxable)}
                            className={`${compactInputClass} bg-slate-50 text-slate-800`}
                            aria-label="Base"
                          />
                        </td>
                        <td className="px-1 py-2">
                          <input
                            type="text"
                            readOnly
                            tabIndex={-1}
                            value={money(part.tax)}
                            className={`${compactInputClass} bg-slate-50 text-slate-800`}
                            aria-label="Tax"
                          />
                        </td>
                        <td className="px-1 py-2">
                          <input
                            type="text"
                            readOnly
                            tabIndex={-1}
                            value={money(part.total)}
                            className={`${compactInputClass} bg-slate-50 text-slate-800`}
                            aria-label="Total"
                          />
                        </td>
                        <td className="px-1 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => removeLine(line.key)}
                            className="rounded-md border border-red-200 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
              {form.details.length > 0 ? (
                <tfoot>
                  <tr className="border-t border-slate-200 font-medium text-slate-800">
                    <td colSpan={5} className="px-1 py-2 text-right">
                      Totals
                    </td>
                    <td className="px-1 py-2">{money(totals.amount)}</td>
                    <td className="px-1 py-2">{money(totals.taxable)}</td>
                    <td className="px-1 py-2">{money(totals.tax)}</td>
                    <td className="px-1 py-2">{money(totals.total)}</td>
                    <td />
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </div>
        </section>

        <div className="flex gap-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {saving ? "Saving..." : editingId ? "Update" : "Save"}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
          )}
        </div>
      </form>

      <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-medium text-slate-800">Aligner Work Scheduler List</h2>
          <form onSubmit={onSearchSubmit} className="flex gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by MdoCode, customer, patient"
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
                setPage(1)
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
                {[
                  "MdoCode",
                  "Customer Name",
                  "Patient Name",
                  "Work",
                  "Start Production",
                  "Completion",
                  "Phases",
                  "Total",
                  "Entry Mode",
                ].map((label) => (
                  <th key={label} className="px-3 py-2 text-left font-semibold text-slate-700">
                    {label}
                  </th>
                ))}
                <th className="px-3 py-2 text-right font-semibold text-slate-700">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-3 py-6 text-center text-slate-500">
                    Loading...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-3 py-6 text-center text-slate-500">
                    No aligner work schedules found.
                  </td>
                </tr>
              ) : (
                pageItems.map((item) => (
                  <tr key={item.aligner_scheduler_id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 text-slate-700">{item.mdo_code}</td>
                    <td className="px-3 py-2 text-slate-700">{item.customer_name || "-"}</td>
                    <td className="px-3 py-2 text-slate-700">{item.patient_name || "-"}</td>
                    <td className="px-3 py-2 text-slate-700">{item.work_name || "-"}</td>
                    <td className="px-3 py-2 text-slate-700">
                      {String(item.work_received_date || "").slice(0, 10)}
                    </td>
                    <td className="px-3 py-2 text-slate-700">
                      {String(item.completion_date || "").slice(0, 10)}
                    </td>
                    <td className="px-3 py-2 text-slate-700">
                      {item.details?.length
                        ? item.details.map((line) => `P${line.phase_no}`).join(", ")
                        : "—"}
                    </td>
                    <td className="px-3 py-2 text-slate-700">{money(item.grand_total)}</td>
                    <td className="px-3 py-2 text-slate-700">{item.entry_mode || "Manual"}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onEdit(item)}
                        className="mr-2 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(item)}
                        className="rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-slate-500">
            Showing {rangeStart}-{rangeEnd} of {items.length}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage(currentPage - 1)}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>
            {pageNumbers(currentPage, totalPages).map((number) => (
              <button
                key={number}
                type="button"
                onClick={() => setPage(number)}
                className={`rounded-md px-2.5 py-1.5 text-sm font-medium ${
                  number === currentPage
                    ? "bg-slate-900 text-white"
                    : "border border-slate-300 text-slate-700 hover:bg-slate-50"
                }`}
              >
                {number}
              </button>
            ))}
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage(currentPage + 1)}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
