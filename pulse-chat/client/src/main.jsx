import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  MessageCircle, Search, Send, LogOut, UserPlus,
  ArrowLeft, Circle, Check, Wifi, WifiOff
} from "lucide-react";
import { api } from "./api";
import { socket, updateSocketToken } from "./socket";
import "./styles.css";

function Auth({ onLogin }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ username: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const result = mode === "login"
        ? await api.login({ email: form.email, password: form.password })
        : await api.register(form);

      localStorage.setItem("pulse_token", result.token);
      localStorage.setItem("pulse_user", JSON.stringify(result.user));
      updateSocketToken(result.token);
      socket.connect();
      onLogin(result.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="brand large"><MessageCircle size={28} /> Pulse</div>
        <h1>{mode === "login" ? "Welcome back" : "Create your account"}</h1>
        <p className="muted">{mode === "login" ? "Sign in to your private chats." : "Start secure 1-to-1 conversations."}</p>
        <form onSubmit={submit}>
          {mode === "register" && (
            <input placeholder="Username" value={form.username}
              onChange={e => setForm({ ...form, username: e.target.value })} required />
          )}
          <input type="email" placeholder="Email" value={form.email}
            onChange={e => setForm({ ...form, email: e.target.value })} required />
          <input type="password" placeholder="Password" value={form.password}
            onChange={e => setForm({ ...form, password: e.target.value })} required minLength={6} />
          {error && <div className="error">{error}</div>}
          <button className="primary full" disabled={loading}>
            {loading ? "Please wait..." : mode === "login" ? "Sign in" : "Create account"}
          </button>
        </form>
        <button className="link-btn" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>
          {mode === "login" ? "Create an account" : "Already have an account? Sign in"}
        </button>
      </div>
    </div>
  );
}

function App() {
  const saved = localStorage.getItem("pulse_user");
  const [user, setUser] = useState(saved ? JSON.parse(saved) : null);
  const [conversations, setConversations] = useState([]);
  const [active, setActive] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [results, setResults] = useState([]);
  const [typing, setTyping] = useState(null);
  const [connected, setConnected] = useState(socket.connected);
  const [mobileList, setMobileList] = useState(true);

  const token = localStorage.getItem("pulse_token");

  useEffect(() => {
    if (!user || !token) return;

    updateSocketToken(token);
    if (!socket.connected) socket.connect();

    api.getConversations().then(setConversations).catch(console.error);

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);

    const onMessage = (message) => {
      if (active?._id === message.conversation) {
        setMessages(prev => prev.some(m => m._id === message._id) ? prev : [...prev, message]);
      }
      setConversations(prev => prev.map(c =>
        c._id === message.conversation
          ? { ...c, lastMessage: message, lastMessageAt: message.createdAt }
          : c
      ));
    };

    const onTypingStart = data => setTyping(data);
    const onTypingStop = () => setTyping(null);

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("message:new", onMessage);
    socket.on("typing:start", onTypingStart);
    socket.on("typing:stop", onTypingStop);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("message:new", onMessage);
      socket.off("typing:start", onTypingStart);
      socket.off("typing:stop", onTypingStop);
    };
  }, [user, token, active?._id]);

  async function doSearch(value) {
    setSearch(value);
    if (!value.trim()) return setResults([]);
    try { setResults(await api.searchUsers(value)); } catch { setResults([]); }
  }

  async function openConversation(conversation) {
    setActive(conversation);
    setMobileList(false);
    setResults([]);
    setSearch("");

    try {
      const history = await api.getMessages(conversation._id);
      setMessages(history);
      socket.emit("conversation:join", conversation._id);
    } catch (err) {
      alert(err.message);
    }
  }

  async function startChat(userId) {
    try {
      const conversation = await api.createPrivateConversation(userId);
      setConversations(prev => {
        const exists = prev.some(c => c._id === conversation._id);
        return exists ? prev : [conversation, ...prev];
      });
      openConversation(conversation);
    } catch (err) {
      alert(err.message);
    }
  }

  function sendMessage(e) {
    e?.preventDefault();
    if (!text.trim() || !active) return;

    const body = text.trim();
    setText("");
    socket.emit("message:send", { conversationId: active._id, text: body }, result => {
      if (!result?.ok) {
        setText(body);
        alert(result?.message || "Could not send message");
      }
    });
  }

  function logout() {
    socket.disconnect();
    localStorage.removeItem("pulse_token");
    localStorage.removeItem("pulse_user");
    setUser(null);
  }

  const other = useMemo(() => {
    if (!active || !user) return null;
    return active.participants?.find(p => String(p._id) !== String(user.id));
  }, [active, user]);

  if (!user) return <Auth onLogin={setUser} />;

  return (
    <div className="app">
      <aside className={`sidebar ${mobileList ? "mobile-open" : ""}`}>
        <div className="side-top">
          <div className="brand"><MessageCircle size={22} /> Pulse</div>
          <div className="connection">{connected ? <Wifi size={15} /> : <WifiOff size={15} />}</div>
        </div>

        <div className="me">
          <div className="avatar">{user.username[0].toUpperCase()}</div>
          <div><strong>{user.username}</strong><span>Online</span></div>
          <button className="icon-btn" onClick={logout} title="Log out"><LogOut size={17} /></button>
        </div>

        <div className="search">
          <Search size={17} />
          <input value={search} onChange={e => doSearch(e.target.value)} placeholder="Find someone..." />
        </div>

        {results.length > 0 && (
          <div className="search-results">
            {results.map(u => (
              <button key={u._id} className="result" onClick={() => startChat(u._id)}>
                <div className="avatar small">{u.username[0].toUpperCase()}</div>
                <div><strong>{u.username}</strong><span>{u.email}</span></div>
                <UserPlus size={16} />
              </button>
            ))}
          </div>
        )}

        <div className="section-title">Messages</div>
        <div className="conversation-list">
          {conversations.map(c => {
            const person = c.participants?.find(p => String(p._id) !== String(user.id));
            return (
              <button key={c._id} className={`conversation ${active?._id === c._id ? "active" : ""}`}
                onClick={() => openConversation(c)}>
                <div className="avatar">{person?.username?.[0]?.toUpperCase() || "?"}</div>
                <div className="conversation-copy">
                  <strong>{person?.username || "Private chat"}</strong>
                  <span>{c.lastMessage?.text || "Start a conversation"}</span>
                </div>
                {person?.isOnline && <Circle size={9} fill="currentColor" />}
              </button>
            );
          })}
          {!conversations.length && <div className="empty-side">Search for a user above to start chatting.</div>}
        </div>
      </aside>

      <main className={`chat ${!mobileList ? "chat-open" : ""}`}>
        {active && other ? (
          <>
            <header className="chat-header">
              <button className="mobile-back icon-btn" onClick={() => setMobileList(true)}><ArrowLeft size={20} /></button>
              <div className="avatar">{other.username[0].toUpperCase()}</div>
              <div className="chat-person">
                <strong>{other.username}</strong>
                <span>{other.isOnline ? "Online" : other.lastSeen ? `Last seen ${new Date(other.lastSeen).toLocaleString()}` : "Offline"}</span>
              </div>
              <div className="status-dot">{other.isOnline ? "●" : "○"}</div>
            </header>

            <div className="messages">
              {messages.map(m => {
                const mine = String(m.sender?._id || m.sender) === String(user.id);
                return (
                  <div key={m._id} className={`message-row ${mine ? "mine" : ""}`}>
                    {!mine && <div className="avatar tiny">{m.sender?.username?.[0]?.toUpperCase() || "?"}</div>}
                    <div className="bubble-wrap">
                      <div className="bubble">{m.text}</div>
                      <div className="time">{new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} {mine && <Check size={12} />}</div>
                    </div>
                  </div>
                );
              })}
              {typing && typing.userId !== user.id && <div className="typing">{typing.username} is typing…</div>}
            </div>

            <form className="composer" onSubmit={sendMessage}>
              <input value={text}
                onChange={e => {
                  setText(e.target.value);
                  socket.emit("typing:start", active._id);
                  clearTimeout(window.__pulseTyping);
                  window.__pulseTyping = setTimeout(() => socket.emit("typing:stop", active._id), 900);
                }}
                onBlur={() => socket.emit("typing:stop", active._id)}
                placeholder={`Message ${other.username}...`} />
              <button className="send" disabled={!text.trim()}><Send size={18} /></button>
            </form>
          </>
        ) : (
          <div className="welcome">
            <MessageCircle size={52} />
            <h2>Your private messages</h2>
            <p>Search for someone and start a secure 1-to-1 conversation.</p>
          </div>
        )}
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);
