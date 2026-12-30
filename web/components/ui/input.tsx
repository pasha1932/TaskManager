type InputProps = React.ComponentProps<'input'> & { label: string; error?: string };

export function Input({ label, error, id, name, ...props }: InputProps) {
  const inputId = id ?? name;
  return (
    <div className="mb-4">
      <label htmlFor={inputId} className="mb-1 block text-sm font-medium">{label}</label>
      <input
        id={inputId}
        name={name}
        aria-invalid={error ? true : undefined}
        className="w-full rounded-md border px-3 py-2 aria-invalid:border-red-500"
        {...props}
      />
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  );
}
