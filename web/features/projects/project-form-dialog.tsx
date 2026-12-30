"use client";

import { useEffect, useRef } from "react";
import { useCreateProject, useUpdateProject, type Project } from "./api";
import { projectSchema, type ProjectInput } from "@/lib/validation/project";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { applyApiError } from "@/lib/api/form-errors";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

type Props = { wsId: string; project?: Project; onClose: () => void };

export function ProjectFormDialog({ wsId, project, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const create = useCreateProject(wsId);
  const update = useUpdateProject(wsId);
  const mutation = project ? update : create;

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ProjectInput>({
    resolver: zodResolver(projectSchema),
    defaultValues: {
      name: project?.name ?? "",
      description: project?.description ?? "",
    },
  });

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  async function onSubmit(values: ProjectInput) {
    try {
      if (project) {
        await update.mutateAsync({ id: project.id, ...values });
        toast.success("Project updated");
      } else {
        await create.mutateAsync({
          name: values.name,
          description: values.description || undefined,
        });
        toast.success("Project created");
      }
      onClose();
    } catch (e) {
      applyApiError(e, setError);
    }
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      className="m-auto w-full max-w-md rounded-xl p-6 backdrop:bg-black/40"
    >
      <h2 className="mb-4 text-lg font-semibold">
        {project ? "Edit project" : "Create project"}
      </h2>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <FormError message={errors.root?.message} />
        <Input
          label="Name"
          {...register("name")}
          error={errors.name?.message}
        />
        <label className="mb-1 block text-sm font-medium" htmlFor="description">
          Description
        </label>
        <textarea
          id="description"
          rows={4}
          {...register("description")}
          className="mb-1 w-full rounded-md border px-3 py-2"
        />
        {errors.description && (
          <p className="mb-2 text-sm text-red-600">
            {errors.description.message}
          </p>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2">
            Cancel
          </button>
          <Button type="submit" className="w-auto" loading={mutation.isPending}>
            Save
          </Button>
        </div>
      </form>
    </dialog>
  );
}
