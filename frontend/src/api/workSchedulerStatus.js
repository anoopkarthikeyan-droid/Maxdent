const API_BASE = "/api"

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  })

  if (response.status === 204) return null

  let data = null
  const text = await response.text()
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = { detail: text }
    }
  }

  if (!response.ok) {
    const detail = data?.detail
    const message =
      typeof detail === "string"
        ? detail
        : Array.isArray(detail)
          ? detail.map((item) => item.msg || JSON.stringify(item)).join(", ")
          : "Request failed"
    throw new Error(message)
  }

  return data
}

export function listWorkSchedulerStatus(
  status = "Active",
  search = "",
  customerId = "",
  kind = "All",
) {
  const params = new URLSearchParams({ status, kind })
  if (search) params.set("search", search)
  if (customerId) params.set("customer_id", String(customerId))
  return request(`/work-scheduler-status?${params.toString()}`)
}

export function updateWorkSchedulerStatus(item, lineStatus) {
  const path =
    item.source_kind === "Aligner"
      ? `/work-scheduler-status/aligner/${encodeURIComponent(item.aligner_detail_id)}`
      : `/work-scheduler-status/${encodeURIComponent(item.work_scheduler_detail_id)}`
  return request(path, {
    method: "PUT",
    body: JSON.stringify({ line_status: lineStatus }),
  })
}
