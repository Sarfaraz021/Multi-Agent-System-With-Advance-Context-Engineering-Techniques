import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

const SignUp = () => {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();
  const { signUp, isConfigured } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfigured) {
      toast.error("Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.");
      return;
    }
    if (password.length < 6) {
      toast.error("Password must be at least 6 characters.");
      return;
    }
    setSubmitting(true);
    try {
      const { error, session } = await signUp(name, email, password);
      if (error) {
        toast.error(error.message);
        return;
      }
      if (session) {
        toast.success("Welcome!");
        navigate("/", { replace: true });
      } else {
        toast.success("Check your email to confirm your account, then sign in.");
        navigate("/signin", { replace: true });
      }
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
            Start building with AI today.
          </h2>
          <p className="text-primary-foreground/60 text-sm leading-relaxed">
            Create your account and unlock web search, session memory, image generation, and more.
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
            <h1 className="text-2xl font-bold tracking-tight">Create Account</h1>
            <p className="text-sm text-muted-foreground">Sign up to get started</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="label-caps text-muted-foreground">Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                required
                className="w-full h-10 px-3 text-sm border border-border bg-background focus:outline-none focus:border-accent transition-colors placeholder:text-muted-foreground"
              />
            </div>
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
              {submitting ? "Creating…" : "Create Account"}
            </Button>
          </form>

          <p className="text-xs text-muted-foreground text-center">
            Already have an account?{" "}
            <Link to="/signin" className="text-accent hover:underline">
              Sign In
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default SignUp;
