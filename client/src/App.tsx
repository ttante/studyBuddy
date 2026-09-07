import { BrowserRouter, Routes, Route } from "react-router-dom";
import { HomePage } from "./pages/HomePage.js";
import { PackViewPage } from "./pages/PackViewPage.js";

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/pack/:packId" element={<PackViewPage />} />
      </Routes>
    </BrowserRouter>
  );
}
