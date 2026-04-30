const jsonHeaders = { 'Content-Type': 'application/json' };

export async function apiGet(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error('Request failed.');
  return response.json();
}

export async function apiSend(path, method, body, token) {
  const response = await fetch(path, {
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
  const response = await fetch(path, {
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
