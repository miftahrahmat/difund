export function ErrorBox({ children }: { children: React.ReactNode }) {
  return (
    <div role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
      {children}
    </div>
  );
}
