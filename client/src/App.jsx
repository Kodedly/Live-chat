import { AuthProvider, useAuth } from "./context/AuthContext";
import AuthScreen from "./components/AuthScreen";
import ChatApp from "./components/ChatApp";

function Main() {
  const { session } = useAuth();
  return session ? <ChatApp /> : <AuthScreen />;
}

export default function App() {
  return (
    <AuthProvider>
      <Main />
    </AuthProvider>
  );
}