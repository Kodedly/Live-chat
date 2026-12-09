import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { BASE_URL } from "../lib/api";

export function useSocket(token, onAuthError) {
  const [socket, setSocket] = useState(null);
  const [status, setStatus] = useState("connecting");

  // Keep the latest callback without restarting the connection when it changes
  const onAuthErrorRef = useRef(onAuthError);
  useEffect(() => {
    onAuthErrorRef.current = onAuthError;
  });

  useEffect(() => {
    const options = { auth: { token } };
    const s = BASE_URL ? io(BASE_URL, options) : io(options);
    setSocket(s);

    s.on("connect", () => setStatus("connected"));
    s.on("disconnect", () => setStatus("disconnected"));
    s.on("connect_error", (err) => {
      setStatus("error");
      if (
        err.message === "Invalid or expired token" ||
        err.message === "Authentication required"
      ) {
        onAuthErrorRef.current?.();
      }
    });

    // Cleanup: close the connection when the component goes away
    return () => {
      s.disconnect();
    };
  }, [token]);

  return { socket, status };
}