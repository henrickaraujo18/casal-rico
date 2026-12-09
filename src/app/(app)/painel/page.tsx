import Link from "next/link";

export default function Painel() {
  return (
    <div className="topo-pagina">
      <h1>Painel</h1>
      <Link href="/configuracoes" className="btn sec">
        Configurações
      </Link>
    </div>
  );
}
