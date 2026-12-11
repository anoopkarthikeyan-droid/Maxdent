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

export function listCadCaseStudies(search = "") {
  const query = search ? `?search=${encodeURIComponent(search)}` : ""
  return request(`/cad-case-studies${query}`)
}

export function listCreatedCadCases(search = "") {
  const query = search ? `?search=${encodeURIComponent(search)}` : ""
  return request(`/cad-case-studies/cases${query}`)
}

export function listFinalisedCadCases(search = "") {
  const query = search ? `?search=${encodeURIComponent(search)}` : ""
  return request(`/cad-case-studies/finalised${query}`)
}

export function createCadCaseStudy(schedulerId, planId) {
  return request(
    `/cad-case-studies/${encodeURIComponent(schedulerId)}/plans/${encodeURIComponent(planId)}`,
    { method: "POST" },
  )
}

export function deleteCreatedCadCase(schedulerId, cadPlanId) {
  return request(
    `/cad-case-studies/${encodeURIComponent(schedulerId)}/cases/${encodeURIComponent(cadPlanId)}`,
    { method: "DELETE" },
  )
}

export function getCadCaseStudy(schedulerId, detailId) {
  return request(
    `/cad-case-studies/${encodeURIComponent(schedulerId)}/details/${encodeURIComponent(detailId)}`,
  )
}

export function saveCadCaseStudy(schedulerId, detailId, payload) {
  return request(
    `/cad-case-studies/${encodeURIComponent(schedulerId)}/details/${encodeURIComponent(detailId)}`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    },
  )
}

export function listCadCaseStudyFiles(schedulerId, detailId) {
  return request(
    `/cad-case-studies/${encodeURIComponent(schedulerId)}/details/${encodeURIComponent(detailId)}/files`,
  )
}

export async function uploadCadCaseStudyFiles(schedulerId, detailId, kind, files) {
  const formData = new FormData()
  for (const file of files) {
    formData.append("files", file)
  }
  const response = await fetch(
    `${API_BASE}/cad-case-studies/${encodeURIComponent(schedulerId)}/details/${encodeURIComponent(detailId)}/files?kind=${encodeURIComponent(kind)}`,
    {
      method: "POST",
      body: formData,
    },
  )
  const text = await response.text()
  let data = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = { detail: text }
    }
  }
  if (!response.ok) {
    const detail = data?.detail
    throw new Error(
      typeof detail === "string"
        ? detail
        : Array.isArray(detail)
          ? detail.map((item) => item.msg || JSON.stringify(item)).join(", ")
          : "Upload failed",
    )
  }
  return data
}

export function deleteCadCaseStudyFile(schedulerId, detailId, fileId) {
  return request(
    `/cad-case-studies/${encodeURIComponent(schedulerId)}/details/${encodeURIComponent(detailId)}/files/${encodeURIComponent(fileId)}`,
    { method: "DELETE" },
  )
}
