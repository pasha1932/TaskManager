'use client';

import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { applyApiError } from "@/lib/api/form-errors";
import { useAuth } from "@/lib/auth/auth-provider";
import { type LoginInput, loginSchema } from "@/lib/validation/auth";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useForm } from "react-hook-form";

export function LoginForm() {
  const { login } = useAuth();
  const { register, handleSubmit, setError, formState } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    mode: 'onTouched',
  });
  const { errors, isSubmitting } = formState;

  async function onSubmit(values: LoginInput) {
    try {
      await login(values.email, values.password);
      // no redirect here: RedirectIfAuthenticated sends the user to ?next= or /workspaces
    } catch (e) {
      // INVALID_CREDENTIALS stays a form-level error: pinning it to one field would tell which one is wrong
      applyApiError(e, setError);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <FormError message={errors.root?.message} />
      <Input label="Email" type="email" autoComplete="email" {...register('email')} error={errors.email?.message} />
      <Input label="Password" type="password" autoComplete="current-password" {...register('password')} error={errors.password?.message} />
      <Button type="submit" loading={isSubmitting}>Log in</Button>
      <p className="mt-4 text-center text-sm">
        No account? <Link href="/register" className="text-blue-600 underline">Sign up</Link>
      </p>
    </form>
  );
}
