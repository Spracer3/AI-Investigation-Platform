import React from "react";
import { Routes, Route } from "react-router-dom";
import SignUp from "./components/SignUp.jsx";
import Login from "./components/Login.jsx";
import { ToastContainer } from "react-toastify";
import Home from "./pages/Home.jsx";
import CasesPage from "./pages/CasesPage.jsx";
import NewCasePage from "./pages/NewCasePage.jsx";
import CaseDetailPage from "./pages/CaseDetailPage.jsx";
import UserDataContext from "./context/UserDataContext.jsx";
import { useDispatch, useSelector } from "react-redux";
import "react-toastify/dist/ReactToastify.css";
import { useNavigate } from "react-router-dom";
import { Navigate } from "react-router-dom";

const LoadingScreen = () => (
  <div className="min-h-screen bg-gray-50 flex items-center justify-center">
    <div className="text-center">
      <div className="w-12 h-12 rounded-full border-4 border-gray-200 border-t-black animate-spin mx-auto mb-4"></div>
      <p className="text-gray-600">Loading...</p>
    </div>
  </div>
);

const ProtectedRoute = ({ children, isAuthenticated, isLoading }) => {
  if (isLoading) {
    return <LoadingScreen />;
  }
  
  return isAuthenticated ? children : <Navigate to="/login" />;
};

const App = () => {
  const userData = useSelector((state) => state.user.userData);
  const authLoading = useSelector((state) => state.user.authLoading);
  const navigate = useNavigate();
  
  return (
    <div>
      <ToastContainer
        position="top-left"
        hideProgressBar={true}
        autoClose={1000}
        theme="dark"
        toastStyle={{
          background: "#18181b",
          color: "#fafafa",
          borderRadius: "10px",
          fontWeight: "500",
          boxShadow: "0 4px 24px rgba(0,0,0,0.5)",
        }}
      />
      <UserDataContext />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/signup" element={userData ? <Navigate to="/" /> : <SignUp />} />
        <Route path="/login" element={userData ? <Navigate to="/" /> : <Login />} />
        <Route
          path="/cases"
          element={
            <ProtectedRoute isAuthenticated={!!userData} isLoading={authLoading}>
              <CasesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/new-case"
          element={
            <ProtectedRoute isAuthenticated={!!userData} isLoading={authLoading}>
              <NewCasePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/case/:id"
          element={
            <ProtectedRoute isAuthenticated={!!userData} isLoading={authLoading}>
              <CaseDetailPage />
            </ProtectedRoute>
          }
        />
      </Routes>
    </div>
  );
};

export default App;
