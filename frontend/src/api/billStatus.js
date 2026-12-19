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

export function listBills({ customerId = "", fromDate = "", toDate = "" } = {}) {
  const params = new URLSearchParams()
  if (customerId) params.set("customer_id", customerId)
  if (fromDate) params.set("from_date", fromDate)
  if (toDate) params.set("to_date", toDate)
  const query = params.toString()
  return request(`/bill-status${query ? `?${query}` : ""}`)
}

export function getBill(invoiceId) {
  return request(`/bill-status/${encodeURIComponent(invoiceId)}`)
}

export function cancelBill(invoiceId) {
  return request(`/bill-status/${encodeURIComponent(invoiceId)}/cancel`, { method: "POST" })
}
