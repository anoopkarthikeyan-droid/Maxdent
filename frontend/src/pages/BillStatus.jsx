import { useEffect, useState } from "react"
import { cancelBill, getBill, listBills } from "../api/billStatus"
import { listCustomers } from "../api/customers"
import ScheduleBillSheet from "../print/ScheduleBillSheet"

const fieldClass =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-slate-500"

function money(value) {
  const number = Number(value)
  return Number.isFinite(number) ? number.toFixed(2) : "0.00"
}

export default function BillStatus() {
  const [customers, setCustomers] = useState([])
  const [customerId, setCustomerId] = useState("")
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [items, setItems] = useState([])
  const [bill, setBill] = useState(null)
  const [loading, setLoading] = useState(false)
  const [printingId, setPrintingId] = useState(null)
  const [savingId, setSavingId] = useState(null)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  async function load(filters = { customerId, fromDate, toDate }) {
    setLoading(true)
    setError("")
    try {
      setItems(await listBills(filters))
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load({ customerId: "", fromDate: "", toDate: "" })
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

  function onSearch(event) {
    event.preventDefault()
    if (fromDate && toDate && fromDate > toDate) {
      setError("From date cannot be after To date.")
      return
    }
    setBill(null)
    setMessage("")
    load({ customerId, fromDate, toDate })
  }

  function onReset() {
    setCustomerId("")
    setFromDate("")
    setToDate("")
    setBill(null)
    setMessage("")
    load({ customerId: "", fromDate: "", toDate: "" })
  }

  async function onReprint(item) {
    setPrintingId(item.invoice_id)
    setError("")
    setMessage("")
    try {
      const data = await getBill(item.invoice_id)
      setBill(data)
      window.setTimeout(() => window.print(), 50)
    } catch (err) {
      setError(err.message)
    } finally {
      setPrintingId(null)
    }
  }

  async function onCancel(item) {
    const confirmed = window.confirm(
      `Cancel ${item.invoice_no}? The invoice number is kept as cancelled.`,
    )
    if (!confirmed) return
    setSavingId(item.invoice_id)
    setError("")
    setMessage("")
    try {
      const saved = await cancelBill(item.invoice_id)
      setMessage(`${saved.invoice_no} is cancelled. The invoice number is kept.`)
      if (bill?.invoice_no === item.invoice_no) {
        setBill(await getBill(item.invoice_id))
      }
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingId(null)
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Bill Status</h1>
        <p className="mt-1 text-sm text-slate-500">
          All invoices are listed here. Filter by customer and invoice date, reprint a bill
          copy, or cancel an invoice. A cancelled invoice keeps its invoice number.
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
        <form onSubmit={onSearch} className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <label className="block text-sm xl:col-span-2">
            <span className="mb-1 block font-medium text-slate-700">Customer</span>
            <select
              value={customerId}
              onChange={(event) => setCustomerId(event.target.value)}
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
            <span className="mb-1 block font-medium text-slate-700">From</span>
            <input
              type="date"
              value={fromDate}
              onChange={(event) => setFromDate(event.target.value)}
              className={fieldClass}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">To</span>
            <input
              type="date"
              value={toDate}
              onChange={(event) => setToDate(event.target.value)}
              className={fieldClass}
            />
          </label>
          <div className="flex items-end gap-2">
            <button
              type="submit"
              className="rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              Search
            </button>
            <button
              type="button"
              onClick={onReset}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Reset
            </button>
          </div>
        </form>

        <div className="mt-5 overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50">
              <tr>
                {["Invoice", "Date", "Customer", "Kind", "MDO Code", "Patient", "Payable", "Status", "Action"].map(
                  (heading) => (
                    <th
                      key={heading}
                      className={`px-3 py-2 font-semibold text-slate-700 ${
                        heading === "Action" || heading === "Payable" ? "text-right" : "text-left"
                      }`}
                    >
                      {heading}
                    </th>
                  ),
                )}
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
                    No invoices found.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const cancelled = item.invoice_status === "Cancelled"
                  const busy = savingId === item.invoice_id || printingId === item.invoice_id
                  return (
                    <tr key={item.invoice_id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 text-slate-700">{item.invoice_no}</td>
                      <td className="px-3 py-2 text-slate-700">
                        {String(item.invoice_date || "").slice(0, 10)}
                      </td>
                      <td className="px-3 py-2 text-slate-700">{item.customer_name}</td>
                      <td className="px-3 py-2 text-slate-700">
                        {item.source_kind === "Aligner" ? "Aligner" : "Work"}
                      </td>
                      <td className="px-3 py-2 text-slate-700">{item.mdo_code}</td>
                      <td className="px-3 py-2 text-slate-700">{item.patient_name || "—"}</td>
                      <td className="px-3 py-2 text-right text-slate-700">{money(item.payable_amount)}</td>
                      <td className="px-3 py-2 text-slate-700">{item.invoice_status}</td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onReprint(item)}
                          className="mr-2 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white disabled:opacity-60"
                        >
                          {printingId === item.invoice_id ? "Opening..." : "Reprint"}
                        </button>
                        <button
                          type="button"
                          disabled={busy || cancelled}
                          onClick={() => onCancel(item)}
                          className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white disabled:opacity-60"
                        >
                          {savingId === item.invoice_id ? "Cancelling..." : "Cancel"}
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {bill ? <ScheduleBillSheet bill={bill} /> : null}
    </div>
  )
}
