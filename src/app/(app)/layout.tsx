import { FundoLuzes } from "@/componentes/FundoLuzes";
import { Navegacao } from "@/componentes/Navegacao";

export default function LayoutApp({ children }: { children: React.ReactNode }) {
  return (
    <>
      <FundoLuzes />
      <div className="app">
        <Navegacao />
        <main id="v">{children}</main>
      </div>
    </>
  );
}
