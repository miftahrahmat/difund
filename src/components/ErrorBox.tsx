export function ErrorBox({ children }: { children: React.ReactNode }) {
  return (
    <div role="alert" className="break-words rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800">
      {children}
    </div>
  );
}
