import type { Metadata } from 'next';

import { StudentPageTitle } from '@/components/student/page-title';
import { Policies } from '@/components/shared';

export const metadata: Metadata = { title: 'Políticas das aulas' };

export default function StudentPoliciesPage() {
  return (
    <>
      <StudentPageTitle title="Regras das aulas" subtitle="Rascunho comercial, ainda não é o contrato definitivo." />
      <Policies bare />
    </>
  );
}
