import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

const SignIn = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { signIn, isConfigured } = useAuth();

  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ?? "/";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfigured) {
      toast.error("Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.");
      return;
    }
    setSubmitting(true);
    try {
      const { error } = await signIn(email, password);
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Signed in");
      navigate(from, { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex">
      {/* Left panel */}
      <div className="hidden lg:flex lg:w-1/2 bg-primary items-center justify-center p-10">
        <div className="max-w-md space-y-6 animate-fade-in-up">
          <div className="h-16 w-16 bg-accent flex items-center justify-center">
            <span className="text-accent-foreground text-2xl font-bold font-mono">AI</span>
          </div>
          <h2 className="text-3xl font-bold text-primary-foreground tracking-tight">
            Your intelligent assistant, always ready.
          </h2>
          <p className="text-primary-foreground/60 text-sm leading-relaxed">
            Web search, session summaries, image generation, and document analysis — all in one place.
          </p>
        </div>
      </div>

      {/* Right panel */}
      <div className="flex-1 flex items-center justify-center p-10">
        <div className="w-full max-w-sm space-y-8 animate-fade-in-up">
          <Button variant="ghost" size="sm" className="p-0 h-auto font-normal" asChild>
            <Link to="/" className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground">
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </Link>
          </Button>

          <div className="space-y-2">
            <h1 className="text-2xl font-bold tracking-tight">Sign In</h1>
            <p className="text-sm text-muted-foreground">Enter your credentials to continue</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="label-caps text-muted-foreground">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                className="w-full h-10 px-3 text-sm border border-border bg-background focus:outline-none focus:border-accent transition-colors placeholder:text-muted-foreground"
              />
            </div>
            <div className="space-y-1.5">
              <label className="label-caps text-muted-foreground">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="w-full h-10 px-3 text-sm border border-border bg-background focus:outline-none focus:border-accent transition-colors placeholder:text-muted-foreground"
              />
            </div>

            <Button type="submit" variant="accent" className="w-full btn-caps" disabled={submitting}>
              {submitting ? "Signing in…" : "Sign In"}
            </Button>
          </form>

          <p className="text-xs text-muted-foreground text-center">
            Don't have an account?{" "}
            <Link to="/signup" className="text-accent hover:underline">
              Sign Up
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default SignIn;
