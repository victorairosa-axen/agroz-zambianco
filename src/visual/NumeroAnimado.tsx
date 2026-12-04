import { AnimatePresence, motion } from "motion/react";
import { EXPO, MOLA } from "./movimento";
import { formatarNumero, partirDigitos, type Formato } from "./logica";

const DIGITOS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

/**
 * Número com dígitos que rolam (odômetro, estilo bento): cada casa é uma coluna 0–9 que desliza
 * com mola até o dígito novo; separadores trocam com crossfade. Algarismos tabulares.
 * O leitor de tela recebe o texto inteiro.
 */
export function NumeroAnimado({
  valor,
  formato = "inteiro",
  className = "",
}: {
  valor: number;
  formato?: Formato | undefined;
  className?: string | undefined;
}) {
  const texto = formatarNumero(valor, formato);
  const colunas = partirDigitos(texto);
  return (
    <span className={`na ${className}`} role="text" aria-label={texto}>
      <span aria-hidden className="na__trilho">
        {colunas.map((c) =>
          c.digito === null ? (
            <AnimatePresence key={c.chave} mode="popLayout" initial={false}>
              <motion.span
                key={c.caractere}
                className="na__sep"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={EXPO}
              >
                {c.caractere === " " ? " " : c.caractere}
              </motion.span>
            </AnimatePresence>
          ) : (
            <span key={c.chave} className="na__col">
              <motion.span
                className="na__pilha"
                initial={{ y: "0%" }}
                animate={{ y: `${-c.digito * 10}%` }}
                transition={MOLA}
              >
                {DIGITOS.map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </motion.span>
              <span className="na__medida">0</span>
            </span>
          ),
        )}
      </span>
    </span>
  );
}
