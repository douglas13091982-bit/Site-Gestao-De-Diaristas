import { createFileRoute, Link } from "@tanstack/react-router";
import { Header } from "@/components/Header";
import { ArrowRight, ArrowUpRight, CalendarDays, Wallet, UsersRound, Smartphone, ShieldCheck, Star, MapPin, CheckCircle2, UserPlus, CalendarCheck, HeartHandshake, Sparkles, Plus, Minus, BriefcaseBusiness, UserRound } from "lucide-react";
import { useState } from "react";
import heroPhoto from "@/assets/hero-profissional-limpeza.webp";
import valorizamosPhoto from "@/assets/gersepa-valorizamos-voce.webp";

export const Route = createFileRoute("/seja-diarista")({
  head: () => ({ meta: [
    { title: "Seja Diarista — Gersepa Solutions" },
    { name: "description", content: "Transforme sua experiência em limpeza em novas oportunidades. Cadastre-se gratuitamente na Gersepa Solutions." },
    { property: "og:title", content: "Seja Diarista — Gersepa Solutions" },
    { property: "og:description", content: "Organize sua rotina e encontre novas oportunidades de trabalho em Joinville." },
  ] }),
  component: SejaDiaristaPage,
});

const benefits = [
  { icon: CalendarDays, title: "Sua agenda, suas regras", desc: "Escolha os dias e horários em que deseja trabalhar." },
  { icon: Wallet, title: "Receba pelo seu trabalho", desc: "Receba via Pix conforme as regras da plataforma." },
  { icon: UsersRound, title: "Novas oportunidades", desc: "Conecte-se com clientes da sua região." },
  { icon: Smartphone, title: "Tudo pelo celular", desc: "Organize seus serviços e agendamentos em um só lugar." },
  { icon: ShieldCheck, title: "Suporte e segurança", desc: "Conte com nossa equipe de atendimento." },
  { icon: Star, title: "Valorize sua experiência", desc: "Construa sua reputação através das avaliações." },
];
const steps = [
  { icon: UserPlus, title: "Crie seu cadastro", desc: "Informe seus dados, experiência e especialidades." },
  { icon: ShieldCheck, title: "Valide seu perfil", desc: "Passe pelo processo de verificação da nossa equipe." },
  { icon: CalendarCheck, title: "Comece a atender", desc: "Organize sua agenda e aceite oportunidades disponíveis." },
];
const faqs = [
  ["Preciso pagar para me cadastrar?", "Não. O cadastro é gratuito. A plataforma cobra uma taxa de serviço sobre trabalhos concluídos."],
  ["Como recebo pelos serviços?", "Os pagamentos são realizados via Pix, conforme as condições da plataforma."],
  ["Preciso ter experiência?", "A experiência não é obrigatória, mas ajuda a conquistar clientes."],
  ["Posso escolher onde trabalhar?", "Sim. Você pode definir suas regiões de atendimento."],
  ["Quais documentos são necessários?", "RG, CPF e comprovante de residência. Outros documentos podem ser solicitados na verificação."],
  ["Como funciona o suporte?", "Você pode entrar em contato com a equipe de atendimento da Gersepa."],
  ["Posso cancelar um serviço?", "Sim, observando as regras de cancelamento da plataforma."],
  ["Como consigo mais visibilidade?", "Mantenha seu perfil completo e construa uma boa reputação."],
];
function Signup({ children, gold = false }: { children: string; gold?: boolean }) {
  return <Link to="/cadastro" search={{ tipo: "professional" } as never} className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold transition duration-200 motion-safe:hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 ${gold ? "bg-[#e4c38c] text-[#103d33] hover:bg-[#efd4a7]" : "bg-[#17604b] text-white hover:bg-[#103d33]"}`}>{children}<ArrowRight className="h-4 w-4 shrink-0" /></Link>;
}
function SectionTitle({ label, title, desc }: { label: string; title: string; desc: string }) {
  return <div className="mx-auto mb-8 max-w-2xl text-center sm:mb-12"><p className="text-xs font-bold tracking-[.16em] text-[#8b682e]">{label}</p><h2 className="mt-3 text-3xl font-bold tracking-tight text-[#103d33] sm:text-4xl">{title}</h2><p className="mt-3 text-sm leading-relaxed text-[#536b5f] sm:text-base">{desc}</p></div>;
}
function PhoneMockup() {
  const modules = [{icon:CalendarDays,title:"Minha agenda"},{icon:BriefcaseBusiness,title:"Serviços"},{icon:Wallet,title:"Financeiro"},{icon:UserRound,title:"Meu perfil"}];
  return <figure className="mx-auto w-full max-w-[270px]"><div className="rounded-[36px] bg-[#103d33] p-2 shadow-xl"><div className="space-y-3 rounded-[29px] bg-[#f7f8f4] p-3"><div className="mx-auto h-1.5 w-16 rounded-full bg-[#103d33]"/><div className="flex items-center justify-between font-bold">Gersepa <Smartphone className="h-4 w-4"/></div><div className="rounded-xl bg-[#164b3e] p-4 text-white"><p className="text-[10px] font-bold text-[#e4c38c]">ÁREA DA DIARISTA</p><p className="mt-2 text-xl font-bold">Olá, Mariana!</p><p className="text-xs text-[#d2e0d6]">Sua rotina profissional</p></div><div className="grid grid-cols-2 gap-2">{modules.map(({icon:Icon,title})=><div key={title} className="space-y-3 rounded-xl border border-[#dce5da] bg-white p-3"><Icon className="h-5 w-5 text-[#24614e]"/><p className="text-xs font-semibold">{title}</p></div>)}</div><div className="rounded-xl bg-white p-3"><p className="text-xs font-bold">Minha disponibilidade</p><div className="mt-3 flex justify-between">{["S","T","Q","Q","S","S","D"].map((d,i)=><div key={i} className="flex flex-col items-center gap-1 text-[10px] text-[#536b5f]">{d}<span className={`h-4 w-4 rounded-full ${i<5?"bg-[#32825c]":"bg-[#e3e8df]"}`}/></div>)}</div></div><div className="mx-auto h-1 w-16 rounded-full bg-[#103d33]"/></div></div><figcaption className="mt-3 text-center text-xs text-[#536b5f]">Área profissional · Ilustração do aplicativo</figcaption></figure>;
}
function SejaDiaristaPage() {
  const [open,setOpen]=useState<number|null>(null);
  return <div className="min-h-screen bg-[#faf9f4] text-[#103d33]"><Header/>
    <section className="overflow-hidden bg-gradient-to-br from-[#092e26] to-[#24614e] text-white">
      <div className="mx-auto grid max-w-7xl items-center gap-8 px-5 py-10 sm:px-8 lg:grid-cols-2 lg:gap-16 lg:py-20">
        <div className="space-y-6"><p className="flex items-center gap-2 text-xs font-bold tracking-widest text-[#e4c38c]"><MapPin className="h-4 w-4"/> OPORTUNIDADES EM JOINVILLE</p><h1 className="text-4xl font-bold leading-[1.12] tracking-tight sm:text-5xl lg:text-6xl">Seu talento merece <span className="text-[#e4c38c]">novas oportunidades.</span></h1><p className="max-w-xl text-base leading-relaxed text-[#d2e0d6] sm:text-lg">Transforme sua experiência em limpeza em novas oportunidades de trabalho. Tenha mais autonomia e organize sua rotina com a Gersepa Solutions.</p><div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center"><Signup gold>Quero ser diarista</Signup><a href="#como-funciona" className="rounded-xl border border-white/30 px-5 py-3 text-center text-sm font-semibold transition hover:bg-white/10">Como funciona</a></div><p className="flex items-center gap-2 text-sm text-[#d2e0d6]"><CheckCircle2 className="h-4 w-4 text-[#e4c38c]"/> Cadastro gratuito e online</p></div>
        <div className="relative"><img src={heroPhoto} alt="Profissional de limpeza em uma cozinha" className="aspect-[5/4] w-full rounded-3xl object-cover shadow-xl lg:aspect-[4/5]"/><div className="relative -mt-5 mx-3 flex items-center gap-3 rounded-2xl bg-white p-4 text-[#103d33] shadow-lg sm:mx-6"><div className="rounded-xl bg-[#e5efe6] p-3"><CalendarCheck className="h-6 w-6 text-[#24614e]"/></div><div className="flex-1"><p className="font-bold">Mais autonomia para você</p><p className="text-sm text-[#536b5f]">Trabalhe no seu ritmo.</p></div><ArrowUpRight className="h-5 w-5 text-[#9a773c]"/></div></div>
      </div>
    </section>
    <section className="border-b border-[#dce5da] bg-white"><div className="mx-auto grid max-w-5xl grid-cols-3 divide-x divide-[#e4ebe2] px-3 py-6 sm:py-9">{[{icon:ShieldCheck,title:"Cadastro gratuito"},{icon:CalendarCheck,title:"Horários flexíveis"},{icon:Wallet,title:"Recebimento via Pix"}].map(({icon:Icon,title})=><div key={title} className="flex flex-col items-center gap-2 px-2 text-center text-xs font-bold sm:text-sm"><Icon className="h-6 w-6 text-[#24614e]"/>{title}</div>)}</div></section>
    <section className="mx-auto max-w-7xl px-4 py-12 sm:px-8 sm:py-20"><SectionTitle label="VANTAGENS DE SER GERSEPA" title="Mais liberdade. Mais possibilidades." desc="Uma plataforma que valoriza o seu trabalho."/><div className="grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-5">{benefits.map(({icon:Icon,title,desc},i)=><article key={title} className={`rounded-2xl border border-[#dce5da] p-4 transition duration-200 motion-safe:hover:-translate-y-1 hover:shadow-md sm:p-6 ${i===0?"bg-[#e4eee3]":"bg-white"}`}><div className="flex items-center justify-between"><span className="rounded-xl bg-[#edf3e9] p-3"><Icon className="h-6 w-6 text-[#24614e]"/></span><span className="text-xs font-bold text-[#8b682e]">0{i+1}</span></div><h3 className="mt-4 text-sm font-bold sm:text-lg">{title}</h3><p className="mt-2 text-xs leading-relaxed text-[#536b5f] sm:text-sm">{desc}</p></article>)}</div></section>
    <section className="bg-[#e8efe5]"><div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-12 sm:px-8 lg:grid-cols-2 lg:py-20"><div><p className="text-xs font-bold tracking-widest text-[#8b682e]">SUA ROTINA MAIS SIMPLES</p><h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Seu trabalho na palma da mão.</h2><p className="mt-4 leading-relaxed text-[#536b5f]">Com o aplicativo da Gersepa, você acompanha seus serviços, organiza sua disponibilidade e consulta seus recebimentos.</p><div className="mt-6 space-y-4">{["Controle sua disponibilidade","Acompanhe seus agendamentos","Consulte seus recebimentos","Mantenha seu perfil atualizado"].map(t=><p key={t} className="flex items-center gap-3 text-sm font-medium"><CheckCircle2 className="h-5 w-5 shrink-0 text-[#32825c]"/>{t}</p>)}</div></div><PhoneMockup/></div></section>
    <section id="como-funciona" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-12 sm:px-8 sm:py-20"><SectionTitle label="SIMPLES E DIGITAL" title="Comece em 3 passos." desc="Da criação do perfil às primeiras oportunidades."/><div className="grid gap-4 md:grid-cols-3">{steps.map(({icon:Icon,title,desc},i)=><article key={title} className="rounded-2xl border border-[#dce5da] bg-white p-6"><div className="flex items-center justify-between"><Icon className="h-8 w-8 text-[#24614e]"/><span className="text-3xl font-bold text-[#bca273]">0{i+1}</span></div><h3 className="mt-5 text-xl font-bold">{title}</h3><p className="mt-2 text-sm leading-relaxed text-[#536b5f]">{desc}</p></article>)}</div><div className="mt-8 flex justify-center"><Signup>Criar meu cadastro gratuito</Signup></div></section>
    <section className="bg-[#103d33] text-white"><div className="mx-auto grid max-w-6xl items-center gap-8 px-5 py-12 sm:px-8 lg:grid-cols-2 lg:py-16"><img src={valorizamosPhoto} alt="Diarista sorridente com uniforme profissional em ambiente iluminado" loading="lazy" className="aspect-[4/3] w-full rounded-3xl object-cover"/><div><p className="text-xs font-bold tracking-widest text-[#e4c38c]">VALORIZAMOS VOCÊ</p><h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Seu trabalho transforma ambientes. Sua experiência tem valor.</h2><p className="mt-4 leading-relaxed text-[#d2e0d6]">Faça parte de uma plataforma criada para conectar profissionais de limpeza a novas oportunidades.</p><p className="mt-6 flex items-center gap-3 text-sm font-semibold text-[#e4c38c]"><HeartHandshake className="h-7 w-7 shrink-0"/> Respeito, autonomia e profissionalismo.</p></div></div></section>
    <section className="mx-auto max-w-3xl px-5 py-12 sm:py-20"><SectionTitle label="ESTAMOS AQUI PARA AJUDAR" title="Ainda tem dúvidas?" desc="Confira as perguntas mais frequentes."/><div className="space-y-3">{faqs.map(([q,a],i)=><div key={q} className="overflow-hidden rounded-xl border border-[#dce5da] bg-white"><button type="button" aria-expanded={open===i} aria-controls={`faq-${i}`} onClick={()=>setOpen(open===i?null:i)} className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left text-sm font-semibold transition hover:bg-[#edf3e9] sm:px-5">{q}{open===i?<Minus className="h-4 w-4 shrink-0"/>:<Plus className="h-4 w-4 shrink-0"/>}</button><div id={`faq-${i}`} aria-hidden={open!==i} className={`grid transition-[grid-template-rows] duration-200 motion-reduce:transition-none ${open===i?"grid-rows-[1fr]":"grid-rows-[0fr]"}`}><div className="overflow-hidden"><p className="px-4 pb-4 text-sm leading-relaxed text-[#536b5f] sm:px-5">{a}</p></div></div></div>)}</div></section>
    <section className="mx-auto max-w-6xl px-4 pb-12 sm:px-8 sm:pb-20"><div className="rounded-3xl bg-gradient-to-br from-[#092e26] to-[#24614e] px-5 py-12 text-center text-white sm:py-16"><Sparkles className="mx-auto h-8 w-8 text-[#e4c38c]"/><h2 className="mt-4 text-3xl font-bold sm:text-4xl">Uma nova oportunidade começa aqui.</h2><p className="mt-3 text-[#d2e0d6]">Dê o próximo passo na sua vida profissional.</p><div className="mt-7"><Signup gold>Quero fazer parte da Gersepa</Signup></div><p className="mt-3 text-xs text-[#d2e0d6]">Cadastro gratuito</p></div></section>
    <footer className="bg-[#092e28] px-5 py-8 text-white"><div className="mx-auto max-w-7xl"><p className="text-xl font-bold">Gersepa <span className="text-[#e4c38c]">Solutions</span></p><p className="mt-2 text-sm text-[#c6ddd0]">Conectando pessoas. Valorizando profissionais.</p><div className="mt-5 flex flex-wrap gap-4 text-sm"><Link to="/">Início</Link><Link to="/professionals">Profissionais</Link></div><p className="mt-6 border-t border-white/15 pt-4 text-xs text-[#c6ddd0]">© {new Date().getFullYear()} Gersepa Solutions</p></div></footer>
  </div>;
}
