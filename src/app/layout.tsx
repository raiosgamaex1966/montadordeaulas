import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SITE } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  title: SITE.full,
  description:
    "Transforme aulas prontas em aulas só suas: a IA lê cada slide e reescreve com outras palavras, no nível da sua turma. Reorganize, personalize e baixe em PowerPoint.",
  openGraph: {
    title: SITE.full,
    description: "Reescreva, reorganize e exporte suas aulas em PowerPoint com ajuda de inteligência artificial.",
    type: "website",
    locale: "pt_BR",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className="scroll-smooth">
      <body className="bg-[#08110d] text-slate-100 antialiased">{children}</body>
    </html>
  );
}
