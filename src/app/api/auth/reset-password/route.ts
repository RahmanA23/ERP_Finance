import { NextRequest, NextResponse } from "next/server";
import { AuthService } from "@/server/auth/auth.service";
import { checkRateLimit, incrementRateLimit } from "@/lib/rate-limit";

const authService = new AuthService();

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { token, password } = body;

    if (!token || !password) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Token and password are required.",
          },
        },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        {
          error: {
            code: "WEAK_PASSWORD",
            message: "Password must be at least 8 characters.",
          },
        },
        { status: 400 }
      );
    }

    // Rate limit by token
    const rateCheck = checkRateLimit(`reset:${token}`, "login");
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: { code: "RATE_LIMITED", message: "Too many attempts. Please request a new reset link." } },
        { status: 429 }
      );
    }
    incrementRateLimit(`reset:${token}`, "login");

    const result = await authService.resetPassword({ token, password });

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({ message: result.data?.message });
  } catch {
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." } },
      { status: 500 }
    );
  }
}
