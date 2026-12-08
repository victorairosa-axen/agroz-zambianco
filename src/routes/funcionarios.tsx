import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UserPlus, Users, Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FuncionariosFolha } from "@/components/finance/FuncionariosFolha";
import { FuncionarioFormDialog } from "@/components/funcionarios/FuncionarioFormDialog";
import { FuncionariosList } from "@/components/funcionarios/FuncionariosList";
import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { abaDaBusca, abaValida } from "@/components/layout/abaNaUrl";

export const Route = createFileRoute("/funcionarios")({
  validateSearch: abaDaBusca,
  component: FuncionariosPage,
});

const ABAS = ["funcionarios", "folha"] as const;

function FuncionariosPage() {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const navigate = useNavigate({ from: Route.fullPath });
  const aba = abaValida(Route.useSearch().aba, ABAS, "funcionarios");

  return (
    <div className="flex h-full flex-col space-y-5 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="inline-grid h-10 w-10 place-items-center rounded-xl bg-accent-soft text-accent-ink">
            <Users className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <h2 className="font-display texto-subtitulo font-bold tracking-tight text-ink">
              Gestão de Pessoal
            </h2>
            <p className="texto-pequeno text-ink-3">
              Controle de pessoal e geração de folha de pagamento
            </p>
          </div>
        </div>
        <Button onClick={() => setIsFormOpen(true)} className="gap-2">
          <UserPlus className="h-4 w-4" aria-hidden /> Novo Funcionário
        </Button>
      </div>

      <Tabs
        value={aba}
        onValueChange={(v) => void navigate({ search: { aba: v }, replace: true })}
        className="flex min-h-0 flex-1 flex-col"
      >
        <TabsList className="mb-4 w-full sm:w-fit max-lg:hidden">
          <TabsTrigger value="funcionarios" className="flex-1 gap-2 px-5 sm:flex-none">
            <Users className="h-3.5 w-3.5" aria-hidden /> Funcionários
          </TabsTrigger>
          <TabsTrigger value="folha" className="flex-1 gap-2 px-5 sm:flex-none">
            <Receipt className="h-3.5 w-3.5" aria-hidden /> Folha de Pagamento
          </TabsTrigger>
        </TabsList>

        <TabsContent value="funcionarios" className="mt-0 min-h-0 flex-1 outline-none">
          <FuncionariosList />
        </TabsContent>

        <TabsContent value="folha" className="mt-0 min-h-0 flex-1 outline-none">
          <FuncionariosFolha />
        </TabsContent>
      </Tabs>

      <FuncionarioFormDialog
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        onSuccess={() => {
          // Refresh logic if needed
        }}
      />
    </div>
  );
}
