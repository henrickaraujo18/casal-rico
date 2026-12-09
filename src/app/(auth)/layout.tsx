import { FundoLuzes } from "@/componentes/FundoLuzes";

export default function LayoutAuth({ children }: { children: React.ReactNode }) {
  return (
    <>
      <FundoLuzes />
      <div className="auth-wrap">{children}</div>
    </>
  );
}
