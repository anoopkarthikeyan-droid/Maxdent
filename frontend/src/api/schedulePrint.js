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

export function listSchedulePrints(customerId, kind = "All") {
  const params = new URLSearchParams()
  if (customerId) params.set("customer_id", customerId)
  if (kind && kind !== "All") params.set("kind", kind)
  const query = params.toString()
  return request(`/schedule-prints${query ? `?${query}` : ""}`)
}

function quoteParams(quote = {}) {
  const params = new URLSearchParams()
  if (quote.discountPercent) params.set("discount_percent", quote.discountPercent)
  if (quote.discountScope) params.set("discount_scope", quote.discountScope)
  if (quote.discountScope === "Line" && quote.discountLine) {
    params.set("discount_line", quote.discountLine)
  }
  if (quote.courierCharge) params.set("courier_charge", quote.courierCharge)
  for (const id of quote.detailIds || []) params.append("detail_ids", String(id))
  return params
}

function quoteBody(quote = {}) {
  return {
    discount_percent: Number(quote.discountPercent || 0),
    discount_scope: quote.discountScope || "Bill",
    discount_line:
      quote.discountScope === "Line" && quote.discountLine ? Number(quote.discountLine) : null,
    courier_charge: Number(quote.courierCharge || 0),
    detail_ids: (quote.detailIds || []).map((id) => Number(id)),
  }
}

function schedulePath(schedulerId, sourceKind = "Work") {
  const id = encodeURIComponent(schedulerId)
  return sourceKind === "Aligner" ? `/schedule-prints/aligner/${id}` : `/schedule-prints/${id}`
}

export function getSchedulePrint(schedulerId, quote, sourceKind = "Work") {
  const params = quoteParams(quote)
  const query = params.toString()
  return request(`${schedulePath(schedulerId, sourceKind)}${query ? `?${query}` : ""}`)
}

export function generateScheduleInvoice(schedulerId, quote, sourceKind = "Work") {
  return request(`${schedulePath(schedulerId, sourceKind)}/invoice`, {
    method: "POST",
    body: JSON.stringify(quoteBody(quote)),
  })
}
