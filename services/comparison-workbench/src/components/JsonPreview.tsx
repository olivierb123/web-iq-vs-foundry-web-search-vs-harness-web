export function JsonPreview({ value, label }: { value: unknown; label: string }) {
  return <pre className="request-json" tabIndex={0} aria-label={label}><code>{JSON.stringify(value, null, 2)}</code></pre>;
}