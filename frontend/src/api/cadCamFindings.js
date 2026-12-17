const API_BASE = "/api"

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    cache: "no-store",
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

export function listCadCamFindings(search = "") {
  const query = search ? `?search=${encodeURIComponent(search)}` : ""
  return request(`/cad-cam-findings${query}`)
}

export function getCadCamFindings(schedulerId, detailId) {
  return request(
    `/cad-cam-findings/${encodeURIComponent(schedulerId)}/details/${encodeURIComponent(detailId)}`,
  )
}

export function saveCadCamFindings(schedulerId, detailId, payload) {
  return request(
    `/cad-cam-findings/${encodeURIComponent(schedulerId)}/details/${encodeURIComponent(detailId)}`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    },
  )
}

export function verifyCadCamFindings(schedulerId, detailId) {
  return request(
    `/cad-cam-findings/${encodeURIComponent(schedulerId)}/details/${encodeURIComponent(detailId)}/verify`,
    { method: "POST" },
  )
}

export function startCadCamProduction(schedulerId, detailId, phaseNo) {
  return request(
    `/cad-cam-findings/${encodeURIComponent(schedulerId)}/details/${encodeURIComponent(detailId)}/phases/${encodeURIComponent(phaseNo)}/start-production`,
    { method: "POST" },
  )
}

export function approveCadCamFindings(schedulerId, detailId) {
  return request(
    `/cad-cam-findings/${encodeURIComponent(schedulerId)}/details/${encodeURIComponent(detailId)}/approve`,
    { method: "POST" },
  )
}

export function revertCadCamFindings(schedulerId, detailId) {
  return request(
    `/cad-cam-findings/${encodeURIComponent(schedulerId)}/details/${encodeURIComponent(detailId)}/revert`,
    { method: "POST" },
  )
}

export function listCadCamFindingFiles(schedulerId, detailId) {
  return request(
    `/cad-cam-findings/${encodeURIComponent(schedulerId)}/details/${encodeURIComponent(detailId)}/files`,
  )
}

export async function uploadCadCamFindingFiles(schedulerId, detailId, kind, files) {
  const formData = new FormData()
  for (const file of files) {
    formData.append("files", file)
  }
  const response = await fetch(
    `${API_BASE}/cad-cam-findings/${encodeURIComponent(schedulerId)}/details/${encodeURIComponent(detailId)}/files?kind=${encodeURIComponent(kind)}`,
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

export function deleteCadCamFindingFile(schedulerId, detailId, fileId) {
  return request(
    `/cad-cam-findings/${encodeURIComponent(schedulerId)}/details/${encodeURIComponent(detailId)}/files/${encodeURIComponent(fileId)}`,
    { method: "DELETE" },
  )
}
