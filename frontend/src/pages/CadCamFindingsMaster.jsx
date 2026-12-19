import { useEffect, useRef, useState } from "react"
import { useLocation, useNavigate, useParams } from "react-router-dom"
import {
  approveCadCamFindings,
  startCadCamProduction,
  deleteCadCamFindingFile,
  getCadCamFindings,
  saveCadCamFindings,
  uploadCadCamFindingFiles,
  verifyCadCamFindings,
} from "../api/cadCamFindings"
import { listAccessories } from "../api/accessories"
import { getCustomer } from "../api/customers"
import { getDistribution } from "../api/distributions"
import { listQualityTypes } from "../api/qualityTypes"
import { getScheduler } from "../api/schedulers"
import { listSections } from "../api/sections"
import { listTrayWorkDistributions } from "../api/trayWorkDistributions"
import { listTrayWorks } from "../api/trayWorks"
import { listWorks } from "../api/works"

const MAX_PHASES = 30
const MAX_SCHEDULE_ITEMS = 20
const emptyFiles = { image: [], video: [] }
const TABS = [
  { id: "findings", label: "Findings" },
  { id: "files", label: "Files" },
  { id: "phases", label: "Work and Tray Allocation" },
  { id: "summary", label: "Summary" },
  { id: "responses", label: "Client Responses" },
  { id: "scheduler", label: "Scheduler" },
]
export const CAD_TAB_IDS = ["findings", "files", "phases"]
export const CLIENT_TAB_IDS = ["summary", "responses", "scheduler"]

const FORWARD_OPTIONS = [
  "Client Section",
  "Cad Cam Section",
  "Finance",
  "Approval Authority",
  "No action",
]
const MAX_RESPONSES = 50

const emptyForm = {
  rotation: "",
  molar_relation: "",
  midline_shift: "",
  missing_teeth: "",
  caries_decay_root_stump: "",
  impaction: "",
  periodontal_status: "",
  ipr_requirement: "",
  ipr_doctor_approval: false,
  ipr_doctor_remark: "",
  extraction_requirement: "",
  extraction_doctor_approval: false,
  extraction_doctor_remark: "",
  implant_requirement: "",
  implant_doctor_approval: false,
  implant_doctor_remark: "",
  treatment_plan: "",
  total_phases: "",
  total_trays_upper: "",
  total_trays_lower: "",
  total_month: "",
  total_amount: "",
  section_id: "",
  billing_work_id: "",
  quality_type_id: "",
  phases: [],
  trays: [],
  responses: [],
}

let trayRowSeq = 1

function emptyTrayRow() {
  trayRowSeq += 1
  return {
    key: `tray-${trayRowSeq}`,
    tray_work_id: "",
    tray_work_name: "",
    upper: "",
    lower: "",
  }
}

function archCount(value) {
  const parsed = Number.parseInt(String(value ?? "").trim(), 10)
  if (!Number.isFinite(parsed) || parsed < 0) return 0
  return parsed
}

function trayArchTotals(trays = []) {
  return trays.reduce(
    (totals, row) => {
      totals.upper += archCount(row.upper)
      totals.lower += archCount(row.lower)
      return totals
    },
    { upper: 0, lower: 0 },
  )
}

function money(value) {
  const amount = Number(value)
  if (!Number.isFinite(amount)) return "0.00"
  return amount.toFixed(2)
}

function qualityRateField(qualityName) {
  const name = String(qualityName || "")
    .trim()
    .toLowerCase()
  if (name.includes("supreme plus")) return "supreme_plus_rate"
  if (name.includes("supreme")) return "supreme_rate"
  return "prime_rate"
}

function pickQualityRate(detail, qualityName) {
  if (!detail) return 0
  const field = qualityRateField(qualityName)
  const amount = Number(detail[field] || 0)
  return Number.isFinite(amount) ? amount : 0
}

function mapTrays(trays = []) {
  return trays.map((row, index) => ({
    key: `saved-${index + 1}-${row.tray_work_id}`,
    tray_work_id: row.tray_work_id ? String(row.tray_work_id) : "",
    tray_work_name: row.tray_work_name || "",
    upper: row.upper_text || "",
    lower: row.lower_text || "",
  }))
}

function withSection(nextForm, workRows) {
  const match = (workRows || []).find(
    (work) => String(work.work_id) === String(nextForm.billing_work_id),
  )
  return {
    ...nextForm,
    section_id: match?.section_id ? String(match.section_id) : "",
  }
}

function fromData(data = {}) {
  const phases = mapPhases(data.phases || [])
  const trays = mapTrays(data.trays || [])
  const trayTotals = trayArchTotals(trays)
  return {
    rotation: data.rotation || "",
    molar_relation: data.molar_relation || "",
    midline_shift: data.midline_shift || "",
    missing_teeth: data.missing_teeth || "",
    caries_decay_root_stump: data.caries_decay_root_stump || "",
    impaction: data.impaction || "",
    periodontal_status: data.periodontal_status || "",
    ipr_requirement: data.ipr_requirement || "",
    ipr_doctor_approval: Boolean(data.ipr_doctor_approval),
    ipr_doctor_remark: data.ipr_doctor_remark || "",
    extraction_requirement: data.extraction_requirement || "",
    extraction_doctor_approval: Boolean(data.extraction_doctor_approval),
    extraction_doctor_remark: data.extraction_doctor_remark || "",
    implant_requirement: data.implant_requirement || "",
    implant_doctor_approval: Boolean(data.implant_doctor_approval),
    implant_doctor_remark: data.implant_doctor_remark || "",
    treatment_plan: data.treatment_plan || "",
    total_phases: String(trayTotals.upper + trayTotals.lower),
    total_trays_upper: String(trayTotals.upper),
    total_trays_lower: String(trayTotals.lower),
    total_month: data.total_month || "",
    total_amount:
      data.total_amount != null && String(data.total_amount).trim() !== ""
        ? String(data.total_amount)
        : "",
    section_id: "",
    billing_work_id: data.billing_work_id ? String(data.billing_work_id) : "",
    quality_type_id: data.quality_type_id ? String(data.quality_type_id) : "",
    phases,
    trays,
    responses: mapResponses(data.responses || []),
  }
}

function todayIso() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, "0")
  const day = String(now.getDate()).padStart(2, "0")
  return `${now.getFullYear()}-${month}-${day}`
}

function emptyResponse() {
  return {
    response_date: todayIso(),
    remarks: "",
    our_action: "",
    forward_to: "No action",
  }
}

function mapResponses(rows = []) {
  return rows.map((row) => ({
    response_date: row.response_date ? String(row.response_date).slice(0, 10) : "",
    remarks: row.remarks || "",
    our_action: row.our_action || "",
    forward_to: FORWARD_OPTIONS.includes(row.forward_to) ? row.forward_to : "No action",
  }))
}

function phaseName(phaseNo) {
  return `Phase ${phaseNo}`
}

function emptyPhase(phaseNo) {
  return {
    phase_no: phaseNo,
    phase_name: phaseName(phaseNo),
    trays_upper_count: "",
    trays_lower_count: "",
    amount: "",
    amount_manual: false,
    scheduled_date: "",
    case_study_required: false,
    in_production: false,
    aligner_mdo_code: "",
    items: [],
  }
}

function mapPhases(phases = []) {
  return phases.slice(0, MAX_PHASES).map((row, index) => ({
    phase_no: index + 1,
    phase_name: row.phase_name || phaseName(index + 1),
    trays_upper_count: String(row.trays_upper_count ?? ""),
    trays_lower_count: String(row.trays_lower_count ?? ""),
    amount: formatAmount(row.amount),
    amount_manual: Boolean(row.amount_manual),
    scheduled_date: row.scheduled_date ? String(row.scheduled_date).slice(0, 10) : "",
    case_study_required: Boolean(row.case_study_required),
    in_production: Boolean(row.in_production),
    aligner_mdo_code: row.aligner_mdo_code || "",
    items: (row.items || []).map((item) => ({
      item_kind: item.item_kind === "other" ? "other" : "accessory",
      accessory_id: item.accessory_id || null,
      item_name: item.item_name || "",
      quantity: Number(item.quantity) || 1,
      free_of_cost: Boolean(item.free_of_cost),
    })),
  }))
}

function renumberPhases(phases = []) {
  return phases.map((row, index) => ({
    ...row,
    phase_no: index + 1,
    phase_name: phaseName(index + 1),
  }))
}

function autoAllocatePhaseAmounts(phases, workAmountValue) {
  // Phases flagged amount_manual keep their typed amount, and phases already in
  // production keep their locked amount; the rest share what is left of the Work
  // Amount evenly, with the last auto phase taking the remainder.
  const rows = phases || []
  const total = Math.max(0, Number(workAmountValue) || 0)
  const isFixed = (row) => row.amount_manual || row.in_production
  const manualSum = rows.reduce(
    (sum, row) => (isFixed(row) ? sum + (Number.parseFloat(row.amount || "0") || 0) : sum),
    0,
  )
  const autoIndexes = rows.reduce(
    (list, row, index) => (isFixed(row) ? list : [...list, index]),
    [],
  )
  if (!autoIndexes.length) return rows
  const remaining = Math.max(0, Math.round((total - manualSum) * 100) / 100)
  const evenShare = Math.round((remaining / autoIndexes.length) * 100) / 100
  let allocated = 0
  return rows.map((row, index) => {
    const autoPosition = autoIndexes.indexOf(index)
    if (autoPosition === -1) return row
    const share =
      autoPosition === autoIndexes.length - 1
        ? Math.max(0, Math.round((remaining - allocated) * 100) / 100)
        : evenShare
    allocated = Math.round((allocated + share) * 100) / 100
    return { ...row, amount: share.toFixed(2) }
  })
}

function formatAmount(value) {
  if (value === null || value === undefined || value === "") return ""
  const number = Number(value)
  if (!Number.isFinite(number) || number === 0) return ""
  return number.toFixed(2)
}

function optional(value) {
  const cleaned = String(value || "").trim()
  return cleaned || null
}

function Field({ label, className = "", children }) {
  return (
    <label className={`block text-sm ${className}`}>
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

function CheckField({ label, checked, onChange, className = "", disabled = false }) {
  return (
    <label className={`flex items-center gap-2 pb-1 text-sm ${className}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 shrink-0 rounded border-slate-300"
      />
      <span className="font-medium text-slate-700">{label}</span>
    </label>
  )
}

function RequirementBlock({
  title,
  valueKey,
  approvalKey,
  remarkKey,
  form,
  patch,
  inputClass,
  inline = false,
}) {
  const fields = (
    <>
      <Field label={title} className={inline ? "w-44 shrink-0" : ""}>
        <input
          type="text"
          value={form[valueKey]}
          onChange={(e) => patch({ [valueKey]: e.target.value })}
          className={inputClass}
        />
      </Field>
      <CheckField
        label="Approval From Doctor"
        checked={form[approvalKey]}
        onChange={(checked) => patch({ [approvalKey]: checked })}
        className={inline ? "h-[2.375rem] shrink-0 whitespace-nowrap pb-0" : ""}
      />
      <Field label="Doctor's Remark" className={inline ? "min-w-0 flex-1" : ""}>
        <input
          type="text"
          value={form[remarkKey]}
          onChange={(e) => patch({ [remarkKey]: e.target.value })}
          className={inputClass}
        />
      </Field>
    </>
  )

  return (
    <div className="rounded-md border border-slate-200 p-4">
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-700">
        {title}
      </h3>
      {inline ? (
        <div className="flex items-end gap-3">{fields}</div>
      ) : (
        <div className="grid gap-4">{fields}</div>
      )}
    </div>
  )
}

function FileBlock({
  kind,
  label,
  accept,
  video = false,
  files,
  uploading,
  onUpload,
  onDeleteFile,
  readOnly = false,
}) {
  const items = files[kind] || []
  return (
    <div className="rounded-md border border-slate-200 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-800">{label}</h3>
        {readOnly ? null : (
        <label className="cursor-pointer rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
          {uploading === kind ? "Uploading..." : "Add files"}
          <input
            type="file"
            multiple
            accept={accept}
            className="hidden"
            disabled={Boolean(uploading)}
            onChange={(e) => {
              onUpload(kind, e.target.files)
              e.target.value = ""
            }}
          />
        </label>
        )}
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-slate-500">No files uploaded.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <div key={item.file_id} className="rounded-md border border-slate-200 p-2">
              {video ? (
                <video
                  controls
                  src={item.file_path}
                  className="h-32 w-full rounded bg-black object-contain"
                />
              ) : (
                <img
                  src={item.file_path}
                  alt={item.original_name || label}
                  className="h-32 w-full rounded object-cover"
                />
              )}
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="truncate text-xs text-slate-600">
                  {item.original_name || "File"}
                </span>
                {readOnly ? null : (
                <button
                  type="button"
                  onClick={() => onDeleteFile(kind, item.file_id)}
                  className="rounded border border-red-200 px-2 py-0.5 text-xs text-red-700 hover:bg-red-50"
                >
                  Remove
                </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function scheduleItemKey(item) {
  const identity =
    item.item_kind === "accessory"
      ? `accessory:${item.accessory_id}`
      : `other:${String(item.item_name || "").trim().toLowerCase()}`
  return `${identity}:${item.free_of_cost ? "free" : "charge"}`
}

function mergeScheduleItem(items, nextItem) {
  const key = scheduleItemKey(nextItem)
  const existing = items.findIndex((item) => scheduleItemKey(item) === key)
  if (existing === -1) return [...items, nextItem]
  return items.map((item, index) =>
    index === existing
      ? { ...item, quantity: Math.min(9999, Number(item.quantity) + Number(nextItem.quantity)) }
      : item,
  )
}

function PhaseScheduleCard({
  phase,
  accessories,
  readOnly,
  inputClass,
  onChange,
  onRemove,
  isLast = false,
  canPush = false,
  pushing = false,
  onPush,
}) {
  const [kind, setKind] = useState("accessory")
  const [accessoryId, setAccessoryId] = useState("")
  const [otherName, setOtherName] = useState("")
  const [quantity, setQuantity] = useState("1")
  const [freeOfCost, setFreeOfCost] = useState(false)
  const [itemError, setItemError] = useState("")
  const items = phase.items || []

  function addItem() {
    const qty = Number.parseInt(quantity || "1", 10)
    if (!Number.isFinite(qty) || qty < 1) {
      setItemError("Enter a quantity of at least 1.")
      return
    }
    if (items.length >= MAX_SCHEDULE_ITEMS) {
      setItemError(`A phase can have up to ${MAX_SCHEDULE_ITEMS} items.`)
      return
    }
    let nextItem = null
    if (kind === "accessory") {
      const accessory = accessories.find((row) => String(row.accessory_id) === String(accessoryId))
      if (!accessory) {
        setItemError("Select an accessory.")
        return
      }
      nextItem = {
        item_kind: "accessory",
        accessory_id: accessory.accessory_id,
        item_name: accessory.accessory_name,
        quantity: qty,
        free_of_cost: freeOfCost,
      }
    } else {
      const name = otherName.trim()
      if (!name) {
        setItemError("Enter the other item name.")
        return
      }
      nextItem = {
        item_kind: "other",
        accessory_id: null,
        item_name: name,
        quantity: qty,
        free_of_cost: freeOfCost,
      }
    }
    setItemError("")
    onChange({ items: mergeScheduleItem(items, nextItem) })
    setAccessoryId("")
    setOtherName("")
    setQuantity("1")
    setFreeOfCost(false)
  }

  return (
    <div className="rounded-md border border-slate-200 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-800">
            {phase.phase_name || phaseName(phase.phase_no)}
          </h3>
          {phase.in_production ? (
            <p className="mt-2 text-xs font-medium text-emerald-700">
              In Production
              {phase.aligner_mdo_code ? ` · ${phase.aligner_mdo_code}` : ""}
              <span className="ml-1 font-normal text-slate-500">(locked)</span>
            </p>
          ) : canPush ? (
            <button
              type="button"
              disabled={pushing}
              onClick={onPush}
              className="mt-2 rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {pushing ? "Moving..." : "Move to Production"}
            </button>
          ) : null}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">Completion date</span>
            <input
              type="date"
              value={phase.scheduled_date || ""}
              disabled={readOnly}
              onChange={(event) => onChange({ scheduled_date: event.target.value })}
              className={inputClass}
            />
          </label>
          {readOnly || !onRemove ? null : (
            <button
              type="button"
              onClick={onRemove}
              className="rounded border border-red-200 px-2.5 py-2 text-xs text-red-700 hover:bg-red-50"
            >
              Remove phase
            </button>
          )}
        </div>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-4">
        <Field label="Upper trays">
          <input
            type="number"
            min="0"
            value={phase.trays_upper_count}
            disabled={readOnly}
            onChange={(event) => onChange({ trays_upper_count: event.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label="Lower trays">
          <input
            type="number"
            min="0"
            value={phase.trays_lower_count}
            disabled={readOnly}
            onChange={(event) => onChange({ trays_lower_count: event.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label="Phase amount">
          <input
            type="text"
            inputMode="decimal"
            value={phase.amount}
            disabled={readOnly}
            onChange={(event) => onChange({ amount: event.target.value })}
            className={inputClass}
          />
          <p className="mt-1 text-xs text-slate-500">
            {phase.amount_manual ? (
              <>
                <span className="font-medium text-amber-700">Manual amount</span>
                {readOnly ? null : (
                  <>
                    {" · "}
                    <button
                      type="button"
                      onClick={() => onChange({ amount: "" })}
                      className="text-slate-700 underline hover:text-slate-900"
                    >
                      Use auto
                    </button>
                  </>
                )}
              </>
            ) : (
              "Auto from Work Amount"
            )}
          </p>
        </Field>
        <div className="flex items-end">
          {isLast ? (
            <p className="pb-2 text-xs text-slate-500">Last phase — no next case study flag.</p>
          ) : (
            <CheckField
              label="Case study needed before next phase"
              checked={Boolean(phase.case_study_required)}
              disabled={readOnly}
              onChange={(checked) => onChange({ case_study_required: checked })}
            />
          )}
        </div>
      </div>
      <p className="mt-4 text-xs font-medium uppercase tracking-wide text-slate-500">
        Items besides trays
      </p>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500">No extra items for this phase.</p>
      ) : (
        <ul className="mt-2 space-y-1">
          {items.map((item, index) => {
            const accessory = accessories.find(
              (row) => String(row.accessory_id) === String(item.accessory_id),
            )
            const charge =
              item.item_kind === "accessory" && accessory
                ? Number(accessory.amount).toFixed(2)
                : "Charged"
            return (
            <li
              key={`${scheduleItemKey(item)}-${index}`}
              className="flex items-center justify-between gap-3 rounded-md bg-slate-50 px-3 py-1.5 text-sm"
            >
              <span className="text-slate-800">
                {item.item_name}
                {item.item_kind === "other" ? " (Other)" : ""} × {item.quantity}
                {" · "}
                {item.free_of_cost ? "Free" : charge}
              </span>
              {readOnly ? null : (
                <span className="flex items-center gap-2">
                  <label className="flex items-center gap-1 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(item.free_of_cost)}
                      onChange={(event) =>
                        onChange({
                          items: items.map((row, itemIndex) =>
                            itemIndex === index
                              ? { ...row, free_of_cost: event.target.checked }
                              : row,
                          ),
                        })
                      }
                      className="h-3.5 w-3.5 rounded border-slate-300"
                    />
                    Free
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({ items: items.filter((_, itemIndex) => itemIndex !== index) })
                    }
                    className="rounded border border-red-200 px-2 py-0.5 text-xs text-red-700 hover:bg-red-50"
                  >
                    Remove
                  </button>
                </span>
              )}
            </li>
            )
          })}
        </ul>
      )}
      {readOnly ? null : (
        <div className="mt-3 space-y-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setKind("accessory")}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                kind === "accessory"
                  ? "bg-slate-900 text-white"
                  : "border border-slate-300 text-slate-700"
              }`}
            >
              Accessory
            </button>
            <button
              type="button"
              onClick={() => setKind("other")}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                kind === "other"
                  ? "bg-slate-900 text-white"
                  : "border border-slate-300 text-slate-700"
              }`}
            >
              Other item
            </button>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {kind === "accessory" ? (
              <select
                value={accessoryId}
                onChange={(event) => setAccessoryId(event.target.value)}
                className={`${inputClass} sm:max-w-xs`}
              >
                <option value="">Select accessory</option>
                {accessories.map((accessory) => (
                  <option key={accessory.accessory_id} value={accessory.accessory_id}>
                    {accessory.accessory_name}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                maxLength={150}
                value={otherName}
                onChange={(event) => setOtherName(event.target.value)}
                placeholder="Item name"
                className={`${inputClass} sm:max-w-xs`}
              />
            )}
            <input
              type="number"
              min="1"
              step="1"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value.replace(/[^\d]/g, ""))}
              aria-label="Quantity"
              className={`${inputClass} sm:w-24`}
            />
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={freeOfCost}
                onChange={(event) => setFreeOfCost(event.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              Free of cost
            </label>
            <button
              type="button"
              onClick={addItem}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Add
            </button>
          </div>
          {itemError ? <p className="text-xs text-red-700">{itemError}</p> : null}
        </div>
      )}
    </div>
  )
}

export function FindingsForm({
  schedulerId,
  detailId,
  onClose,
  onSaved,
  readOnly = false,
  summaryEditable = false,
  caseName = "",
  tabIds = null,
  editableTabIds = [],
}) {
  const visibleTabs = tabIds ? TABS.filter((item) => tabIds.includes(item.id)) : TABS
  const initialTab =
    summaryEditable && visibleTabs.some((item) => item.id === "summary")
      ? "summary"
      : visibleTabs[0]?.id || "findings"
  const locked = (id) =>
    readOnly && !editableTabIds.includes(id) && !(id === "summary" && summaryEditable)
  const [form, setForm] = useState(emptyForm)
  const autoSyncPending = useRef(false)
  const [phasesAutoSynced, setPhasesAutoSynced] = useState(false)
  const [workNo, setWorkNo] = useState("")
  const [files, setFiles] = useState(emptyFiles)
  const [exists, setExists] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState("")
  const [tab, setTab] = useState(initialTab)
  const [works, setWorks] = useState([])
  const [sections, setSections] = useState([])
  const [trayWorks, setTrayWorks] = useState([])
  const [qualityTypes, setQualityTypes] = useState([])
  const [workRates, setWorkRates] = useState([])
  const [trayRates, setTrayRates] = useState([])
  const [distributionName, setDistributionName] = useState("")
  const [serverWorkAmount, setServerWorkAmount] = useState(0)
  const [serverTrayAmount, setServerTrayAmount] = useState(0)
  const [serverFinalAmount, setServerFinalAmount] = useState(0)
  const [findingsQualityName, setFindingsQualityName] = useState("")
  const [workApprovalStatus, setWorkApprovalStatus] = useState("Pending")
  const [verificationStatus, setVerificationStatus] = useState("Pending Verification")
  const [financeApprovalStatus, setFinanceApprovalStatus] = useState("Pending")
  const [financePendingCases, setFinancePendingCases] = useState([])
  const [schedulerStatus, setSchedulerStatus] = useState("Active")
  const [movingToProduction, setMovingToProduction] = useState(false)
  const [responseDraft, setResponseDraft] = useState(emptyResponse)
  const [approving, setApproving] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [accessories, setAccessories] = useState([])
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  const inputClass =
    "w-full rounded-md border border-slate-300 px-3 py-2 outline-none focus:border-slate-500"
  const compactInputClass =
    "w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm outline-none focus:border-slate-500"
  const trayTotals = trayArchTotals(form.trays)
  const totalTrays = trayTotals.upper + trayTotals.lower
  const selectedWork = works.find(
    (work) => String(work.work_id) === String(form.billing_work_id),
  )
  const selectedSection =
    sections.find((section) => String(section.section_id) === String(form.section_id)) ||
    sections.find(
      (section) => String(section.section_id) === String(selectedWork?.section_id || ""),
    )
  const selectedQuality = qualityTypes.find(
    (quality) => String(quality.quality_type_id) === String(form.quality_type_id),
  )
  const qualityLabel = selectedQuality?.quality_name || findingsQualityName || ""
  const clientWorkAmount = pickQualityRate(
    workRates.find((row) => String(row.work_id) === String(form.billing_work_id)),
    qualityLabel,
  )
  const clientTrayAmount = form.trays.reduce((sum, row) => {
    const qty = archCount(row.upper) + archCount(row.lower)
    if (!row.tray_work_id || qty <= 0) return sum
    const rate = pickQualityRate(
      trayRates.find((item) => String(item.tray_work_id) === String(row.tray_work_id)),
      qualityLabel,
    )
    return sum + rate * qty
  }, 0)
  // Use the higher of live client rates and findings API amounts so a
  // partial rate load cannot blank values the server already computed.
  const workAmount = Math.max(clientWorkAmount, serverWorkAmount)
  const totalTrayAmount = Math.max(clientTrayAmount, serverTrayAmount)
  // Final Amount starts blank. Distribution Work Rate and Total Tray Amount are
  // references only; the client executive enters the Final Amount.
  const parsedFinalAmount = Number.parseFloat(String(form.total_amount || "").trim())
  const finalAmountValue = Number.isFinite(parsedFinalAmount) ? parsedFinalAmount : 0
  // Work Amount display follows the editable Final Amount once set.
  const displayedWorkAmount = finalAmountValue
  const phaseTrayTotals = form.phases.reduce(
    (totals, row) => {
      totals.upper += Number.parseInt(row.trays_upper_count || "0", 10) || 0
      totals.lower += Number.parseInt(row.trays_lower_count || "0", 10) || 0
      totals.amount += Number.parseFloat(row.amount || "0") || 0
      return totals
    },
    { upper: 0, lower: 0, amount: 0 },
  )

  useEffect(() => {
    let cancelled = false

    async function load() {
      setLoading(true)
      setError("")
      setMessage("")
      setTab(initialTab)
      // Clear finalised UI until the fresh API status arrives (e.g. after Revert to CAD).
      setWorkApprovalStatus("Pending")
      setVerificationStatus("Pending Verification")
      try {
        const [data, workData, scheduler, sectionData, trayWorkData, qualityData] =
          await Promise.all([
            getCadCamFindings(schedulerId, detailId),
            listWorks(""),
            getScheduler(schedulerId),
            listSections(""),
            listTrayWorks(""),
            listQualityTypes(""),
          ])
        if (cancelled) return
        setSchedulerStatus(scheduler?.status || "Active")
        setWorks(workData || [])
        setSections(sectionData || [])
        setTrayWorks(trayWorkData || [])
        setQualityTypes(qualityData || [])
        setWorkNo(data.work_no || "")
        setExists(Boolean(data.exists))
        setWorkApprovalStatus(data.work_approval_status || "Pending")
        setVerificationStatus(data.initial_verification_status || "Pending Verification")
        setFinanceApprovalStatus(data.finance_approval_status || "Pending")
        setFinancePendingCases(data.finance_pending_cases || [])
        setResponseDraft(emptyResponse())
        setForm(withSection(fromData(data), workData))
        autoSyncPending.current = true
        setPhasesAutoSynced(false)
        setFiles({
          image: data.files?.image || [],
          video: data.files?.video || [],
        })
        setFindingsQualityName(data.quality_type_name || "")
        setServerWorkAmount(Number(data.work_amount) || 0)
        setServerTrayAmount(Number(data.total_tray_amount) || 0)
        setServerFinalAmount(Number(data.final_amount) || 0)
        setDistributionName(data.distribution_name || "")

        // Rate masters are optional; Summary already has server-computed amounts.
        let nextWorkRates = []
        let nextTrayRates = []
        let nextDistributionName = data.distribution_name || ""
        const customerId = data.customer_id || scheduler?.customer_id
        const distributionId = data.distribution_id
        try {
          const trayDistData = await listTrayWorkDistributions("").catch(() => [])
          let resolvedDistributionId = distributionId
          if (!resolvedDistributionId && customerId) {
            const customer = await getCustomer(customerId)
            resolvedDistributionId = customer?.distribution_id
            nextDistributionName =
              nextDistributionName || customer?.distribution_name || ""
          }
          if (resolvedDistributionId) {
            const distribution = await getDistribution(resolvedDistributionId)
            nextWorkRates = distribution?.details || []
            nextDistributionName =
              distribution?.distribution_name || nextDistributionName
            const trayDistribution = (trayDistData || []).find(
              (row) =>
                Number(row.distribution_id) === Number(resolvedDistributionId),
            )
            nextTrayRates = trayDistribution?.details || []
          }
        } catch {
          // Keep server-computed Summary amounts when rate lookup fails.
        }
        if (!cancelled) {
          setWorkRates(nextWorkRates)
          setTrayRates(nextTrayRates)
          if (nextDistributionName) setDistributionName(nextDistributionName)
        }
      } catch (err) {
        if (!cancelled) setError(err.message)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    async function refreshFinaliseStatus() {
      try {
        const [data, scheduler] = await Promise.all([
          getCadCamFindings(schedulerId, detailId),
          getScheduler(schedulerId),
        ])
        if (cancelled) return
        setWorkApprovalStatus(data.work_approval_status || "Pending")
        setVerificationStatus(data.initial_verification_status || "Pending Verification")
        setFinanceApprovalStatus(data.finance_approval_status || "Pending")
        setFinancePendingCases(data.finance_pending_cases || [])
        setSchedulerStatus(scheduler?.status || "Active")
        setExists(Boolean(data.exists))
      } catch {
        // Keep the form as-is if a background refresh fails.
      }
    }

    load()

    function onVisible() {
      if (document.visibilityState === "visible") refreshFinaliseStatus()
    }
    document.addEventListener("visibilitychange", onVisible)
    window.addEventListener("focus", onVisible)

    return () => {
      cancelled = true
      document.removeEventListener("visibilitychange", onVisible)
      window.removeEventListener("focus", onVisible)
    }
  }, [schedulerId, detailId, initialTab])

  // The Aligner schedule can be deleted elsewhere (returning the case from Production),
  // so re-read the study status each time the Scheduler tab is opened.
  useEffect(() => {
    if (tab !== "scheduler" || loading) return undefined
    let cancelled = false
    Promise.all([getScheduler(schedulerId), getCadCamFindings(schedulerId, detailId)])
      .then(([scheduler, data]) => {
        if (cancelled) return
        setSchedulerStatus(scheduler?.status || "Active")
        setFinanceApprovalStatus(data.finance_approval_status || "Pending")
        setFinancePendingCases(data.finance_pending_cases || [])
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [tab, loading, schedulerId, detailId])

  // After a case loads, show non-manual phase amounts calculated from Work Amount.
  // This only edits the form; nothing is saved until the user clicks Update.
  useEffect(() => {
    if (loading || !autoSyncPending.current) return
    if (locked("scheduler")) {
      autoSyncPending.current = false
      return
    }
    const parsed = Number.parseFloat(String(form.total_amount || "").trim())
    const source = Number.isFinite(parsed) ? parsed : 0
    if (!(source > 0)) return
    autoSyncPending.current = false
    if (!form.phases.length) return
    const next = autoAllocatePhaseAmounts(form.phases, source)
    const changed = next.some(
      (row, index) =>
        Math.abs(
          (Number.parseFloat(row.amount || "0") || 0) -
            (Number.parseFloat(form.phases[index].amount || "0") || 0),
        ) > 0.004,
    )
    if (!changed) return
    setForm((prev) => ({ ...prev, phases: next }))
    setPhasesAutoSynced(true)
  }, [loading, form.total_amount, form.phases])

  useEffect(() => {
    let cancelled = false
    listAccessories("")
      .then((rows) => {
        if (!cancelled) {
          setAccessories((rows || []).filter((row) => row.status === "Active"))
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  function patch(updates) {
    setForm((prev) => ({ ...prev, ...updates }))
  }

  function draftHasEntry(row) {
    return Boolean(
      String(row.remarks || "").trim() || String(row.our_action || "").trim(),
    )
  }

  function responsesToSave() {
    const rows = [...form.responses]
    if (draftHasEntry(responseDraft) && rows.length < MAX_RESPONSES) {
      rows.push(responseDraft)
    }
    return rows
  }

  function addResponse() {
    if (!draftHasEntry(responseDraft)) {
      setError("Enter remarks or our action, then click + More Response.")
      return
    }
    if (form.responses.length >= MAX_RESPONSES) return
    setError("")
    setForm((prev) => ({
      ...prev,
      responses: [...prev.responses, { ...responseDraft }],
    }))
    setResponseDraft(emptyResponse())
  }

  function removeResponse(index) {
    setForm((prev) => ({
      ...prev,
      responses: prev.responses.filter((_, rowIndex) => rowIndex !== index),
    }))
  }

  function onSectionChange(value) {
    setForm((prev) => {
      const selected = works.find((work) => String(work.work_id) === String(prev.billing_work_id))
      const keepWork = selected && String(selected.section_id) === String(value)
      return {
        ...prev,
        section_id: value,
        billing_work_id: keepWork ? prev.billing_work_id : "",
      }
    })
  }

  function addTrayRow() {
    setForm((prev) => ({ ...prev, trays: [...prev.trays, emptyTrayRow()] }))
  }

  function removeTrayRow(key) {
    setForm((prev) => ({
      ...prev,
      trays: prev.trays.filter((row) => row.key !== key),
    }))
  }

  function patchTray(key, field, value) {
    setForm((prev) => ({
      ...prev,
      trays: prev.trays.map((row) => (row.key === key ? { ...row, [field]: value } : row)),
    }))
  }

  function phaseAmountSource(totalAmountText) {
    const parsed = Number.parseFloat(String(totalAmountText || "").trim())
    return Number.isFinite(parsed) ? parsed : 0
  }

  function onFinalAmountChange(value) {
    setForm((prev) => ({
      ...prev,
      total_amount: value,
      phases: autoAllocatePhaseAmounts(prev.phases, phaseAmountSource(value)),
    }))
  }

  function onPhaseChange(index, updates) {
    setForm((prev) => {
      const nextUpdates = { ...updates }
      let recalc = false
      if ("amount" in updates) {
        const cleared = String(updates.amount ?? "").trim() === ""
        nextUpdates.amount_manual = !cleared
        recalc = cleared
      }
      const phases = prev.phases.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...nextUpdates } : row,
      )
      return {
        ...prev,
        phases: recalc
          ? autoAllocatePhaseAmounts(phases, phaseAmountSource(prev.total_amount))
          : phases,
      }
    })
  }

  function addPhase() {
    setForm((prev) => {
      if (prev.phases.length >= MAX_PHASES) return prev
      const phases = renumberPhases([...prev.phases, emptyPhase(prev.phases.length + 1)])
      return {
        ...prev,
        phases: autoAllocatePhaseAmounts(phases, phaseAmountSource(prev.total_amount)),
      }
    })
  }

  function removePhase(index) {
    setForm((prev) => {
      const phases = renumberPhases(prev.phases.filter((_, rowIndex) => rowIndex !== index))
      return {
        ...prev,
        phases: autoAllocatePhaseAmounts(phases, phaseAmountSource(prev.total_amount)),
      }
    })
  }

  function splitPhaseAmounts() {
    setForm((prev) => ({
      ...prev,
      phases: autoAllocatePhaseAmounts(
        prev.phases.map((row) => (row.in_production ? row : { ...row, amount_manual: false })),
        phaseAmountSource(prev.total_amount),
      ),
    }))
  }

  async function onUpload(kind, fileList) {
    if (!fileList?.length) return
    setUploading(kind)
    setError("")
    try {
      const uploaded = await uploadCadCamFindingFiles(
        schedulerId,
        detailId,
        kind,
        fileList,
      )
      setFiles((prev) => ({
        ...prev,
        [kind]: [...(prev[kind] || []), ...uploaded],
      }))
      setMessage("Files uploaded successfully.")
    } catch (err) {
      setError(err.message)
    } finally {
      setUploading("")
    }
  }

  async function onDeleteFile(kind, fileId) {
    setError("")
    try {
      await deleteCadCamFindingFile(schedulerId, detailId, fileId)
      setFiles((prev) => ({
        ...prev,
        [kind]: (prev[kind] || []).filter((item) => item.file_id !== fileId),
      }))
    } catch (err) {
      setError(err.message)
    }
  }

  function buildPayload() {
    const trayTotals = trayArchTotals(form.trays)
    const payload = {
      rotation: optional(form.rotation),
      molar_relation: optional(form.molar_relation),
      midline_shift: optional(form.midline_shift),
      missing_teeth: optional(form.missing_teeth),
      caries_decay_root_stump: optional(form.caries_decay_root_stump),
      impaction: optional(form.impaction),
      periodontal_status: optional(form.periodontal_status),
      ipr_requirement: optional(form.ipr_requirement),
      ipr_doctor_approval: Boolean(form.ipr_doctor_approval),
      ipr_doctor_remark: optional(form.ipr_doctor_remark),
      extraction_requirement: optional(form.extraction_requirement),
      extraction_doctor_approval: Boolean(form.extraction_doctor_approval),
      extraction_doctor_remark: optional(form.extraction_doctor_remark),
      implant_requirement: optional(form.implant_requirement),
      implant_doctor_approval: Boolean(form.implant_doctor_approval),
      implant_doctor_remark: optional(form.implant_doctor_remark),
      treatment_plan: optional(form.treatment_plan),
      number_of_phases: form.phases.length,
      total_phases: String(trayTotals.upper + trayTotals.lower),
      total_trays_upper: String(trayTotals.upper),
      total_trays_lower: String(trayTotals.lower),
      total_month: optional(form.total_month),
      // Persist the editable Final Amount. Leave it blank until the executive enters one.
      total_amount: optional(form.total_amount),
      billing_work_id: form.billing_work_id ? Number(form.billing_work_id) : null,
      quality_type_id: form.quality_type_id ? Number(form.quality_type_id) : null,
      trays: form.trays.flatMap((row) => {
        const upper = String(row.upper || "").trim()
        const lower = String(row.lower || "").trim()
        if (!row.tray_work_id && !upper && !lower) return []
        if (!row.tray_work_id) {
          throw new Error("Select a tray work on every tray detail row.")
        }
        return [
          {
            tray_work_id: Number(row.tray_work_id),
            upper_text: upper,
            lower_text: lower,
          },
        ]
      }),
      phases: form.phases.map((row, index) => ({
        phase_no: index + 1,
        phase_name: phaseName(index + 1),
        trays_upper_count: Number.parseInt(row.trays_upper_count || "0", 10) || 0,
        trays_lower_count: Number.parseInt(row.trays_lower_count || "0", 10) || 0,
        amount: Number.parseFloat(row.amount || "0") || 0,
        amount_manual: Boolean(row.amount_manual),
        scheduled_date: row.scheduled_date || null,
        case_study_required: Boolean(row.case_study_required) && index < form.phases.length - 1,
        items: (row.items || []).map((item) => ({
          item_kind: item.item_kind === "other" ? "other" : "accessory",
          accessory_id: item.accessory_id || null,
          item_name: item.item_name || "",
          quantity: Number(item.quantity) || 1,
          free_of_cost: Boolean(item.free_of_cost),
        })),
      })),
      responses: responsesToSave().map((row) => ({
        response_date: row.response_date || null,
        remarks: optional(row.remarks),
        our_action: optional(row.our_action),
        forward_to: FORWARD_OPTIONS.includes(row.forward_to) ? row.forward_to : "No action",
      })),
    }
    return payload
  }

  function applySaved(data, savedMessage) {
    setExists(true)
    setWorkApprovalStatus(data.work_approval_status || "Pending")
    setVerificationStatus(data.initial_verification_status || "Pending Verification")
    setFinanceApprovalStatus(data.finance_approval_status || "Pending")
    setFinancePendingCases(data.finance_pending_cases || [])
    setResponseDraft(emptyResponse())
    setForm(withSection(fromData(data), works))
    setPhasesAutoSynced(false)
    if (data.quality_type_name) setFindingsQualityName(data.quality_type_name)
    if (data.work_amount != null) setServerWorkAmount(Number(data.work_amount) || 0)
    if (data.total_tray_amount != null) {
      setServerTrayAmount(Number(data.total_tray_amount) || 0)
    }
    if (data.final_amount != null) setServerFinalAmount(Number(data.final_amount) || 0)
    if (data.distribution_name) setDistributionName(data.distribution_name)
    setFiles({
      image: data.files?.image || files.image,
      video: data.files?.video || files.video,
    })
    setMessage(savedMessage)
    onSaved?.()
  }

  const financeApproved = financeApprovalStatus === "Approved"
  const financeBlockReason = financeApproved
    ? ""
    : financePendingCases.length
      ? `Finance approval is required before this work can move to production. Pending: ${financePendingCases.join(", ")}.`
      : "Finance approval is required before this work can move to production."

  async function onStartProduction(phaseNo) {
    if (!financeApproved) {
      setError(financeBlockReason)
      setMessage("")
      return
    }
    const phase = form.phases.find((row) => row.phase_no === phaseNo)
    if (!phase?.scheduled_date) {
      setError(`Enter the completion date on Phase ${phaseNo} before moving it to production.`)
      setMessage("")
      return
    }
    if (!form.billing_work_id) {
      setError("Select a Work Name before moving a phase to production.")
      setMessage("")
      return
    }
    if (
      !window.confirm(
        `Move Phase ${phaseNo} to production? This creates a separate Aligner Work Schedule for this phase only (amount ${phase.amount || "0.00"}, completion ${phase.scheduled_date}), and the phase is locked.`,
      )
    ) {
      return
    }
    setMovingToProduction(phaseNo)
    setError("")
    setMessage("")
    try {
      const saved = await saveCadCamFindings(schedulerId, detailId, buildPayload())
      applySaved(saved, "")
      const created = await startCadCamProduction(schedulerId, detailId, phaseNo)
      setSchedulerStatus("Production")
      const refreshed = await getCadCamFindings(schedulerId, detailId)
      applySaved(refreshed, "")
      setMessage(
        `Phase ${phaseNo} moved to its own Aligner Work Schedule ${created.aligner_mdo_code || ""}. Status is Production.`,
      )
    } catch (err) {
      setError(err.message)
    } finally {
      setMovingToProduction(false)
    }
  }

  async function onSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError("")
    setMessage("")
    try {
      const data = await saveCadCamFindings(schedulerId, detailId, buildPayload())
      applySaved(
        data,
        exists ? "Findings updated successfully." : "Findings saved successfully.",
      )
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function onWorkApproval() {
    setApproving(true)
    setError("")
    setMessage("")
    try {
      const saved = await saveCadCamFindings(schedulerId, detailId, buildPayload())
      applySaved(saved, "")
      const data = await approveCadCamFindings(schedulerId, detailId)
      applySaved(data, "Findings finalised.")
    } catch (err) {
      setError(err.message)
    } finally {
      setApproving(false)
    }
  }

  async function onVerify() {
    setVerifying(true)
    setError("")
    setMessage("")
    try {
      const saved = await saveCadCamFindings(schedulerId, detailId, buildPayload())
      applySaved(saved, "")
      const data = await verifyCadCamFindings(schedulerId, detailId)
      applySaved(data, "Initial verification completed.")
    } catch (err) {
      setError(err.message)
    } finally {
      setVerifying(false)
    }
  }

  function formActions(includeUploading = false, allowSave = !readOnly, showApproval = false, showVerify = false) {
    if (!allowSave) {
      return (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
        </div>
      )
    }
    return (
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={saving || approving || verifying || (includeUploading && Boolean(uploading))}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {saving ? "Saving..." : exists ? "Update" : "Save"}
        </button>
        {showApproval ? (
          <button
            type="button"
            disabled={
              approving || saving || String(workApprovalStatus || "").trim() === "Approved"
            }
            onClick={onWorkApproval}
            className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            {approving
              ? "Finalising..."
              : String(workApprovalStatus || "").trim() === "Approved"
                ? "Finalised"
                : "Finalise"
            }
          </button>
        ) : null}
        {showVerify ? (
          <button
            type="button"
            disabled={verifying || saving || verificationStatus === "Verified"}
            onClick={onVerify}
            className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            {verifying ? "Verifying..." : "Verified"}
          </button>
        ) : null}
        <button
          type="button"
          onClick={onClose}
          className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          {readOnly ? "Close" : "Back"}
        </button>
      </div>
    )
  }

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-medium text-slate-800">CAD CAM Findings</h2>
          <p className="text-xs text-slate-500">
            Work {workNo || `${schedulerId}/${detailId}`}
            {caseName ? ` · ${caseName}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          {readOnly ? "Close" : "Back"}
        </button>
      </div>

      {(error || message) && (
        <div
          className={`mb-4 rounded-md px-4 py-3 text-sm ${
            error
              ? "border border-red-200 bg-red-50 text-red-700"
              : "border border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}
        >
          {error || message}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Loading...</p>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap gap-2">
            {visibleTabs.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                  tab === item.id
                    ? "bg-slate-900 text-white"
                    : "border border-slate-300 text-slate-700 hover:bg-slate-50"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {tab === "findings" && (
        <form
          onSubmit={readOnly ? (event) => event.preventDefault() : onSubmit}
          className="space-y-5"
        >
          <fieldset disabled={readOnly} className="min-w-0 space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Rotation">
              <input
                type="text"
                value={form.rotation}
                onChange={(e) => patch({ rotation: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Molar Relation">
              <input
                type="text"
                value={form.molar_relation}
                onChange={(e) => patch({ molar_relation: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Midline Shift">
              <input
                type="text"
                value={form.midline_shift}
                onChange={(e) => patch({ midline_shift: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Missing Teeth">
              <input
                type="text"
                value={form.missing_teeth}
                onChange={(e) => patch({ missing_teeth: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Caries / Grossly Decayed / Root Stump" className="md:col-span-2">
              <input
                type="text"
                value={form.caries_decay_root_stump}
                onChange={(e) =>
                  patch({ caries_decay_root_stump: e.target.value })
                }
                className={inputClass}
              />
            </Field>
          </div>

          <div>
            <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-700">
              Radiographic Findings
            </h3>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Impaction">
                <input
                  type="text"
                  value={form.impaction}
                  onChange={(e) => patch({ impaction: e.target.value })}
                  className={inputClass}
                />
              </Field>
              <Field label="Periodontal Status">
                <input
                  type="text"
                  value={form.periodontal_status}
                  onChange={(e) => patch({ periodontal_status: e.target.value })}
                  className={inputClass}
                />
              </Field>
            </div>
          </div>

          <div className="space-y-4">
            <RequirementBlock
              title="IPR Requirement"
              valueKey="ipr_requirement"
              approvalKey="ipr_doctor_approval"
              remarkKey="ipr_doctor_remark"
              form={form}
              patch={patch}
              inputClass={inputClass}
              inline
            />
            <RequirementBlock
              title="Extraction Requirement"
              valueKey="extraction_requirement"
              approvalKey="extraction_doctor_approval"
              remarkKey="extraction_doctor_remark"
              form={form}
              patch={patch}
              inputClass={inputClass}
              inline
            />
            <RequirementBlock
              title="Implant Requirement"
              valueKey="implant_requirement"
              approvalKey="implant_doctor_approval"
              remarkKey="implant_doctor_remark"
              form={form}
              patch={patch}
              inputClass={inputClass}
              inline
            />
            <Field label="Treatment Plan">
              <textarea
                rows={6}
                maxLength={4000}
                value={form.treatment_plan}
                onChange={(e) => patch({ treatment_plan: e.target.value })}
                className={inputClass}
              />
            </Field>
          </div>
          </fieldset>
          {formActions()}
        </form>
          )}

          {tab === "phases" && (
        <form
          onSubmit={readOnly ? (event) => event.preventDefault() : onSubmit}
          className="space-y-5"
        >
          <fieldset disabled={readOnly} className="min-w-0 space-y-5">
          <div className="rounded-md border border-slate-200 p-4">
            <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-700">
              Main Work
            </h3>
            <div className="grid gap-3 sm:grid-cols-4">
              <Field label="Section">
                <select
                  value={form.section_id}
                  onChange={(e) => onSectionChange(e.target.value)}
                  className={compactInputClass}
                >
                  <option value="">Select section</option>
                  {sections
                    .filter(
                      (section) =>
                        section.status === "Active" ||
                        String(section.section_id) === String(form.section_id),
                    )
                    .map((section) => (
                      <option key={section.section_id} value={section.section_id}>
                        {section.section_name}
                      </option>
                    ))}
                </select>
              </Field>
              <Field label="Work Name" className="sm:col-span-2">
                <select
                  value={form.billing_work_id}
                  onChange={(e) => patch({ billing_work_id: e.target.value })}
                  className={compactInputClass}
                  disabled={!form.section_id}
                >
                  <option value="">
                    {form.section_id ? "Select work" : "Select a section first"}
                  </option>
                  {works
                    .filter(
                      (work) =>
                        String(work.section_id) === String(form.section_id) &&
                        (work.status === "Active" ||
                          String(work.work_id) === String(form.billing_work_id)),
                    )
                    .map((work) => (
                      <option key={work.work_id} value={work.work_id}>
                        {work.work_name}
                      </option>
                    ))}
                </select>
              </Field>
              <Field label="Quality">
                <select
                  value={form.quality_type_id}
                  onChange={(e) => patch({ quality_type_id: e.target.value })}
                  className={compactInputClass}
                >
                  <option value="">Select quality</option>
                  {qualityTypes
                    .filter(
                      (quality) =>
                        quality.status === "Active" ||
                        String(quality.quality_type_id) === String(form.quality_type_id),
                    )
                    .map((quality) => (
                      <option key={quality.quality_type_id} value={quality.quality_type_id}>
                        {quality.quality_name}
                      </option>
                    ))}
                </select>
              </Field>
            </div>
          </div>
          <div className="rounded-md border border-slate-200 p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-700">
                Work and Tray Allocation
              </h3>
              {readOnly ? null : (
              <button
                type="button"
                onClick={addTrayRow}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Add Row
              </button>
              )}
            </div>
            {form.trays.length === 0 ? (
              <p className="text-sm text-slate-500">
                {readOnly
                  ? "No tray details saved."
                  : "No tray details yet. Click Add Row."}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-3 py-2 text-left font-semibold text-slate-700">
                        Tray Work
                      </th>
                      <th className="px-3 py-2 text-left font-semibold text-slate-700">
                        Upper
                      </th>
                      <th className="px-3 py-2 text-left font-semibold text-slate-700">
                        Lower
                      </th>
                      {readOnly ? null : (
                      <th className="px-3 py-2 text-right font-semibold text-slate-700">
                        Actions
                      </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {form.trays.map((row) => {
                      const options = trayWorks.filter(
                        (work) =>
                          work.status === "Active" ||
                          String(work.tray_work_id) === row.tray_work_id,
                      )
                      if (
                        row.tray_work_id &&
                        !options.some((work) => String(work.tray_work_id) === row.tray_work_id)
                      ) {
                        options.unshift({
                          tray_work_id: Number(row.tray_work_id),
                          tray_work_name: row.tray_work_name || `Tray work ${row.tray_work_id}`,
                        })
                      }
                      return (
                      <tr key={row.key}>
                        <td className="px-3 py-2">
                          <select
                            value={row.tray_work_id}
                            onChange={(e) => patchTray(row.key, "tray_work_id", e.target.value)}
                            className={inputClass}
                          >
                            <option value="">Select tray work</option>
                            {options.map((work) => (
                              <option key={work.tray_work_id} value={work.tray_work_id}>
                                {work.tray_work_name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="text"
                            maxLength={100}
                            value={row.upper}
                            onChange={(e) => patchTray(row.key, "upper", e.target.value)}
                            className={inputClass}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="text"
                            maxLength={100}
                            value={row.lower}
                            onChange={(e) => patchTray(row.key, "lower", e.target.value)}
                            className={inputClass}
                          />
                        </td>
                        {readOnly ? null : (
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => removeTrayRow(row.key)}
                            className="rounded border border-red-200 px-2 py-1 text-xs text-red-700 hover:bg-red-50"
                          >
                            Remove
                          </button>
                        </td>
                        )}
                      </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          </fieldset>
          {formActions(true, !readOnly, !readOnly)}
        </form>
          )}

          {tab === "files" && (
            <div className="space-y-4">
              <FileBlock
                kind="image"
                label="Images"
                accept="image/*"
                files={files}
                uploading={uploading}
                onUpload={onUpload}
                onDeleteFile={onDeleteFile}
                readOnly={readOnly}
              />
              <FileBlock
                kind="video"
                label="Videos"
                accept="video/*"
                video
                files={files}
                uploading={uploading}
                onUpload={onUpload}
                onDeleteFile={onDeleteFile}
                readOnly={readOnly}
              />
            </div>
          )}

          {tab === "responses" && (
            <form
              onSubmit={locked("responses") ? (event) => event.preventDefault() : onSubmit}
              className="space-y-5"
            >
              <div className="rounded-md border border-slate-200 p-4">
                <div className="mb-3">
                  <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-700">
                    Client Responses
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Status: {workApprovalStatus === "Approved" ? "Approved" : "Pending"}
                  </p>
                </div>
                {form.responses.length > 0 ? (
                  <div className="mb-4 space-y-2">
                    {form.responses.map((row, index) => (
                      <div
                        key={`${row.response_date}-${index}`}
                        className="flex items-start justify-between gap-3 rounded-md border border-slate-200 px-3 py-2 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-slate-800">
                            {row.response_date || "No date"} · {row.forward_to}
                          </p>
                          {row.remarks ? (
                            <p className="mt-1 text-slate-600">{row.remarks}</p>
                          ) : null}
                          {row.our_action ? (
                            <p className="mt-1 text-slate-600">Our action: {row.our_action}</p>
                          ) : null}
                        </div>
                        {locked("responses") ? null : (
                          <button
                            type="button"
                            onClick={() => removeResponse(index)}
                            className="shrink-0 rounded border border-red-200 px-2 py-1 text-xs text-red-700 hover:bg-red-50"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : locked("responses") ? (
                  <p className="text-sm text-slate-500">No client responses saved.</p>
                ) : null}
                {locked("responses") ? null : (
                  <fieldset className="grid gap-4 md:grid-cols-2">
                    <Field label="Response Date">
                      <input
                        type="date"
                        value={responseDraft.response_date}
                        onChange={(e) =>
                          setResponseDraft((prev) => ({
                            ...prev,
                            response_date: e.target.value,
                          }))
                        }
                        className={inputClass}
                      />
                    </Field>
                    <Field label="Forward">
                      <select
                        value={responseDraft.forward_to}
                        onChange={(e) =>
                          setResponseDraft((prev) => ({
                            ...prev,
                            forward_to: e.target.value,
                          }))
                        }
                        className={inputClass}
                      >
                        {FORWARD_OPTIONS.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Remarks" className="md:col-span-2">
                      <textarea
                        rows={3}
                        maxLength={4000}
                        value={responseDraft.remarks}
                        onChange={(e) =>
                          setResponseDraft((prev) => ({
                            ...prev,
                            remarks: e.target.value,
                          }))
                        }
                        className={inputClass}
                      />
                    </Field>
                    <Field label="Our Action" className="md:col-span-2">
                      <textarea
                        rows={3}
                        maxLength={4000}
                        value={responseDraft.our_action}
                        onChange={(e) =>
                          setResponseDraft((prev) => ({
                            ...prev,
                            our_action: e.target.value,
                          }))
                        }
                        className={inputClass}
                      />
                    </Field>
                    <div className="flex justify-end md:col-span-2">
                      <button
                        type="button"
                        onClick={addResponse}
                        disabled={form.responses.length >= MAX_RESPONSES}
                        className="rounded-md border border-green-300 bg-green-100 px-3 py-1.5 text-sm font-medium text-green-900 hover:bg-green-200 disabled:opacity-60"
                      >
                        + More Response
                      </button>
                    </div>
                  </fieldset>
                )}
              </div>
              {formActions(false, !locked("responses"))}
            </form>
          )}

          {tab === "scheduler" && (
            <form
              onSubmit={locked("scheduler") ? (event) => event.preventDefault() : onSubmit}
              className="space-y-4"
            >
              <p className="text-sm text-slate-600">
                Status:{" "}
                <span className="font-medium text-slate-800">{schedulerStatus}</span>
              </p>
              {financeApproved ? (
                <p className="text-sm text-emerald-700">Finance approval: Approved</p>
              ) : (
                <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  {financeBlockReason}
                </p>
              )}
              <p className="text-sm text-slate-600">
                Work Amount here is the editable Final Amount from Summary. Phase
                amounts are split evenly from it automatically when phases are added or
                removed or Work Amount changes (last phase takes the remainder). Editing
                a phase amount marks it Manual and it is left out of the auto split;
                Split Final Amount resets every phase to auto.
                Allocate Upper/Lower trays per phase separately, and flag when a case
                study is needed before the next phase. Completion dates and accessories
                work as before.
              </p>
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
                <div className="grid gap-2 sm:grid-cols-3">
                  <p>
                    Work Amount (Final Amount):{" "}
                    <span className="font-medium">{money(displayedWorkAmount)}</span>
                  </p>
                  <p>
                    Trays Upper:{" "}
                    <span className="font-medium">{trayTotals.upper}</span>
                    {" · allocated "}
                    <span className="font-medium">{phaseTrayTotals.upper}</span>
                  </p>
                  <p>
                    Trays Lower:{" "}
                    <span className="font-medium">{trayTotals.lower}</span>
                    {" · allocated "}
                    <span className="font-medium">{phaseTrayTotals.lower}</span>
                  </p>
                </div>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  <p>
                    Work Distribution Rate:{" "}
                    <span className="font-medium">{money(workAmount)}</span>
                  </p>
                  <p>
                    Total Tray Amount:{" "}
                    <span className="font-medium">{money(totalTrayAmount)}</span>
                  </p>
                </div>
                {Math.abs(phaseTrayTotals.amount - displayedWorkAmount) > 0.009 ? (
                  <p className="mt-2 text-amber-700">
                    Phase amounts total {money(phaseTrayTotals.amount)} differs from
                    Work Amount (Final Amount) {money(displayedWorkAmount)}.
                  </p>
                ) : null}
              </div>
              {phasesAutoSynced ? (
                <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  Phase amounts were recalculated from Work Amount. Click Update to save
                  them.
                </p>
              ) : null}
              {locked("scheduler") ? null : (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={addPhase}
                    disabled={form.phases.length >= MAX_PHASES}
                    className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  >
                    Add Phase
                  </button>
                  <button
                    type="button"
                    onClick={splitPhaseAmounts}
                    disabled={form.phases.length === 0}
                    className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  >
                    Split Final Amount
                  </button>
                </div>
              )}
              {form.phases.length === 0 ? (
                <p className="text-sm text-slate-500">
                  {locked("scheduler")
                    ? "No schedule phases are saved for this work."
                    : "No phases yet. Click Add Phase to split trays and amount."}
                </p>
              ) : (
                form.phases.map((phase, index) => (
                  <PhaseScheduleCard
                    key={`phase-${phase.phase_no}-${index}`}
                    phase={phase}
                    accessories={accessories}
                    readOnly={locked("scheduler") || phase.in_production}
                    inputClass={inputClass}
                    isLast={index === form.phases.length - 1}
                    canPush={!locked("scheduler") && !phase.in_production && financeApproved}
                    pushing={movingToProduction === phase.phase_no}
                    onPush={() => onStartProduction(phase.phase_no)}
                    onRemove={
                      locked("scheduler") ||
                      form.phases.slice(index).some((row) => row.in_production)
                        ? undefined
                        : () => removePhase(index)
                    }
                    onChange={(updates) => onPhaseChange(index, updates)}
                  />
                ))
              )}
              {formActions(true, !locked("scheduler"))}
            </form>
          )}

          {tab === "summary" && (
            <form
              onSubmit={
                locked("summary")
                  ? (event) => event.preventDefault()
                  : onSubmit
              }
              className="space-y-5"
            >
              <p className="mb-4 text-sm text-slate-600">
                Status:{" "}
                <span className="font-medium text-slate-800">
                  {verificationStatus === "Verified" ? "Verified" : "Pending Verification"}
                </span>
                {distributionName ? (
                  <span className="ml-2 text-slate-500">
                    · Distribution {distributionName}
                  </span>
                ) : null}
              </p>
              <div className="rounded-md border border-slate-200 p-4">
                <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-700">
                  Main Work
                </h3>
                <div className="grid gap-4 md:grid-cols-3">
                  <Field label="Section">
                    <input
                      type="text"
                      readOnly
                      value={selectedSection?.section_name || "—"}
                      className={`${inputClass} bg-slate-50`}
                    />
                  </Field>
                  <Field label="Work Name">
                    <input
                      type="text"
                      readOnly
                      value={selectedWork?.work_name || "—"}
                      className={`${inputClass} bg-slate-50`}
                    />
                  </Field>
                  <Field label="Quality Type">
                    <input
                      type="text"
                      readOnly
                      value={qualityLabel || "—"}
                      className={`${inputClass} bg-slate-50`}
                    />
                  </Field>
                </div>
              </div>
              <fieldset disabled={locked("summary")} className="min-w-0">
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Total Trays">
                  <input
                    type="text"
                    readOnly
                    value={String(totalTrays)}
                    className={`${inputClass} bg-slate-50`}
                  />
                </Field>
                <Field label="Total Trays Upper">
                  <input
                    type="text"
                    readOnly
                    value={String(trayTotals.upper)}
                    className={`${inputClass} bg-slate-50`}
                  />
                </Field>
                <Field label="Total Trays Lower">
                  <input
                    type="text"
                    readOnly
                    value={String(trayTotals.lower)}
                    className={`${inputClass} bg-slate-50`}
                  />
                </Field>
                <Field label="Total Month">
                  <input
                    type="text"
                    maxLength={50}
                    value={form.total_month}
                    onChange={(e) => patch({ total_month: e.target.value })}
                    className={inputClass}
                  />
                </Field>
                <Field label="Distribution Work Rate">
                  <input
                    type="text"
                    readOnly
                    value={money(workAmount)}
                    className={`${inputClass} bg-slate-50`}
                  />
                </Field>
                <Field label="Total Tray Amount">
                  <input
                    type="text"
                    readOnly
                    value={money(totalTrayAmount)}
                    className={`${inputClass} bg-slate-50`}
                  />
                </Field>
                <Field label="Work Amount (Final Amount)" className="md:col-span-2">
                  <input
                    type="text"
                    maxLength={50}
                    readOnly={
                      locked("summary") || verificationStatus === "Verified"
                    }
                    value={form.total_amount}
                    onChange={(e) => onFinalAmountChange(e.target.value)}
                    className={`${inputClass} font-medium${
                      locked("summary") || verificationStatus === "Verified"
                        ? " bg-slate-50"
                        : ""
                    }`}
                  />
                </Field>
              </div>
              <p className="mt-3 text-xs text-slate-500">
                Distribution Work Rate and Total Tray Amount come from customer
                distribution rates (work/tray × quality). Work Amount (Final Amount)
                starts blank. After checking those rates, enter the Final Amount; Scheduler
                splits that amount across phases. Use Update to save, then Verified
                (saves again, then marks verified).
              </p>
              </fieldset>
              {formActions(true, !locked("summary"), false, !locked("summary"))}
            </form>
          )}
        </>
      )}
    </section>
  )
}

export default function CadCamFindingsMaster() {
  const navigate = useNavigate()
  const location = useLocation()
  const { schedulerId, detailId } = useParams()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">CAD CAM Findings</h1>
        <p className="mt-1 text-sm text-slate-500">
          Enter findings, files, and work and tray allocation for this work, then Finalise. Summary, client responses, and the schedule are handled in Client Section.
        </p>
      </div>

      {!schedulerId || !detailId ? (
        <section className="rounded-lg border border-slate-200 bg-white p-5 text-sm text-slate-600 shadow-sm">
          Open a case study and use Add Findings to enter CAD CAM findings for that
          work.
        </section>
      ) : (
        <FindingsForm
          key={location.key}
          schedulerId={Number(schedulerId)}
          detailId={Number(detailId)}
          tabIds={CAD_TAB_IDS}
          onClose={() => navigate("/cad-case-studies")}
        />
      )}
    </div>
  )
}
