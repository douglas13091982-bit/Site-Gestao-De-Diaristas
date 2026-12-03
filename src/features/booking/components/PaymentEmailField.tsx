import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useId } from "react";

export function PaymentEmailField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const id = useId();

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Seu e-mail</Label>
      <Input
        id={id}
        type="email"
        autoComplete="email"
        maxLength={255}
        placeholder="voce@email.com"
        required
        aria-describedby={id + "-help"}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <p id={id + "-help"} className="text-xs text-muted-foreground">
        Usamos este e-mail para processar o pagamento e enviar os dados do agendamento.
      </p>
    </div>
  );
}
