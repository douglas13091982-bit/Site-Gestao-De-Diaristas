import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import { Input } from "@/components/ui/input";

export type SearchableOption = { value: string; label: string };

type Props = {
  id?: string;
  value: string;
  options: SearchableOption[];
  onChange: (value: string) => void;
  placeholder: string;
  disabled?: boolean;
  loading?: boolean;
  className?: string;
  emptyMessage?: string;
};

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleLowerCase("pt-BR");
}

/** Campo de busca com sugestões, sem depender do seletor nativo do navegador. */
export function SearchableSelect({
  id,
  value,
  options,
  onChange,
  placeholder,
  disabled = false,
  loading = false,
  className,
  emptyMessage = "Nenhum resultado encontrado.",
}: Props) {
  const selectedLabel = options.find((option) => option.value === value)?.label ?? "";
  const [search, setSearch] = useState(selectedLabel);
  const [open, setOpen] = useState(false);
  const filtered = useMemo(() => {
    const term = normalize(search);
    return options
      .filter((option) => !term || normalize(option.label).includes(term) || normalize(option.value).includes(term))
      .slice(0, 50);
  }, [options, search]);

  useEffect(() => {
    if (!open) setSearch(selectedLabel);
  }, [selectedLabel, open]);

  return (
    <div className="relative" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false); }}>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 z-[1] size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          autoComplete="off"
          value={search}
          placeholder={loading ? "Carregando opções…" : placeholder}
          disabled={disabled || loading}
          className={className ? className + " pl-9 pr-10" : "pl-9 pr-10"}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            const next = event.target.value;
            setSearch(next);
            setOpen(true);
            if (value) onChange("");
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
          }}
        />
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      </div>
      {open && !disabled && !loading && (
        <div role="listbox" className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-[rgba(10,69,69,.14)] bg-white p-1 shadow-[0_16px_36px_-18px_rgba(10,69,69,.35)]">
          {filtered.length ? filtered.map((option) => (
            <button
              key={option.value}
              type="button"
              role="option"
              aria-selected={option.value === value}
              className="flex w-full items-center rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-[var(--bc-navy)] transition-colors hover:bg-[#f0f6f2] focus:bg-[#f0f6f2] focus:outline-none"
              onClick={() => {
                setSearch(option.label);
                setOpen(false);
                onChange(option.value);
              }}
            >
              {option.label}
            </button>
          )) : (
            <p className="px-3 py-3 text-sm text-muted-foreground">{emptyMessage}</p>
          )}
        </div>
      )}
    </div>
  );
}
