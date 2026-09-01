import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UserPlus, Users, Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FuncionariosFolha } from "@/components/finance/FuncionariosFolha";
import { FuncionarioFormDialog } from "@/components/funcionarios/FuncionarioFormDialog";
import { FuncionariosList } from "@/components/funcionarios/FuncionariosList";
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/funcionarios")({
  component: FuncionariosPage,
});

function FuncionariosPage() {
  const [isFormOpen, setIsFormOpen] = useState(false);

  return (
    <div className="space-y-6 pb-12 flex flex-col h-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-sidebar-primary/10 flex items-center justify-center">
            <Users className="w-5 h-5 text-sidebar-primary" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-foreground tracking-wide uppercase">
              Gestão de Pessoal
            </h2>
            <p className="text-xs text-muted-foreground font-medium">
              Controle de pessoal e geração de folha de pagamento
            </p>
          </div>
        </div>
        <Button
          onClick={() => setIsFormOpen(true)}
          className="gap-2 font-bold uppercase tracking-wide bg-sidebar-primary text-sidebar-primary-foreground shadow-md hover:shadow-lg transition-all"
        >
          <UserPlus className="w-4 h-4" /> Novo Funcionário
        </Button>
      </div>

      <Tabs defaultValue="funcionarios" className="flex-1 flex flex-col min-h-0">
        <TabsList className="grid w-full sm:w-fit grid-cols-2 mb-6">
          <TabsTrigger
            value="funcionarios"
            className="gap-2 uppercase font-bold text-[10px] px-8 py-2.5"
          >
            <Users className="w-3.5 h-3.5" /> Funcionários
          </TabsTrigger>
          <TabsTrigger value="folha" className="gap-2 uppercase font-bold text-[10px] px-8 py-2.5">
            <Receipt className="w-3.5 h-3.5" /> Folha de Pagamento
          </TabsTrigger>
        </TabsList>

        <TabsContent value="funcionarios" className="flex-1 min-h-0 mt-0 outline-none">
          <FuncionariosList />
        </TabsContent>

        <TabsContent value="folha" className="flex-1 min-h-0 mt-0 outline-none">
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
