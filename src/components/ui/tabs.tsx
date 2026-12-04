import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { motion } from "motion/react";

import { cn } from "@/lib/utils";
import { MOLA } from "@/visual/movimento";

/** Aba ativa e um id por grupo, para o cursor deslizante (onda 1 do redesign). */
const AbasContexto = React.createContext<{ ativa: string | undefined; grupo: string } | null>(null);

/** Mesmo Root do Radix; só acompanha a aba ativa (controlada ou não) para o cursor. */
const Tabs = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Root>
>(({ value, defaultValue, onValueChange, ...props }, ref) => {
  const grupo = React.useId();
  const [interna, setInterna] = React.useState(defaultValue);
  const ativa = value ?? interna;
  const ctx = React.useMemo(() => ({ ativa, grupo }), [ativa, grupo]);
  return (
    <AbasContexto.Provider value={ctx}>
      <TabsPrimitive.Root
        ref={ref}
        {...(value !== undefined ? { value } : {})}
        {...(defaultValue !== undefined ? { defaultValue } : {})}
        onValueChange={(v) => {
          setInterna(v);
          onValueChange?.(v);
        }}
        {...props}
      />
    </AbasContexto.Provider>
  );
});
Tabs.displayName = TabsPrimitive.Root.displayName;

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.List
    ref={ref}
    className={cn(
      "inline-flex h-10 items-center justify-center gap-0.5 rounded-xl border border-[rgba(28,25,23,.05)] bg-[rgba(28,25,23,.055)] p-[3px] text-ink-3",
      className,
    )}
    {...props}
  />
));
TabsList.displayName = TabsPrimitive.List.displayName;

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, children, value, ...props }, ref) => {
  const ctx = React.useContext(AbasContexto);
  const ativa = ctx?.ativa === value;
  return (
    <TabsPrimitive.Trigger
      ref={ref}
      value={value}
      className={cn(
        "relative inline-flex h-full items-center justify-center whitespace-nowrap rounded-[9px] px-3 py-1 text-sm font-semibold cursor-pointer transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed data-[state=active]:text-ink",
        className,
      )}
      {...props}
    >
      {ativa && ctx ? (
        <motion.span
          layoutId={`abas-cursor-${ctx.grupo}`}
          className="abas-ui__cursor"
          transition={MOLA}
          aria-hidden
        />
      ) : null}
      <span className="relative z-[1] inline-flex items-center gap-1.5">{children}</span>
    </TabsPrimitive.Trigger>
  );
});
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      "mt-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      className,
    )}
    {...props}
  />
));
TabsContent.displayName = TabsPrimitive.Content.displayName;

export { Tabs, TabsList, TabsTrigger, TabsContent };
