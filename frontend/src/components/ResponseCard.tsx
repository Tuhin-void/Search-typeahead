interface Props {
  message: string | null;
}

export function ResponseCard({ message }: Props) {
  if (!message) return null;
  return (
    <div className="ack" role="status">
      <span className="ack__dot" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
