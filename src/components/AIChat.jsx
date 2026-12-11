import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { auth } from "../services/firebase/config";

export default function AIChat() {
  const { user } = useAuth();

  const [isOpen, setIsOpen] = useState(false);
  const launcherRef = useRef(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);

  const sendMessage = async () => {
    if (!user || !text.trim() || loading) return;

    const message = text.trim();

    setMessages(prev => [
      ...prev,
      { role: "user", content: message }
    ]);

    setText("");
    setLoading(true);

    try {
      const token = await auth.currentUser.getIdToken();

      const response = await fetch(
        "/api/agent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ message })
        }
      );

      const data = await response.json().catch(() => null);
      if (!data) {
        throw new Error("The assistant server is unavailable. Please try again shortly.");
      }

      if (!response.ok) {
        throw new Error(data.error || "Request failed");
      }

      setMessages(prev => [
        ...prev,
        { role: "assistant", content: data.reply }
      ]);
    } catch (error) {
      setMessages(prev => [
        ...prev,
        {
          role: "assistant",
          content: error instanceof TypeError
            ? "The assistant server is unavailable. Please try again shortly."
            : error.message
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const closeChat = () => {
    setIsOpen(false);
    launcherRef.current?.focus();
  };

  return (
    <>
      <button
        type="button"
        className="ai-launcher"
        ref={launcherRef}
        aria-expanded={isOpen}
        aria-controls="forme-assistant"
        onClick={() => setIsOpen(open => !open)}
      >
        {isOpen ? "Close AI chat" : "AI chat"}
      </button>
      <section
        id="forme-assistant"
        className="ai-panel"
        aria-labelledby="forme-assistant-heading"
        hidden={!isOpen}
        onKeyDown={event => {
          if (event.key === "Escape") closeChat();
        }}
      >
        <div className="ai-heading">
          <div>
            <strong id="forme-assistant-heading">FORME Assistant</strong>
            <p>What can I help you with?</p>
          </div>
        </div>

        {user ? (
          <>
            <div className="ai-messages">
              {messages.length === 0 && (
                <div className="ai-welcome">
                  {user.role === "admin"
                    ? "Manage products, inventory and store operations."
                    : "Find products, manage your cart and check your orders."}
                </div>
              )}

              {messages.map((msg, index) => (
                <div className={`message ${msg.role}`} key={index}>
                  {msg.content}
                </div>
              ))}

              {loading && <p>Assistant is thinking...</p>}
            </div>

            <div className="ai-input">
              <input
                aria-label="Message"
                value={text}
                onChange={e => setText(e.target.value)}
                onKeyDown={e => {
                  if (e.key === "Enter") sendMessage();
                }}
                placeholder="Ask anything..."
              />

              <button onClick={sendMessage} disabled={loading}>
                Send
              </button>
            </div>
          </>
        ) : (
          <div className="ai-messages">
            <Link to="/login" className="ai-sign-in" onClick={closeChat}>Sign in</Link>
            {" to chat with the FORME Assistant."}
          </div>
        )}
      </section>
    </>
  );
}
