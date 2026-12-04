import { Suspense, lazy, useEffect } from "react";
import { useDispatch } from "react-redux";
import { createBrowserRouter, RouterProvider } from "react-router";
import { bootstrapSession } from "../features/auth/state/authThunk";
import ProtectedLayout from "./layouts/ProtectedLayout";
import PublicLayout from "./layouts/PublicLayout";

const LoginForm = lazy(() => import("../features/auth/ui/pages/LoginPage"));
const RegisterForm = lazy(
  () => import("../features/auth/ui/pages/RegisterPage"),
);
const Chat = lazy(() => import("../features/chat/ui/pages/Chat"));

function RouteFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0D0D0D] text-sm text-white/50">
      Loading Cove...
    </div>
  );
}

const AppRoutes = () => {
  const dispatch = useDispatch();

  useEffect(() => {
    dispatch(bootstrapSession());
  }, [dispatch]);

  const router = createBrowserRouter([
    {
      path: "/",
      element: <PublicLayout />,
      children: [
        {
          index: true,
          path: "",
          element: (
            <Suspense fallback={<RouteFallback />}>
              <LoginForm />
            </Suspense>
          ),
        },
        {
          path: "register",
          element: (
            <Suspense fallback={<RouteFallback />}>
              <RegisterForm />
            </Suspense>
          ),
        },
      ],
    },
    {
      path: "/chat",
      element: <ProtectedLayout />,
      children: [
        {
          index: true,
          element: (
            <Suspense fallback={<RouteFallback />}>
              <Chat />
            </Suspense>
          ),
        },
      ],
    },
  ]);
  return <RouterProvider router={router} />;
};

export default AppRoutes;
