import KioscoMesa from '@/components/jugadores/KioscoMesa';

export const metadata = {
  title: 'El Encuentro Tocano · Tablet de Mesa',
};

export default async function PaginaMesa({ params }: { params: Promise<{ numero: string }> }) {
  const { numero } = await params;
  const n = Number.parseInt(numero, 10);
  if (!Number.isFinite(n) || n <= 0) {
    return <div className="w-full h-full flex items-center justify-center font-black text-[#28353E]">Mesa inválida</div>;
  }
  return <KioscoMesa numero={n} />;
}
