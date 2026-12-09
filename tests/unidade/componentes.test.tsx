// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { Anel } from "@/componentes/Anel";
import { Rosca } from "@/componentes/Rosca";
import { Sparkline } from "@/componentes/Sparkline";
import { ContaAnimada } from "@/componentes/ContaAnimada";
import { MapaCalor } from "@/componentes/MapaCalor";
import { Barra } from "@/componentes/Barra";
import { indiceMes } from "@/dominio/datas";

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    (q: string) => ({ matches: q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList,
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("Anel marca o arco com o deslocamento da fração", () => {
  const { container } = render(<Anel fracao={0.26} cor="red" />);
  const arc = container.querySelector("circle.arc")!;
  const C = 2 * Math.PI * 62;
  expect(Number(arc.getAttribute("data-off"))).toBeCloseTo(C * (1 - 0.26));
});

test("Rosca desenha uma fatia por item", () => {
  const { container } = render(
    <Rosca fatias={[{ rotulo: "A", valor: 1, cor: "red" }, { rotulo: "B", valor: 2, cor: "blue" }, { rotulo: "C", valor: 3, cor: "green" }]} centro="R$ 6" />,
  );
  expect(container.querySelectorAll("circle.sl")).toHaveLength(3);
});

test("Sparkline tem um ponto por valor", () => {
  const { container } = render(<Sparkline valores={[1, 2, 3]} cor="red" />);
  expect(container.querySelector("polyline")!.getAttribute("points")!.trim().split(" ")).toHaveLength(3);
});

test("ContaAnimada com movimento reduzido mostra o valor na hora", () => {
  const { container } = render(<ContaAnimada centavos={123456} />);
  expect(container.textContent!.replace(/\s/g, " ")).toBe("R$ 1.234,56");
});

test("MapaCalor de dezembro de 2026 tem 31 dias e marca hoje", () => {
  const { container } = render(<MapaCalor porDia={{ 5: 1000, 28: 500 }} mes={indiceMes("2026-12-01")} hoje="2026-12-28" />);
  const dias = container.querySelectorAll(".d");
  expect(dias).toHaveLength(31);
  expect(dias[27].classList.contains("today")).toBe(true);
  expect(dias[4].classList.contains("hot")).toBe(true);
  // 1/12/2026 é terça: uma célula vazia (segunda) antes do dia 1
  const filhos = [...container.querySelector(".cal")!.children];
  expect(filhos.slice(7).findIndex((c) => c.textContent === "1")).toBe(1);
  // 1/3/2027 é segunda: nenhuma célula vazia
  cleanup();
  const r2 = render(<MapaCalor porDia={{}} mes={indiceMes("2027-03-01")} hoje="2026-12-28" />);
  expect([...r2.container.querySelector(".cal")!.children].slice(7)[0].textContent).toBe("1");
  expect(r2.container.querySelectorAll(".today")).toHaveLength(0);
});

test("Barra limita a largura e aplica o tom", () => {
  const { container } = render(<Barra fracao={1.4} tom="estourou" />);
  const i = container.querySelector(".meter i") as HTMLElement;
  expect(i.style.width).toBe("100%");
  expect(i.classList.contains("x")).toBe(true);
});
