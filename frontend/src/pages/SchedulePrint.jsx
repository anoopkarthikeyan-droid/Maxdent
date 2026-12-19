import { useEffect, useRef, useState } from "react"
import { listCustomers } from "../api/customers"
import {
  generateScheduleInvoice,
  getSchedulePrint,
  listSchedulePrints,
} from "../api/schedulePrint"
import ScheduleBillSheet from "../print/ScheduleBillSheet"

const fieldClass =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-slate-500"

export default function SchedulePrint() {
  const [customers, setCustomers] = useState([])
  const [customerId, setCustomerId] = useState("")
  const [items, setItems] = useState([])
  const [checkedIds, setCheckedIds] = useState([])
  const [bill, setBill] = useState(null)
  const [loading, setLoading] = useState(false)
  const [preparing, setPreparing] = useState(false)
  const [saving, setSaving] = useState(false)
  const previewRequest = useRef(0)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [discountPercent, setDiscountPercent] = useState("")
  const [discountScope, setDiscountScope] = useState("Bill")
  const [discountLine, setDiscountLine] = useState("")
  const [courierCharge, setCourierCharge] = useState("")

  function itemKey(item) {
    return item.source_kind === "Aligner"
      ? `A-${item.aligner_detail_id}`
      : `W-${item.work_scheduler_detail_id}`
  }

  function detailId(item) {
    return item.source_kind === "Aligner"
      ? item.aligner_detail_id
      : item.work_scheduler_detail_id
  }

  function scheduleKey(item) {
    return `${item.source_kind || "Work"}:${item.scheduler_id}`
  }

  function quoteFrom(next = {}) {
    return {
      discountPercent: next.discountPercent ?? discountPercent,
      discountScope: next.discountScope ?? discountScope,
      discountLine: next.discountLine ?? discountLine,
      courierCharge: next.courierCharge ?? courierCharge,
    }
  }

  function showSavedQuote(data) {
    if (!data?.invoice_no) {
      setDiscountPercent("")
      setDiscountScope("Bill")
      setDiscountLine("")
      setCourierCharge("")
      return
    }
    setDiscountPercent(Number(data.discount_percent) ? String(data.discount_percent) : "")
    setDiscountScope(data.discount_scope || "Bill")
    const lineIndex = (data.lines || []).findIndex((line) => Number(line.discount_amount) > 0)
    setDiscountLine(data.discount_scope === "Line" && lineIndex >= 0 ? String(lineIndex + 1) : "")
    setCourierCharge(Number(data.courier_charge) ? String(data.courier_charge) : "")
  }

  async function load(nextCustomerId = customerId) {
    setLoading(true)
    setError("")
    try {
      setItems(await listSchedulePrints(nextCustomerId))
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load("")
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

  function rowsFor(keys, source = items) {
    const wanted = new Set(keys)
    return source.filter((item) => wanted.has(itemKey(item)))
  }

  function quoteFor(rows, base) {
    const quote = { ...base, detailIds: rows.map((row) => detailId(row)) }
    if (
      quote.discountScope === "Line" &&
      (!quote.discountLine || Number(quote.discountLine) > rows.length)
    ) {
      return { ...quote, discountPercent: "", discountLine: "" }
    }
    return quote
  }

  async function preview(keys, quote) {
    const requestId = previewRequest.current + 1
    previewRequest.current = requestId
    const rows = rowsFor(keys)
    if (!rows.length) {
      setBill(null)
      setPreparing(false)
      return
    }
    const schedules = new Set(rows.map((row) => scheduleKey(row)))
    if (schedules.size > 1) {
      setBill(null)
      setPreparing(false)
      setError("Choose lines from the same schedule.")
      return
    }
    setPreparing(true)
    setError("")
    try {
      const data = await getSchedulePrint(
        rows[0].scheduler_id,
        quoteFor(rows, quote),
        rows[0].source_kind || "Work",
      )
      if (requestId !== previewRequest.current) return
      setBill(data)
    } catch (err) {
      if (requestId !== previewRequest.current) return
      setBill(null)
      setError(err.message)
    } finally {
      if (requestId === previewRequest.current) setPreparing(false)
    }
  }

  function onCustomerChange(nextCustomerId) {
    previewRequest.current += 1
    setCustomerId(nextCustomerId)
    setCheckedIds([])
    setBill(null)
    setMessage("")
    showSavedQuote(null)
    load(nextCustomerId)
  }

  function changeSelection(nextIds, quote) {
    setCheckedIds(nextIds)
    setMessage("")
    if (bill?.invoice_no) showSavedQuote(null)
    preview(nextIds, quote)
  }

  function onToggle(key) {
    const nextIds = checkedIds.includes(key)
      ? checkedIds.filter((id) => id !== key)
      : [...checkedIds, key]
    const quote = bill?.invoice_no
      ? { discountPercent: "", discountScope: "Bill", discountLine: "", courierCharge: "" }
      : quoteFrom()
    changeSelection(nextIds, quote)
  }

  function onToggleAll() {
    const nextIds =
      items.length > 0 && items.every((item) => checkedIds.includes(itemKey(item)))
        ? []
        : items.map((item) => itemKey(item))
    const quote = bill?.invoice_no
      ? { discountPercent: "", discountScope: "Bill", discountLine: "", courierCharge: "" }
      : quoteFrom()
    changeSelection(nextIds, quote)
  }

  async function applyQuote(next) {
    if (!checkedIds.length || bill?.invoice_no) return
    preview(checkedIds, next)
  }

  function onDiscountPercent(value) {
    setDiscountPercent(value)
    const next = quoteFrom({ discountPercent: value })
    if (next.discountScope === "Line" && value && !next.discountLine) return
    applyQuote(next)
  }

  function onDiscountScope(value) {
    setDiscountScope(value)
    if (value !== "Line") setDiscountLine("")
    const next = quoteFrom({
      discountScope: value,
      discountLine: value === "Line" ? discountLine : "",
    })
    if (value === "Line" && next.discountPercent && !next.discountLine) return
    applyQuote(next)
  }

  function onDiscountLine(value) {
    setDiscountLine(value)
    applyQuote(quoteFrom({ discountLine: value }))
  }

  function onCourier(value) {
    setCourierCharge(value)
    applyQuote(quoteFrom({ courierCharge: value }))
  }

  async function onGenerate() {
    if (!bill) return
    const alignerBill = (bill.source_kind || "Work") === "Aligner"
    const scheduleLines = items.filter(
      (item) =>
        scheduleKey(item) === `${bill.source_kind || "Work"}:${bill.scheduler_id}`,
    )
    if (!alignerBill) {
      const missing = scheduleLines.filter((item) => !checkedIds.includes(itemKey(item)))
      if (missing.length) {
        setError(
          `Invoice ${bill.mdo_code} together. Tick every work and seperate appliance on that schedule.`,
        )
        return
      }
    }
    const quote = quoteFrom()
    if (quote.discountScope === "Line" && Number(quote.discountPercent) > 0 && !quote.discountLine) {
      setError("Select the work for the discount.")
      return
    }
    setSaving(true)
    setError("")
    setMessage("")
    try {
      const saved = await generateScheduleInvoice(
        bill.scheduler_id,
        {
          ...quote,
          detailIds: bill.lines
            .map((line) =>
              alignerBill ? line.aligner_detail_id : line.work_scheduler_detail_id,
            )
            .filter((id) => id),
        },
        bill.source_kind || "Work",
      )
      showSavedQuote(saved)
      setBill(saved)
      setCheckedIds([])
      setMessage(`Invoice ${saved.invoice_no} generated for ${saved.mdo_code}.`)
      await load(customerId)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  function onBillCopy() {
    if (!bill?.invoice_no) return
    window.print()
  }

  const selectedRows = rowsFor(checkedIds)
  const sameSchedule = new Set(selectedRows.map((row) => scheduleKey(row))).size <= 1
  const header = bill || (sameSchedule ? selectedRows[0] : null)
  const allChecked =
    items.length > 0 && items.every((item) => checkedIds.includes(itemKey(item)))
  const scheduleLines = bill
    ? items.filter(
        (item) =>
          scheduleKey(item) === `${bill.source_kind || "Work"}:${bill.scheduler_id}`,
      )
    : []
  const alignerBill = (bill?.source_kind || "Work") === "Aligner"
  const invoiceTogether = alignerBill
    ? checkedIds.length > 0
    : scheduleLines.length > 0 &&
      scheduleLines.every((item) => checkedIds.includes(itemKey(item)))

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Schedule Print</h1>
        <p className="mt-1 text-sm text-slate-500">
          Completed Work schedules and completed Aligner phases wait here for an invoice.
          Work schedules still need every work and every Seperate appliance completed, then
          one invoice for all of those lines together. Aligner phases can be invoiced as
          soon as they are completed, one phase or several at a time. Customer, billing, and
          sending addresses come from Customer Master. A billing party with a GST number is
          B2B. Without one, the bill is B2C. Tax is inclusive or exclusive from the customer.
          Amounts are in the customer's currency. A discount can apply to one line or the
          full bill. Courier charge is entered here and shown above the invoice amount.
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
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">Customer</span>
            <select
              value={customerId}
              onChange={(event) => onCustomerChange(event.target.value)}
              className={fieldClass}
            >
              <option value="">All customers</option>
              {customers.map((customer) => (
                <option key={customer.customer_id} value={customer.customer_id}>
                  {customer.branch_name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">Billing Name</span>
            <input
              readOnly
              value={header?.billing_name || ""}
              placeholder="Select a schedule"
              className={`${fieldClass} bg-slate-50`}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">Sending Party</span>
            <input
              readOnly
              value={header?.sending_party_name || ""}
              placeholder="Select a schedule"
              className={`${fieldClass} bg-slate-50`}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">Customer address</span>
            <input
              readOnly
              value={header?.customer_address || ""}
              placeholder="From customer master"
              className={`${fieldClass} bg-slate-50`}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">Billing address</span>
            <input
              readOnly
              value={header?.address || ""}
              placeholder="From customer master"
              className={`${fieldClass} bg-slate-50`}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">Sending address</span>
            <input
              readOnly
              value={header?.sending_address || ""}
              placeholder="From customer master"
              className={`${fieldClass} bg-slate-50`}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">Currency</span>
            <input
              readOnly
              value={bill?.currency_name || ""}
              placeholder="From customer master"
              className={`${fieldClass} bg-slate-50`}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">Courier charge</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={courierCharge}
              disabled={Boolean(bill?.invoice_no)}
              onChange={(event) => onCourier(event.target.value)}
              placeholder="Added above the invoice amount"
              className={fieldClass}
            />
          </label>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className="w-10 px-3 py-2 text-left">
                  <input
                    type="checkbox"
                    aria-label="Select all works"
                    checked={allChecked}
                    onChange={onToggleAll}
                    disabled={loading || items.length === 0}
                    className="h-4 w-4 accent-slate-900"
                  />
                </th>
                {["MDO Code", "Patient", "Kind", "Work", "Arch", "Qty", "Bill", "Tax"].map((heading) => (
                  <th key={heading} className="px-3 py-2 text-left font-semibold text-slate-700">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-3 py-6 text-center text-slate-500">
                    Loading...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-3 py-6 text-center text-slate-500">
                    No completed work is waiting for an invoice.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const key = itemKey(item)
                  const checked = checkedIds.includes(key)
                  const aligner = item.source_kind === "Aligner"
                  return (
                    <tr key={key} className={checked ? "bg-slate-100" : "hover:bg-slate-50"}>
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          aria-label={`Select ${item.work_no}${item.work_name ? ` ${item.work_name}` : ""}`}
                          checked={checked}
                          onChange={() => onToggle(key)}
                          className="h-4 w-4 accent-slate-900"
                        />
                      </td>
                      <td className="px-3 py-2 text-slate-700">{item.mdo_code}</td>
                      <td className="px-3 py-2 text-slate-700">{item.patient_name || "—"}</td>
                      <td className="px-3 py-2 text-slate-700">
                        {aligner ? "Aligner" : "Work"}
                      </td>
                      <td className="px-3 py-2 text-slate-700">
                        {item.work_no}
                        {item.work_name ? ` · ${item.work_name}` : ""}
                      </td>
                      <td className="px-3 py-2 text-slate-700">{item.arch}</td>
                      <td className="px-3 py-2 text-slate-700">{item.qty}</td>
                      <td className="px-3 py-2 text-slate-700">{item.bill_type}</td>
                      <td className="px-3 py-2 text-slate-700">{item.tax_mode}</td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm text-slate-500">
          {preparing
            ? "Preparing the selected works..."
            : checkedIds.length
              ? `${checkedIds.length} work${checkedIds.length === 1 ? "" : "s"} selected for the bill.`
              : "Tick the works to include on the bill."}
        </p>
      </section>

      {bill ? (
        <section className="space-y-3">
          <div className="grid gap-3 rounded-lg border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-2 xl:grid-cols-4">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Discount %</span>
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={discountPercent}
                disabled={Boolean(bill.invoice_no)}
                onChange={(event) => onDiscountPercent(event.target.value)}
                className={fieldClass}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Discount applies to</span>
              <select
                value={discountScope}
                disabled={Boolean(bill.invoice_no)}
                onChange={(event) => onDiscountScope(event.target.value)}
                className={fieldClass}
              >
                <option value="Bill">Full bill</option>
                <option value="Line">Single work</option>
              </select>
            </label>
            {discountScope === "Line" ? (
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-slate-700">Work</span>
                <select
                  value={discountLine}
                  disabled={Boolean(bill.invoice_no)}
                  onChange={(event) => onDiscountLine(event.target.value)}
                  className={fieldClass}
                >
                  <option value="">Select work</option>
                  {bill.lines.map((line, index) => (
                    <option key={`${line.work_no}-${index}`} value={String(index + 1)}>
                      {line.work_no}
                      {line.work_name ? ` · ${line.work_name}` : ""}
                      {line.arch ? ` · ${line.arch}` : ""}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-600">
              {bill.bill_type === "B2B"
                ? `B2B because ${bill.billing_name} has GST ${bill.billing_gst_no}.`
                : `B2C because ${bill.billing_name} has no GST number.`}{" "}
              Tax is {bill.tax_mode.toLowerCase()} for {bill.customer_name}.
              {bill.invoice_no || invoiceTogether
                ? ""
                : alignerBill
                  ? ` Select the completed phases on ${bill.mdo_code} to invoice.`
                  : ` Tick every work and seperate appliance on ${bill.mdo_code} before generating the invoice.`}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={saving || Boolean(bill.invoice_no) || !invoiceTogether}
                onClick={onGenerate}
                className="rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {bill.invoice_no ? bill.invoice_no : saving ? "Generating..." : "Generate Invoice"}
              </button>
              <button
                type="button"
                disabled={!bill.invoice_no}
                onClick={onBillCopy}
                className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Bill Copy
              </button>
            </div>
          </div>
          <ScheduleBillSheet bill={bill} />
        </section>
      ) : null}
    </div>
  )
}
