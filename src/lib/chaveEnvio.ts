/** Trava de idempotência em memória para chaves de envio dentro do processo. */
export function criarTravaDeEnvio() {
  const usadas = new Set<string>();
  const emAndamento = new Set<string>();

  return {
    reservar(chave: string | undefined): boolean {
      if (!chave) return true; // Compatibilidade para clientes antigos sem chave.
      if (usadas.has(chave) || emAndamento.has(chave)) return false;
      emAndamento.add(chave);
      return true;
    },
    concluir(chave: string | undefined) {
      if (!chave) return;
      emAndamento.delete(chave);
      usadas.add(chave);
    },
  };
}
