type ButtonProps = React.ComponentProps<'button'> & { loading?: boolean };

export function Button({ loading, disabled, children, className = 'w-full', ...props }: ButtonProps) {
  return (
    <button
      disabled={disabled || loading}
      className={`rounded-md bg-blue-600 px-4 py-2 font-medium text-white disabled:opacity-60 ${className}`}
      {...props}
    >
      {loading ? '…' : children}
    </button>
  );
}
