"use client";

import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { applyApiError } from "@/lib/api/form-errors";
import { useAuth } from "@/lib/auth/auth-provider";
import { type RegisterInput, registerSchema } from "@/lib/validation/auth";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useForm } from "react-hook-form";

export function RegisterForm() {
  const { register: signUp } = useAuth();

  const { register, handleSubmit, setError, formState } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    mode: "onTouched",
  });
  const { errors, isSubmitting } = formState;

  async function onSubmit(values: RegisterInput) {
    try {
      await signUp(values.name, values.email, values.password);
    } catch (e) {
      applyApiError(e, setError, { EMAIL_TAKEN: "email" });
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <FormError message={errors.root?.message} />
      <Input label="Name" type="text" autoComplete="name" {...register("name")} error={errors.name?.message} />
      <Input label="Email" type="email" autoComplete="email" {...register("email")} error={errors.email?.message} />
      <Input
        label="Password"
        type="password"
        autoComplete="new-password"
        {...register("password")}
        error={errors.password?.message}
      />
      <Button type="submit" loading={isSubmitting}>
        Sign up
      </Button>
      <p className="mt-4 text-center text-sm">
        Already have an account?{" "}
        <Link href="/login" className="text-blue-600 underline">
          Log in
        </Link>
      </p>
    </form>
  );
}
