'use client';

import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { useCreateWorkspace } from "@/features/workspaces/api";
import { applyApiError } from "@/lib/api/form-errors";
import { createWorkspaceSchema, type CreateWorkspaceInput } from "@/lib/validation/workspace";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";

export function CreateWorkspaceForm() {
  const router = useRouter();
  const createWorkspace = useCreateWorkspace();
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } =
    useForm<CreateWorkspaceInput>({ resolver: zodResolver(createWorkspaceSchema) });

  async function onSubmit(values: CreateWorkspaceInput) {
    try {
      const ws = await createWorkspace.mutateAsync(values);
      router.push(`/w/${ws.id}/projects`);
    } catch (e) {
      applyApiError(e, setError);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <FormError message={errors.root?.message} />
      <Input label="Workspace name" {...register('name')} error={errors.name?.message} />
      <Button type="submit" loading={isSubmitting}>Create</Button>
    </form>
  );
}
