// The workspace is a full-screen experience — it must not be wrapped by the
// root layout's padding or any container styles. This layout is intentionally
// minimal and only adds the html/body passthrough.
export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
