const jsonHeaders = { 'Content-Type': 'application/json' };
const API_BASE = import.meta.env.VITE_API_BASE || '';

function makeUrl(path) {
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  return `${API_BASE}${path}`;
}

export async function apiGet(path) {
  const response = await fetch(makeUrl(path));
  if (!response.ok) throw new Error('Request failed.');
  return response.json();
}

export async function apiSend(path, method, body, token) {
  const response = await fetch(makeUrl(path), {
    method,
    headers: token ? { ...jsonHeaders, Authorization: `Bearer ${token}` } : jsonHeaders,
    body: JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || 'Request failed.');
  return data;
}

/** Multipart form (e.g. image upload). Do not set Content-Type — browser sets boundary. */
export async function apiSendForm(path, formData, token) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(makeUrl(path), {
    method: 'POST',
    headers,
    body: formData
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || 'Request failed.');
  return data;
}

export function formatMoney(value) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(value) || 0);
}
