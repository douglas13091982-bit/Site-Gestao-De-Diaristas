import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AdminBookingSoundSettings } from "@/components/AdminBookingAlarm";
import { AdminPageHeader } from "./admin";

export const Route = createFileRoute("/_authenticated/admin/bookings")({
  component: BookingsLayout,
});

function BookingsLayout() {
  const path = useRouterState({ select: s => s.location.pathname });
  if (path !== "/admin/bookings") return <Outlet />;
  return <BookingsList />;
}

function BookingsList() {
  const q = useQuery({
    queryKey: ["admin-bookings"],
    queryFn: async () => (await supabase
      .from("bookings")
      .select("id,client_email,booking_date,status,total_price,payment_status,city,professional_id,professional:profiles!bookings_professional_id_fkey(full_name,profile_photo)")
      .order("created_at",{ascending:false})
      .limit(200)).data ?? [],
  });
  return (
    <div className="p-4 md:p-8">
      <AdminPageHeader title="Agendamentos" subtitle="Todas as reservas da plataforma" />
      <AdminBookingSoundSettings />
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
        <table role="table" aria-label="Agendamentos" className="admin-data-table w-full text-sm min-w-[820px]">
          <thead role="rowgroup" className="bg-slate-50 text-slate-600 text-xs uppercase">
            <tr role="row"><th role="columnheader" scope="col" className="text-left p-3">Cliente</th><th role="columnheader" scope="col" className="text-left p-3">Diarista</th><th role="columnheader" scope="col" className="text-left p-3">Data</th><th role="columnheader" scope="col" className="text-left p-3">Cidade</th><th role="columnheader" scope="col" className="text-left p-3">Valor</th><th role="columnheader" scope="col" className="text-left p-3">Status</th><th role="columnheader" scope="col" className="text-left p-3">Pagamento</th></tr>
          </thead>
          <tbody role="rowgroup">
            {(q.data ?? []).map((b: any) => (
              <tr role="row" key={b.id} className="border-t border-slate-100">
                <td role="cell" className="p-3 font-medium"><span className="admin-cell-label" aria-hidden="true">Cliente</span>{b.client_email ?? "—"}</td>
                <td role="cell" className="p-3"><span className="admin-cell-label" aria-hidden="true">Diarista</span>
                  {b.professional?.full_name ? (
                    <div className="flex items-center gap-2">
                      {b.professional.profile_photo ? (
                        <img src={b.professional.profile_photo} alt="" className="h-7 w-7 rounded-full object-cover" />
                      ) : (
                        <div className="h-7 w-7 rounded-full bg-emerald-100 text-emerald-700 text-xs flex items-center justify-center font-semibold">
                          {b.professional.full_name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <span className="text-slate-700">{b.professional.full_name}</span>
                    </div>
                  ) : (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">Aguardando</span>
                  )}
                </td>
                <td role="cell" className="p-3 text-slate-600"><span className="admin-cell-label" aria-hidden="true">Data</span>{b.booking_date ?? "—"}</td>
                <td role="cell" className="p-3 text-slate-600"><span className="admin-cell-label" aria-hidden="true">Cidade</span>{b.city ?? "—"}</td>
                <td role="cell" className="p-3 font-semibold"><span className="admin-cell-label" aria-hidden="true">Valor</span>R$ {Number(b.total_price ?? 0).toFixed(2)}</td>
                <td role="cell" className="p-3"><span className="admin-cell-label" aria-hidden="true">Status</span><span className="text-xs px-2 py-0.5 rounded-full bg-slate-100">{b.status}</span></td>
                <td role="cell" className="p-3"><span className="admin-cell-label" aria-hidden="true">Pagamento</span><span className="text-xs px-2 py-0.5 rounded-full bg-slate-100">{b.payment_status ?? "—"}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        {q.data?.length === 0 && <div className="p-6 text-center text-slate-500">Nenhum agendamento.</div>}
      </div>
    </div>
  );
}