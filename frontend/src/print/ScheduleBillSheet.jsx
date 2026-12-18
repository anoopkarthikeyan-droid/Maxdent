import { useEffect, useLayoutEffect, useRef, useState } from "react"
import QRCode from "qrcode"

const PAGE_HEIGHT = "268mm"

const BELOW_TWENTY = [
  "Zero",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
]
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"]

function money(value) {
  const number = Number(value)
  return Number.isFinite(number) ? number.toFixed(2) : "0.00"
}

function twoDigits(value) {
  if (value < 20) return BELOW_TWENTY[value]
  const ten = Math.floor(value / 10)
  const one = value % 10
  return one ? `${TENS[ten]} ${BELOW_TWENTY[one]}` : TENS[ten]
}

function threeDigits(value) {
  if (value < 100) return twoDigits(value)
  const hundred = Math.floor(value / 100)
  const rest = value % 100
  return rest
    ? `${BELOW_TWENTY[hundred]} Hundred ${twoDigits(rest)}`
    : `${BELOW_TWENTY[hundred]} Hundred`
}

function integerWords(value) {
  if (value === 0) return "Zero"
  const parts = []
  const crore = Math.floor(value / 10000000)
  let rest = value % 10000000
  const lakh = Math.floor(rest / 100000)
  rest %= 100000
  const thousand = Math.floor(rest / 1000)
  rest %= 1000
  if (crore) parts.push(`${threeDigits(crore)} Crore`)
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`)
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`)
  if (rest) parts.push(threeDigits(rest))
  return parts.join(" ")
}

function amountInWords(value, currency) {
  const number = Number(value)
  const safe = Number.isFinite(number) ? Math.abs(number) : 0
  const whole = Math.floor(safe + 1e-8)
  const fraction = Math.round((safe - whole) * 100)
  const major = integerWords(whole)
  const name = currency || "INR"
  if (name === "INR") {
    return fraction
      ? `Rupees ${major} and Paise ${integerWords(fraction)} Only`
      : `Rupees ${major} Only`
  }
  return fraction
    ? `${name} ${major} and Cents ${integerWords(fraction)} Only`
    : `${name} ${major} Only`
}

function formatDate(value) {
  const text = String(value || "").slice(0, 10)
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return ""
  return `${match[3]}-${match[2]}-${match[1]}`
}

function invoiceQrText(bill, dated, payable) {
  return [
    bill.invoice_no || "PREVIEW",
    dated,
    bill.mdo_code || "",
    bill.customer_name || "",
    bill.bill_type || "",
    `${bill.currency_name || ""} ${money(payable)}`.trim(),
  ].join("|")
}

function invoiceDate(bill) {
  const saved = formatDate(bill.invoice_date)
  if (saved) return saved
  const today = new Date()
  const day = String(today.getDate()).padStart(2, "0")
  const month = String(today.getMonth() + 1).padStart(2, "0")
  return `${day}-${month}-${today.getFullYear()}`
}

function Field({ label, value, detail }) {
  return (
    <div className="schedule-bill-field">
      <span>{label}</span>
      <strong>{value || "—"}</strong>
      {detail ? <p>{detail}</p> : null}
    </div>
  )
}

function taxRows(bill) {
  const rows = []
  if (Number(bill.cgst_percent) > 0 || Number(bill.cgst_amount) > 0) {
    rows.push([`CGST ${money(bill.cgst_percent)}%`, bill.cgst_amount])
  }
  if (Number(bill.sgst_percent) > 0 || Number(bill.sgst_amount) > 0) {
    rows.push([`SGST ${money(bill.sgst_percent)}%`, bill.sgst_amount])
  }
  if (Number(bill.igst_percent) > 0 || Number(bill.igst_amount) > 0) {
    rows.push([`IGST ${money(bill.igst_percent)}%`, bill.igst_amount])
  }
  return rows
}

export default function ScheduleBillSheet({ bill }) {
  const dated = bill ? invoiceDate(bill) : ""
  const payable = bill ? (bill.payable_amount ?? bill.total_amount) : 0
  const qrText = bill ? invoiceQrText(bill, dated, payable) : ""
  const [qrUrl, setQrUrl] = useState("")
  const billRef = useRef(null)
  const [blankCount, setBlankCount] = useState(0)
  const [pageCapacity, setPageCapacity] = useState(0)
  const lineCount = bill?.lines?.length || 0

  useLayoutEffect(() => {
    const billEl = billRef.current
    if (!billEl) return undefined
    const probe = document.createElement("div")
    probe.style.cssText = `position:absolute;visibility:hidden;height:${PAGE_HEIGHT};width:0`
    document.body.appendChild(probe)
    const pagePx = probe.offsetHeight
    probe.remove()
    const previousMin = billEl.style.minHeight
    billEl.style.minHeight = "0"
    const naturalHeight = billEl.offsetHeight
    billEl.style.minHeight = previousMin
    const rows = [...billEl.querySelectorAll(".schedule-bill-lines tbody tr")]
    const rowPx = rows[0]?.getBoundingClientRect().height || 0
    if (!rowPx) return undefined
    const rowsHeight = rows.reduce((sum, row) => sum + row.getBoundingClientRect().height, 0)
    const chrome = naturalHeight - rowsHeight
    const capacity = Math.max(lineCount, Math.floor((pagePx - chrome - 12) / rowPx))
    const nextBlanks = Math.max(0, capacity - lineCount)
    setPageCapacity(capacity)
    setBlankCount((current) => (current === nextBlanks ? current : nextBlanks))
    return undefined
  }, [bill, lineCount, qrUrl, dated, payable])

  useEffect(() => {
    if (!qrText) {
      setQrUrl("")
      return undefined
    }
    let active = true
    QRCode.toDataURL(qrText, { margin: 1, width: 180, errorCorrectionLevel: "M" })
      .then((url) => {
        if (active) setQrUrl(url)
      })
      .catch(() => {
        if (active) setQrUrl("")
      })
    return () => {
      active = false
    }
  }, [qrText])

  if (!bill) return null
  const taxes = taxRows(bill)

  return (
    <div className="schedule-bill-sheet">
      <article ref={billRef} className="schedule-bill" data-page-items={pageCapacity}>
        <header className="schedule-bill-top">
          <div className="schedule-bill-title">
            <p className="schedule-bill-kicker">
              {bill.invoice_status === "Cancelled"
                ? "Cancelled"
                : bill.invoice_no
                  ? "Bill Copy"
                  : "Preview"}
            </p>
            <h1>Tax Invoice</h1>
            <p className="schedule-bill-code">
              {bill.source_kind === "Aligner" ? "Aligner · " : ""}
              {bill.bill_type} · {bill.tax_mode} tax
            </p>
          </div>
          <div className="schedule-bill-number">
            <div>
              <span>Invoice No</span>
              <strong>{bill.invoice_no || "Not generated"}</strong>
            </div>
            <div>
              <span>Invoice Date</span>
              <strong>{dated}</strong>
            </div>
          </div>
          <div className="schedule-bill-qr">
            <span>QR Code</span>
            {qrUrl ? (
              <img src={qrUrl} alt={`QR code for ${bill.invoice_no || bill.mdo_code}`} />
            ) : null}
          </div>
        </header>

        <section className="schedule-bill-parties">
          <div className="schedule-bill-section">
            <span>From</span>
            <strong>{bill.supplier_name}</strong>
            <p>{bill.supplier_address || "—"}</p>
            <p className="schedule-bill-gst">
              <span>Company GST No</span>
              {bill.supplier_gst_no || "—"}
            </p>
          </div>
          <div className="schedule-bill-grid">
            <Field label="Customer" value={bill.customer_name} detail={bill.customer_address} />
            {bill.bill_type === "B2B" ? (
              <Field label="Customer GST No" value={bill.billing_gst_no} />
            ) : null}
            <Field label="Billing Name" value={bill.billing_name} detail={bill.address} />
            <Field
              label="Sending Party"
              value={bill.sending_party_name}
              detail={bill.sending_address}
            />
          </div>
        </section>
        <div className="schedule-bill-meta">
          <Field label="Currency" value={bill.currency_name} />
          <Field label="Patient" value={bill.patient_name} />
          <Field label="MDO Code" value={bill.mdo_code} />
          <Field
            label="Received / Completion"
            value={`${formatDate(bill.work_received_date) || "—"} / ${
              formatDate(bill.completion_date) || "—"
            }`}
          />
        </div>

        <table className="schedule-bill-lines">
          <thead>
            <tr>
              <th>Work</th>
              <th>Quality</th>
              <th>Arch</th>
              <th className="num">Qty</th>
              <th className="num">Rate</th>
              <th className="num">Amount</th>
              <th className="num">Discount</th>
            </tr>
          </thead>
          <tbody>
            {bill.lines.map((line, index) => (
              <tr key={`${line.work_no}-${index}`}>
                <td>
                  {bill.source_kind === "Aligner" ? "Aligner · " : ""}
                  {line.work_no}
                  {line.work_name ? ` · ${line.work_name}` : ""}
                </td>
                <td>{line.quality_name || "—"}</td>
                <td>{line.arch}</td>
                <td className="num">{line.qty}</td>
                <td className="num">{money(line.rate)}</td>
                <td className="num">{money(line.amount)}</td>
                <td className="num">
                  {Number(line.discount_amount) > 0
                    ? `${money(line.discount_percent)}% · ${money(line.discount_amount)}`
                    : "—"}
                </td>
              </tr>
            ))}
            {Array.from({ length: blankCount }, (_, index) => (
              <tr key={`blank-${index}`} className="schedule-bill-blank">
                <td>&nbsp;</td>
                <td />
                <td />
                <td />
                <td />
                <td />
                <td />
              </tr>
            ))}
          </tbody>
        </table>

        <div className="schedule-bill-bottom">
        <section className="schedule-bill-close">
          <div className="schedule-bill-words">
            <span>Amount in words</span>
            <strong>{amountInWords(payable, bill.currency_name)}</strong>
          </div>
          <div className="schedule-bill-dated">
            <span>Invoice date</span>
            <strong>{dated}</strong>
          </div>
          <div className="schedule-bill-sign">
            <span>For {bill.supplier_name}</span>
            <div className="schedule-bill-sign-line">
              <strong>Authorized Signatory</strong>
            </div>
          </div>
        </section>
        <section className="schedule-bill-totals">
          {Number(bill.discount_amount) > 0 ? (
            <div>
              <span>
                Discount {money(bill.discount_percent)}%
                {bill.discount_scope === "Line"
                  ? ` on ${bill.discount_work_no || "one work"}`
                  : " on full bill"}
              </span>
              <strong>-{money(bill.discount_amount)}</strong>
            </div>
          ) : null}
          <div>
            <span>Taxable value</span>
            <strong>{money(bill.taxable_amount)}</strong>
          </div>
          {taxes.map(([label, amount]) => (
            <div key={label}>
              <span>{label}</span>
              <strong>{money(amount)}</strong>
            </div>
          ))}
          <div>
            <span>Courier charge</span>
            <strong>
              {bill.currency_name ? `${bill.currency_name} ` : ""}
              {money(bill.courier_charge)}
            </strong>
          </div>
          <div className="schedule-bill-grand">
            <span>Invoice amount</span>
            <strong>
              {bill.currency_name ? `${bill.currency_name} ` : ""}
              {money(bill.total_amount)}
            </strong>
          </div>
          <div className="schedule-bill-payable">
            <span>Amount payable</span>
            <strong>
              {bill.currency_name ? `${bill.currency_name} ` : ""}
              {money(payable)}
            </strong>
          </div>
        </section>
        </div>
      </article>
    </div>
  )
}
