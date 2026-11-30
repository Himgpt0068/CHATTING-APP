const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001/api";

async function request(path, options = {}) {
  const token = localStorage.getItem("pulse_token");

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "Request failed");
  return data;
}

export const api = {
  register: (data) => request("/auth/register", { method: "POST", body: JSON.stringify(data) }),
  login: (data) => request("/auth/login", { method: "POST", body: JSON.stringify(data) }),
  searchUsers: (q) => request(`/users/search?q=${encodeURIComponent(q)}`),
  getConversations: () => request("/conversations"),
  createPrivateConversation: (userId) =>
    request("/conversations/private", { method: "POST", body: JSON.stringify({ userId }) }),
  getMessages: (id) => request(`/conversations/${id}/messages`)
};
