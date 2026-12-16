const API_BASE = "/api"

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  })

  if (response.status === 204) {
    return null
  }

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

export function listAlignerSchedulers(search = "") {
  const query = search ? `?search=${encodeURIComponent(search)}` : ""
  return request(`/aligner-schedulers${query}`)
}

export function getNextAlignerSchedulerCode(customerId, workReceivedDate) {
  const params = new URLSearchParams({
    customer_id: String(customerId),
    work_received_date: workReceivedDate,
  })
  return request(`/aligner-schedulers/next-code?${params.toString()}`)
}

export function getAlignerTaxInfo(customerId, billingPartyId) {
  const params = new URLSearchParams({
    customer_id: String(customerId),
    billing_party_id: String(billingPartyId),
  })
  return request(`/aligner-schedulers/tax-info?${params.toString()}`)
}

export function createAlignerScheduler(payload) {
  return request("/aligner-schedulers", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export function updateAlignerScheduler(alignerId, payload) {
  return request(`/aligner-schedulers/${encodeURIComponent(alignerId)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  })
}

export function deleteAlignerScheduler(alignerId) {
  return request(`/aligner-schedulers/${encodeURIComponent(alignerId)}`, {
    method: "DELETE",
  })
}
