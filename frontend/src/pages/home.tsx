import { useState, useEffect } from "react";
import { NavLink } from "react-router-dom";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Activity, BarChart3, Bot } from "lucide-react";

export default function Home() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // check_auth gate for Get Started target (preserved from original home.tsx)
    const checkLoginStatus = async () => {
      try {
        setIsLoading(true);
        const response = await fetch("/api/auth/check_auth", {
          credentials: "include",
        });
        const data = await response.json();
        setIsLoggedIn(data.authenticated);
      } catch (error) {
        console.error("Error checking authentication status:", error);
        setIsLoggedIn(false);
      } finally {
        setIsLoading(false);
      }
    };

    checkLoginStatus();
  }, []);

  const getStartedTarget = isLoggedIn ? "/dashboard" : "/signup";

  const features = [
    {
      icon: <Activity className="size-6 text-primary" />,
      title: "Live Form Coaching",
      description:
        "Get real-time rep counting and form grading from your webcam. No hardware required.",
    },
    {
      icon: <BarChart3 className="size-6 text-primary" />,
      title: "Workout Logging",
      description:
        "Track every session. Search, review, and measure your progress over time.",
    },
    {
      icon: <Bot className="size-6 text-primary" />,
      title: "Coach Blaze AI",
      description:
        "Ask your personal AI fitness coach anything — technique tips, programming, recovery.",
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Hero section */}
      <section className="flex flex-1 flex-col items-center justify-center gap-8 px-4 py-24 text-center">
        <div className="space-y-4">
          <h1 className="text-5xl font-black tracking-tight text-foreground sm:text-6xl">
            FORM FITNESS
          </h1>
          <p className="mx-auto max-w-lg text-lg text-muted-foreground">
            The all-in-one app to track workouts, improve form with real-time
            feedback, and reach your fitness goals.
          </p>
        </div>

        <Button
          asChild
          size="lg"
          className="min-w-[160px]"
          disabled={isLoading}
        >
          <NavLink to={getStartedTarget}>Get Started</NavLink>
        </Button>

        <p className="text-sm text-muted-foreground">
          Already have an account?{" "}
          <NavLink
            to="/login"
            className="text-primary underline-offset-4 hover:underline"
          >
            Log in
          </NavLink>
        </p>
      </section>

      {/* Feature cards */}
      <section className="border-t border-border bg-card/50 px-4 py-16">
        <div className="mx-auto max-w-4xl">
          <h2 className="mb-8 text-center text-2xl font-semibold text-foreground">
            Everything you need to train smarter
          </h2>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
            {features.map((feature) => (
              <Card key={feature.title} className="text-center">
                <CardHeader className="items-center pb-2">
                  <div className="mb-2 flex size-12 items-center justify-center rounded-full bg-accent-teal/20">
                    {feature.icon}
                  </div>
                  <CardTitle className="text-base">{feature.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">
                    {feature.description}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
