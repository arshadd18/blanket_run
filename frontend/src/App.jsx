// OWNER: fourth teammate. Routes per role; each page lives in pages/<role>/.
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { SocketProvider } from "./context/SocketContext.jsx";

const Placeholder = ({ name }) => (
  <div className="p-8">
    <h1 className="text-2xl font-semibold">Blanket Run</h1>
    <p className="mt-2 text-gray-600">{name} (to build)</p>
  </div>
);

export default function App() {
  return (
    <SocketProvider enabled>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Placeholder name="Login / sign up with role picker" />} />
          <Route path="/volunteer" element={<Placeholder name="Volunteer board + my trips" />} />
          <Route path="/shelter" element={<Placeholder name="Shelter needs + incoming trips" />} />
          <Route path="/provider" element={<Placeholder name="Provider stock + history" />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </SocketProvider>
  );
}
