import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider, createBrowserRouter } from "react-router-dom";
import { GuestRoute, ProtectedRoute } from "@/components/AuthRoutes";
import { AuthProvider } from "@/contexts/AuthContext";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Index from "./pages/Index.tsx";
import SignIn from "./pages/SignIn.tsx";
import SignUp from "./pages/SignUp.tsx";
import NotFound from "./pages/NotFound.tsx";

const queryClient = new QueryClient();

const baseUrl = import.meta.env.BASE_URL ?? "/";
const routerBasename =
  baseUrl !== "/" && baseUrl !== "./" ? baseUrl.replace(/\/$/, "") : undefined;

const router = createBrowserRouter(
  [
    {
      path: "/",
      element: (
        <ProtectedRoute>
          <Index />
        </ProtectedRoute>
      ),
    },
    {
      path: "/signin",
      element: (
        <GuestRoute>
          <SignIn />
        </GuestRoute>
      ),
    },
    {
      path: "/signup",
      element: (
        <GuestRoute>
          <SignUp />
        </GuestRoute>
      ),
    },
    { path: "*", element: <NotFound /> },
  ],
  routerBasename ? { basename: routerBasename } : undefined,
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <RouterProvider router={router} />
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
