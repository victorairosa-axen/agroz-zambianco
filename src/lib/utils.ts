import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

/** Converte "AAAA-MM-DD" (data sem horário) em Date local, sem deslocar o dia por fuso. */
export function parseDataLocal(date: string | Date): Date {
  if (date instanceof Date) return date;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(date);
}

/** Data de hoje no fuso local, no formato "AAAA-MM-DD" (para campos de data). */
export function hojeISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Data sem horário (ou timestamp) em dd/mm/aaaa. */
export function formatDataBR(date: string | Date | null | undefined): string {
  if (!date) return "-";
  return parseDataLocal(date).toLocaleDateString("pt-BR");
}

export function formatDate(date: string | Date | null | undefined): string {
  if (!date) return "-";
  return format(parseDataLocal(date), "dd MMM yyyy", { locale: ptBR });
}

export function formatHectares(value: number | null | undefined): string {
  if (value == null) return "-";
  return (
    new Intl.NumberFormat("pt-BR", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 2,
    }).format(value) + " ha"
  );
}
