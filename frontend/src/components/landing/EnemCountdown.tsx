const examDate = process.env.NEXT_PUBLIC_ENEM_DATE;

export function EnemCountdown() {
  if (!examDate || !/^\d{4}-\d{2}-\d{2}$/.test(examDate)) return null;

  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const days = Math.round((Date.parse(examDate) - Date.parse(today)) / 86_400_000);
  if (!Number.isFinite(days) || days < 0) return null;

  return (
    <p>
      {days === 0 ? "O ENEM é hoje." : days === 1 ? "Falta 1 dia para o ENEM." : `Faltam ${days} dias para o ENEM.`}
    </p>
  );
}
